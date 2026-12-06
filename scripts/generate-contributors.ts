/**
 * 生成贡献者数据与图。
 *
 * 方案见 `docs/contributors.md`。由 `pnpm contributor` 调用。
 * 入口壳，只用可擦除语法，故 `node` 可直接运行（无需 tsx）。
 */

import { loadDotEnv, githubToken } from "./generate-contributors/github.ts";
import { main } from "./generate-contributors/index.ts";

loadDotEnv();
if (!githubToken()) {
  console.warn(
    "⚠ 未配置 GITHUB_TOKEN，将使用匿名请求（每小时 60 次限流，拉取全部分页可能失败）",
  );
}

await main();
