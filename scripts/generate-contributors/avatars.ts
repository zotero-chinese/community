/** 头像缓存：下载、转码 PNG、失败兜底 */

import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import type { ApiContributor } from "./github.ts";
import {
  AVATAR_CONCURRENCY,
  AVATAR_SIZE,
  avatarFileName,
  AVATARS_DIR,
  AVATAR_SOURCES_FILE,
} from "./config.ts";
import { fileExists, writeIfChanged } from "./files.ts";

/** login（小写）→ 头像源地址（取自 contributors API 的 avatar_url） */
const avatarSources = new Map<string, string>();

/**
 * 上一次运行记下的 login（小写）→ 头像源地址。
 *
 * `avatar_url` 形如 `.../u/{id}?v=4`，换头像时 `v` 自增，
 * 故地址未变即可判定头像未变，跳过下载与转码。
 */
let cachedSources: Record<string, string> = {};

export async function loadAvatarSources(): Promise<void> {
  try {
    const data = JSON.parse(await readFile(AVATAR_SOURCES_FILE, "utf8"));
    if (data && typeof data === "object" && !Array.isArray(data)) {
      cachedSources = data as Record<string, string>;
    }
  } catch {
    cachedSources = {};
  }
}

async function saveAvatarSources(): Promise<void> {
  const sorted = Object.fromEntries(
    [...avatarSources.entries()].sort(([a], [b]) => a.localeCompare(b)),
  );
  await writeIfChanged(
    AVATAR_SOURCES_FILE,
    `${JSON.stringify(sorted, undefined, 2)}\n`,
  );
}

/**
 * 记下接口返回的头像地址。
 *
 * 比 `github.com/{login}.png` 更可靠：后者对改名、大小写不敏感的账号可能 404。
 */
export function recordAvatarSource(contributor: ApiContributor): void {
  const key = contributor.login.toLowerCase();
  if (!avatarSources.has(key)) avatarSources.set(key, contributor.avatar_url);
}

function avatarSourceOf(login: string): string | undefined {
  return avatarSources.get(login.toLowerCase());
}

/** 生成占位头像（取首字母的圆形图案），用于下载失败且无缓存的情形 */
async function createPlaceholderAvatar(login: string): Promise<Buffer> {
  const letter = login
    .slice(0, 1)
    .toUpperCase()
    .replaceAll(/[<>&"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${AVATAR_SIZE}" height="${AVATAR_SIZE}">
    <rect width="100%" height="100%" fill="#eaeef2"/>
    <text x="50%" y="50%" dy="0.35em" text-anchor="middle"
      font-family="system-ui, sans-serif" font-size="64" fill="#57606a">${letter}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * 下载单个账号的头像，统一转为 PNG 后写入全局缓存。
 *
 * GitHub 头像可能是 JPEG 也可能是 PNG，故不校验原始类型，一律经 sharp 转码；
 * 调色板量化后单张约 9KB，比真彩PNG 小约六成。
 */
async function downloadAvatar(login: string): Promise<void> {
  const key = login.toLowerCase();
  const file = path.join(AVATARS_DIR, avatarFileName(login));
  const source =
    avatarSourceOf(login) ??
    `https://github.com/${login}.png?size=${AVATAR_SIZE}`;

  // 地址没变且缓存仍在：头像必然没变，省掉一次请求与一次转码
  if (cachedSources[key] === source && (await fileExists(file))) return;

  try {
    const res = await fetch(source, {
      headers: { "User-Agent": "zotero-chinese-community" },
    });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const png = await sharp(buf)
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover" })
      .png({ compressionLevel: 9, palette: true, quality: 90 })
      .toBuffer();
    await writeIfChanged(file, png);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (await fileExists(file)) {
      console.warn(`⚠ 头像下载失败，沿用缓存：${login}（${message}）`);
      return;
    }
    console.warn(`⚠ 头像下载失败，使用占位图：${login}（${message}）`);
    await writeIfChanged(file, await createPlaceholderAvatar(login));
  }
}

/** 以固定并发下载全部头像，并刷新头像源地址记录 */
export async function downloadAvatars(logins: string[]): Promise<void> {
  await loadAvatarSources();
  let index = 0;
  const workers = Array.from(
    { length: Math.min(AVATAR_CONCURRENCY, logins.length) },
    async () => {
      while (index < logins.length) {
        const login = logins[index++];
        await downloadAvatar(login);
      }
    },
  );
  await Promise.all(workers);

  const current = new Set(logins.map((login) => login.toLowerCase()));
  for (const key of Object.keys(avatarSources)) {
    if (!current.has(key)) avatarSources.delete(key);
  }
  await saveAvatarSources();
}

/** 删除本次未用到的头像（只动 PNG 文件，目录不碰） */
export async function cleanupAvatars(keep: Set<string>): Promise<void> {
  for (const entry of await readdir(AVATARS_DIR, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".png")) continue;
    if (keep.has(entry.name)) continue;
    await rm(path.join(AVATARS_DIR, entry.name), { force: true });
    console.log(`- 删除过期头像：avatars/${entry.name}`);
  }
}
