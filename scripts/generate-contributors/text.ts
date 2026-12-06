/** 名字排版：估算宽度、在可断行处折行、按行数降级字号 */

/** 名字最多显示的文本行数 */
export const NAME_MAX_LINES = 2;
/** 单行放不下时依次尝试的字号（从大到小） */
export const SINGLE_LINE_FONT_SIZES = [17, 16, 15, 14, 13, 12];
/** 折成两行时依次尝试的字号 */
export const WRAPPED_FONT_SIZES = [17, 16, 15, 14, 13];

export interface NameLayout {
  lines: string[];
  fontSize: number;
}

/**
 * 估算文本宽度：西文按 0.6 em，其余（含 CJK）按 1 em。
 *
 * 字号一律按 semibold 估，偏保守可避免相邻名字相撞。
 */
export function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const char of text) {
    width += char.codePointAt(0)! <= 0x7f ? fontSize * 0.6 : fontSize;
  }
  return width;
}

/** 超宽时截断并补省略号，避免相邻名字重叠 */
function truncateText(
  text: string,
  maxWidth: number,
  fontSize: number,
): string {
  if (estimateTextWidth(text, fontSize) <= maxWidth) return text;
  let result = "";
  for (const char of text) {
    if (estimateTextWidth(`${result}${char}…`, fontSize) > maxWidth) break;
    result += char;
  }
  return `${result}…`;
}

/** 拆分可断行的位置：`-`、`_`、空格之后，以及小写→大写、字母→数字的交界 */
function splitSegments(text: string): string[] {
  const segments: string[] = [];
  let current = "";
  const chars = [...text];
  for (const [index, char] of chars.entries()) {
    current += char;
    const next = chars[index + 1];
    if (!next) break;
    const breakable =
      char === "-" ||
      char === "_" ||
      char === " " ||
      (/[a-z]/.test(char) && /[A-Z]/.test(next)) ||
      (/[a-zA-Z]/.test(char) && /\d/.test(next));
    if (breakable) {
      segments.push(current);
      current = "";
    }
  }
  if (current) segments.push(current);
  return segments;
}

/** 按可断行处折行，单段仍超宽时按字符硬切 */
function wrapName(
  text: string,
  maxWidth: number,
  fontSize: number,
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const segment of splitSegments(text)) {
    if (estimateTextWidth(`${line}${segment}`, fontSize) <= maxWidth) {
      line += segment;
      continue;
    }
    if (line) {
      lines.push(line);
      line = "";
    }
    if (estimateTextWidth(segment, fontSize) <= maxWidth) {
      line = segment;
      continue;
    }
    for (const char of segment) {
      if (estimateTextWidth(`${line}${char}`, fontSize) > maxWidth && line) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * 计算名字排版。
 *
 * 先尽量单行（login 类文本断行会很难看，如 `wohenbushuang` → `wohenbushuan` / `g`），
 * 字号降到底仍放不下，才在可断行处折成两行；还放不下才截断。
 */
export function layoutName(name: string, maxWidth: number): NameLayout {
  for (const fontSize of SINGLE_LINE_FONT_SIZES) {
    if (estimateTextWidth(name, fontSize) <= maxWidth) {
      return { lines: [name], fontSize };
    }
  }

  for (const fontSize of WRAPPED_FONT_SIZES) {
    const lines = wrapName(name, maxWidth, fontSize);
    if (lines.length <= NAME_MAX_LINES) return { lines, fontSize };
  }

  const fontSize = WRAPPED_FONT_SIZES.at(-1) as number;
  const lines = wrapName(name, maxWidth, fontSize).slice(0, NAME_MAX_LINES);
  const last = lines.at(-1) as string;
  lines[lines.length - 1] = truncateText(last, maxWidth, fontSize);
  return { lines, fontSize };
}
