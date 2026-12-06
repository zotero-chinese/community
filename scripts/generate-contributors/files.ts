/** 文件小工具：内容未变则不落盘，避免无意义的重复写入与 git 变更 */

import { readFile, stat, writeFile } from "node:fs/promises";

export async function fileExists(file: string): Promise<boolean> {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

/** 写入文件；内容与磁盘上完全一致时跳过，返回是否真的写了 */
export async function writeIfChanged(
  file: string,
  data: string | Uint8Array,
): Promise<boolean> {
  const next = typeof data === "string" ? Buffer.from(data) : Buffer.from(data);
  try {
    if ((await readFile(file)).equals(next)) return false;
  } catch {
    // 读不到（文件不存在）就当需要写
  }
  await writeFile(file, next);
  return true;
}
