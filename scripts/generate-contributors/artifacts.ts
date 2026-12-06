/** 产物写入与过期清理：JSON + 各变体的 SVG */

import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

import type { GeneratedContributorsData } from "../../src/contributors.ts";
import { CONTRIBUTORS_DIR } from "./config.ts";
import { writeIfChanged } from "./files.ts";
import { renderSvg, VARIANTS } from "./svg.ts";

export interface Artifact {
  /** `owner/name`，或组织名（组织级产物） */
  repo: string;
  /** 不含扩展名的文件名，如 `zotero-chinese_wiki` */
  basename: string;
  data: GeneratedContributorsData;
}

/** 产物文件名：`{basename}{变体后缀}.{扩展名}` */
function artifactFileName(
  basename: string,
  ext: string,
  variant?: { suffix: string },
): string {
  return `${basename}${variant?.suffix ?? ""}.${ext}`;
}

/** 一份数据对应的全部产物文件名，清理时用于保留 */
export function artifactFileNames(basename: string): string[] {
  return [
    artifactFileName(basename, "json"),
    ...VARIANTS.map((variant) => artifactFileName(basename, "svg", variant)),
  ];
}

/**
 * 写入 JSON 与各变体的 SVG。
 *
 * 只产出 SVG：PNG 由使用方（网站构建）在需要位图时自行光栅化，
 * 仓库里不再存放一份体积十倍级的重复图像。
 */
export async function writeArtifacts(
  artifacts: Artifact[],
  avatarDir: string,
): Promise<void> {
  for (const artifact of artifacts) {
    const previous = await readPreviousArtifact(artifact.basename);
    // 名单没变就不动 generatedAt：它表示“数据最后一次变化”，而非“最后一次运行”
    const unchanged =
      previous !== undefined &&
      JSON.stringify(previous.contributors) ===
        JSON.stringify(artifact.data.contributors);
    const data: GeneratedContributorsData = unchanged
      ? { ...artifact.data, generatedAt: previous.generatedAt }
      : artifact.data;

    await writeIfChanged(
      path.join(CONTRIBUTORS_DIR, artifactFileName(artifact.basename, "json")),
      `${JSON.stringify(data, undefined, 2)}\n`,
    );

    for (const variant of VARIANTS) {
      await writeIfChanged(
        path.join(
          CONTRIBUTORS_DIR,
          artifactFileName(artifact.basename, "svg", variant),
        ),
        await renderSvg(artifact.data.contributors, avatarDir, variant),
      );
    }

    console.log(
      `✔ ${artifact.basename}：${artifact.data.contributors.length} 位贡献者，${artifact.data.totalContributions} 次贡献`,
    );
  }
}

/** 删除已停用仓库的旧产物（只动文件，目录不碰） */
export async function cleanupArtifacts(keep: Set<string>): Promise<void> {
  for (const entry of await readdir(CONTRIBUTORS_DIR, {
    withFileTypes: true,
  })) {
    if (!entry.isFile() || keep.has(entry.name)) continue;
    await rm(path.join(CONTRIBUTORS_DIR, entry.name), { force: true });
    console.log(`- 删除过期产物：contributors/${entry.name}`);
  }
}

/** 读取上一次的产物，用于拉取失败时兜底；不存在或格式不符时返回 undefined */
export async function readPreviousArtifact(
  basename: string,
): Promise<GeneratedContributorsData | undefined> {
  try {
    const text = await readFile(
      path.join(CONTRIBUTORS_DIR, artifactFileName(basename, "json")),
      "utf8",
    );
    const data = JSON.parse(text) as GeneratedContributorsData;
    if (!Array.isArray(data.contributors)) return undefined;
    if (!data.contributors.every((item) => typeof item.github === "string")) {
      return undefined;
    }
    return data;
  } catch {
    return undefined;
  }
}
