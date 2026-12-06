/** 手写档案、bot 过滤与数据记录构造 */

import type {
  Contributor,
  GeneratedContributor,
} from "../../src/contributors.ts";
import * as contributorProfiles from "../../src/contributors.ts";
import { avatarFileName, EXCLUDED_LOGINS } from "./config.ts";
import type { ApiContributor } from "./github.ts";

/** 收集 `src/contributors.ts` 中所有手写档案，按 login（小写）索引 */
export function collectProfiles(): Map<string, Contributor> {
  const profiles = new Map<string, Contributor>();
  for (const value of Object.values(contributorProfiles)) {
    if (!Array.isArray(value)) continue;
    for (const item of value as Contributor[]) {
      if (!item || typeof item.github !== "string") continue;
      profiles.set(item.github.toLowerCase(), item);
    }
  }
  return profiles;
}

/** bot 与已知机器账号 */
export function isExcluded(contributor: ApiContributor): boolean {
  if (contributor.type !== "User") return true;
  return EXCLUDED_LOGINS.has(contributor.login.toLowerCase());
}

/** 接口记录 + 手写档案 → 产物记录 */
export function toGenerated(
  contributor: ApiContributor,
  profiles: Map<string, Contributor>,
): GeneratedContributor {
  const profile = profiles.get(contributor.login.toLowerCase());
  return {
    name: profile?.name ?? contributor.login,
    github: contributor.login,
    contributions: contributor.contributions,
    avatar: `avatars/${avatarFileName(contributor.login)}`,
    url: profile?.links?.[0] ?? `https://github.com/${contributor.login}`,
  };
}

/** 贡献量降序，login 字典序升序稳定排序 */
export function sortContributors(contributors: GeneratedContributor[]): void {
  contributors.sort((a, b) => {
    if (b.contributions !== a.contributions) {
      return b.contributions - a.contributions;
    }
    if (a.github < b.github) return -1;
    if (a.github > b.github) return 1;
    return 0;
  });
}

export function sumContributions(
  contributors: GeneratedContributor[],
): number {
  return contributors.reduce((sum, item) => sum + item.contributions, 0);
}
