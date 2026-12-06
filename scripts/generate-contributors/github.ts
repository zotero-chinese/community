/** GitHub REST API 访问：读取 token、翻页拉取贡献者 */

import path from "node:path";

import { PER_PAGE, ROOT } from "./config.ts";

/** `/repos/{owner}/{repo}/contributors` 的单条记录（只取用到的字段） */
export interface ApiContributor {
  avatar_url: string;
  contributions: number;
  login: string;
  type: string;
}

/** 接口请求失败（附状态码与响应片段，便于排查限流等问题） */
export class GitHubApiError extends Error {}

export function githubToken(): string | undefined {
  return process.env.GITHUB_TOKEN?.trim();
}

/** 本地运行时从 .env 读取 token（CI 中由环境变量直接提供） */
export function loadDotEnv(): void {
  if (process.env.GITHUB_TOKEN) return;
  try {
    process.loadEnvFile(path.join(ROOT, ".env"));
  } catch {
    // .env 不存在时忽略
  }
}

function apiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "zotero-chinese-community",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = githubToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** 从 `Link` 响应头里取 `rel="next"` 的地址 */
function nextPageUrl(linkHeader: string | null): string | undefined {
  if (!linkHeader) return;
  for (const part of linkHeader.split(",")) {
    if (!part.includes('rel="next"')) continue;
    const match = /<([^>]+)>/.exec(part);
    if (match) return match[1];
  }
}

/** 拉取单个仓库的全部贡献者（自动翻页） */
export async function fetchRepoContributors(
  repo: string,
): Promise<ApiContributor[]> {
  const result: ApiContributor[] = [];
  // anon=0：只返回有关联账号的贡献者（匿名提交无法建档，也无头像）
  let url: string | undefined =
    `https://api.github.com/repos/${repo}/contributors?per_page=${PER_PAGE}&anon=0`;
  while (url) {
    const res = await fetch(url, { headers: apiHeaders() });
    if (!res.ok) {
      const body = await res.text();
      const hint =
        res.headers.get("x-ratelimit-remaining") === "0"
          ? "（已触发限流，请配置 GITHUB_TOKEN）"
          : "";
      throw new GitHubApiError(
        `GET ${url} 失败：${res.status} ${res.statusText}${hint}\n${body.slice(0, 300)}`,
      );
    }
    const page = (await res.json()) as ApiContributor[];
    result.push(...page);
    url =
      page.length < PER_PAGE ? undefined : nextPageUrl(res.headers.get("link"));
  }
  return result;
}
