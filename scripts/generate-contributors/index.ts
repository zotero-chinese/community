/** 主流程：拉取各仓库贡献者 → 聚合 → 下载头像 → 写产物 */

import { mkdir } from "node:fs/promises";

import type { GeneratedContributor } from "../../src/contributors.ts";
import { repositories } from "../../src/repositories.ts";
import {
  artifactFileNames,
  cleanupArtifacts,
  readPreviousArtifact,
  writeArtifacts,
} from "./artifacts.ts";
import type { Artifact } from "./artifacts.ts";
import {
  avatarFileName,
  AVATARS_DIR,
  CONTRIBUTORS_DIR,
  ORG,
} from "./config.ts";
import { downloadAvatars, cleanupAvatars, recordAvatarSource } from "./avatars.ts";
import type { ApiContributor } from "./github.ts";
import { fetchRepoContributors } from "./github.ts";
import {
  collectProfiles,
  isExcluded,
  sortContributors,
  sumContributions,
  toGenerated,
} from "./profiles.ts";

/** 筛掉 bot，转成产物记录，顺带登记头像地址 */
function selectContributors(
  raw: ApiContributor[],
  profiles: ReturnType<typeof collectProfiles>,
): GeneratedContributor[] {
  for (const item of raw) recordAvatarSource(item);
  return raw
    .filter((item) => !isExcluded(item))
    .map((item) => toGenerated(item, profiles));
}

export async function main(): Promise<void> {
  await mkdir(CONTRIBUTORS_DIR, { recursive: true });
  await mkdir(AVATARS_DIR, { recursive: true });

  const profiles = collectProfiles();
  const today = new Date().toISOString().slice(0, 10);

  const enabledRepos = repositories.filter((item) => item.enabled !== false);
  const artifacts: Artifact[] = [];
  /** 拉取失败、沿用旧产物的仓库旁名（`owner_name`） */
  const reusedBasenames = new Set<string>();
  /** 聚合用的 login（小写）→ 记录 */
  const aggregated = new Map<string, GeneratedContributor>();

  for (const { repo } of enabledRepos) {
    const basename = repo.replaceAll("/", "_");
    let contributors: GeneratedContributor[];

    try {
      contributors = selectContributors(
        await fetchRepoContributors(repo),
        profiles,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // 单个仓库失败不中断：沿用旧产物（及其头像），保证组织级聚合不残缺
      const previous = await readPreviousArtifact(basename);
      if (!previous) {
        throw new Error(`${repo} 拉取失败且无旧产物可沿用：${message}`);
      }
      console.warn(`⚠ ${repo} 拉取失败，沿用旧产物：${message}`);
      reusedBasenames.add(basename);
      contributors = previous.contributors;
    }

    sortContributors(contributors);

    if (!reusedBasenames.has(basename)) {
      artifacts.push({
        repo,
        basename,
        data: {
          repo,
          generatedAt: today,
          totalContributions: sumContributions(contributors),
          contributors,
        },
      });
    }

    for (const item of contributors) {
      const key = item.github.toLowerCase();
      const existing = aggregated.get(key);
      if (existing) existing.contributions += item.contributions;
      else aggregated.set(key, { ...item });
    }
  }

  if (artifacts.length === 0) {
    throw new Error("没有任何仓库拉取成功，放弃生成");
  }

  const orgContributors = [...aggregated.values()];
  sortContributors(orgContributors);
  artifacts.push({
    repo: ORG,
    basename: ORG,
    data: {
      repo: ORG,
      generatedAt: today,
      totalContributions: sumContributions(orgContributors),
      contributors: orgContributors,
    },
  });

  const logins = [...new Set(orgContributors.map((item) => item.github))];
  console.log(`⏳ 下载 ${logins.length} 个头像……`);
  await downloadAvatars(logins);

  await writeArtifacts(artifacts, AVATARS_DIR);

  const keepArtifacts = new Set(
    artifacts.flatMap((artifact) => artifactFileNames(artifact.basename)),
  );
  for (const basename of reusedBasenames) {
    for (const name of artifactFileNames(basename)) keepArtifacts.add(name);
  }
  await cleanupAvatars(new Set(logins.map(avatarFileName)));
  await cleanupArtifacts(keepArtifacts);

  if (reusedBasenames.size > 0) {
    console.warn(
      `⚠ ${reusedBasenames.size} 个仓库沿用了旧数据：${[...reusedBasenames].join("、")}`,
    );
  }
  console.log("✔ 贡献者数据已生成");
}
