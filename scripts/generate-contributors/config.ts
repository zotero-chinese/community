/** 全局常量与目录位置 */

import path from "node:path";

/** 组织级产物使用的名字 */
export const ORG = "zotero-chinese";

/** GitHub 分页接口每页数量 */
export const PER_PAGE = 100;

/** 头像下载并发数 */
export const AVATAR_CONCURRENCY = 8;

/**
 * 头像缓存尺寸（像素）。
 *
 * 标准图的头像显示直径为 88px，144px 足够覆盖 1.6× 的屏幕像素比；
 * 缓存同时作为 SVG 内嵌头像的源，故不宜再小。
 */
export const AVATAR_SIZE = 144;

/** SVG 内嵌头像的 JPEG 质量 */
export const EMBED_QUALITY = 78;

/**
 * type 为 User 的机器账号，需手动排除。
 *
 * type 为 Bot 的账号由接口字段直接过滤。
 */
export const EXCLUDED_LOGINS = new Set([
  "imgbotapp",
  "actions-user",
  "github-actions",
  "pre-commit-ci",
]);

/** 仓库根目录 */
export const ROOT = path.resolve(import.meta.dirname, "../..");
export const GENERATED_DIR = path.join(ROOT, "generated");
/** 贡献者数据产物目录 */
export const CONTRIBUTORS_DIR = path.join(GENERATED_DIR, "contributors");
/** 头像缓存目录（各仓库共用） */
export const AVATARS_DIR = path.join(GENERATED_DIR, "avatars");

/** 记录头像源地址的文件，用于判断是否需要重新下载 */
export const AVATAR_SOURCES_FILE = path.join(AVATARS_DIR, "sources.json");

/** login 转头像文件名：GitHub login 基本安全，仍做一次净化以防万一 */
export function avatarFileName(login: string): string {
  return `${login.replaceAll(/[^\w.-]/g, "_")}.png`;
}
