/** SVG 渲染：把贡献者记录画成头像网格（可选标题与名字） */

import { readFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import type { GeneratedContributor } from "../../src/contributors.ts";
import { EMBED_QUALITY } from "./config.ts";
import { layoutName } from "./text.ts";

/** 标题区高度 */
const TITLE_HEIGHT = 56;
/** 头像（含描边）下沿到名字顶部的视觉间距 */
const NAME_GAP = 10;
/** 名字字号上限，用于预留名字区高度 */
const NAME_FONT_MAX = 17;
/** 基线以上的字形高度（约占字号 0.8），用于把“顶部间距”换算成基线坐标 */
const NAME_ASCENT = Math.ceil(NAME_FONT_MAX * 0.8);
/** 基线以下的字形高度（约占字号 0.25） */
const NAME_DESCENT = Math.ceil(NAME_FONT_MAX * 0.25);
/** 相邻两行名字基线的距离 */
const NAME_LINE_HEIGHT = 21;
/**
 * 名字区固定按 `NAME_MAX_LINES` 行预留，行行等高，不会因个别名字折行而拉开行距。
 *
 * 因此名字最多占两行，超出部分在 `layoutName` 里被截断并补省略号。
 */
const NAME_RESERVED_LINES = 2;
/** 名字区总高度：头像下沿到最后一个字的底部（含与头像的间距） */
const NAME_BLOCK =
  NAME_GAP +
  NAME_ASCENT +
  NAME_LINE_HEIGHT * (NAME_RESERVED_LINES - 1) +
  NAME_DESCENT;

const FONT_FAMILY =
  "system-ui, -apple-system, 'Segoe UI', 'Noto Sans CJK SC', 'Microsoft YaHei', 'PingFang SC', sans-serif";

const TEXT_COLOR = "#24292f";
const BORDER_COLOR = "#d0d7de";

/** 产物变体：同一份数据渲染出的不同图 */
export interface SvgVariant {
  /** 文件名中扩展名之前的后缀；空串即默认版本 */
  suffix: string;
  /** 简短说明，写进日志 */
  label: string;
  /** 是否渲染标题 `Contributors · N` */
  title: boolean;
  /** 是否在头像下方渲染名字；否则只有紧密排列的头像 */
  names: boolean;
  /**
   * 每行头像数。
   *
   * - 数字：固定列数（标准版靠名字撑开宽度，需要固定列宽）；
   * - 自动：按 `aspect` 选出最接近“目标宽高比”的列数，避免头像少时画布又窄又长。
   */
  cols: number | "auto";
  /** `cols` 为 `auto` 时的目标宽高比（宽 / 高） */
  aspect: number;
  /** 头像直径 */
  avatarSize: number;
  /** 内嵌头像的采样尺寸，约为显示直径的 1.7 倍 */
  embedSize: number;
  /** 相邻单元格的水平间距（也是名字可用的额外宽度） */
  gapX: number;
  /** 相邻两行单元格的垂直间距 */
  gapY: number;
  /** 画布四周留白 */
  padding: number;
}

export const VARIANTS: SvgVariant[] = [
  // 默认：带标题与名字，供文档与网站展示
  {
    suffix: "",
    label: "标准",
    title: true,
    names: true,
    cols: 10,
    aspect: 0,
    avatarSize: 88,
    embedSize: 144,
    gapX: 52,
    gapY: 10,
    padding: 24,
  },
  // 紧凑：无标题无名字，只有头像紧密排列，供徽章、侧栏等狭小处使用
  // 列数自动：宽度随人数变，但宽高比恒在 2.5 左右，不会出现“两行窄长条”
  {
    suffix: ".compact",
    label: "紧凑",
    title: false,
    names: false,
    cols: "auto",
    aspect: 2.5,
    avatarSize: 56,
    embedSize: 96,
    gapX: 8,
    gapY: 8,
    padding: 8,
  },
];

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

interface GridGeometry {
  cols: number;
  cellWidth: number;
  cellHeight: number;
  width: number;
  height: number;
  gridTop: number;
}

/**
 * 选出接近目标宽高比的列数。
 *
 * 遍历所有可能的行数（于是列数 = ceil(total / rows)），取画布宽高比与 `aspect`
 * 的对数距离最小者；对数距离保证“两倍宽”与“宽度一半”被同等看待。
 * 比在列数空间里猜更快也更准确：行数空间下每个候选都必然“最后一行不满最少”。
 */
function autoCols(variant: SvgVariant, total: number): number {
  if (variant.cols !== "auto") return variant.cols;
  const cell = variant.avatarSize + variant.gapX;
  const rowCell = variant.avatarSize + variant.gapY;
  let best = 1;
  let bestDistance = Infinity;
  for (let rows = 1; rows <= total; rows++) {
    const cols = Math.ceil(total / rows);
    const width = cols * cell - variant.gapX + variant.padding * 2;
    const height = rows * rowCell - variant.gapY + variant.padding * 2;
    const distance = Math.abs(Math.log(width / height / variant.aspect));
    if (distance < bestDistance - 1e-9) {
      bestDistance = distance;
      best = cols;
    }
  }
  return Math.max(1, Math.min(best, total));
}

/** 由头像尺寸与名字区高度推出画布尺寸：整体只留尾部一份 gap */
function gridGeometry(
  variant: SvgVariant,
  total: number,
): GridGeometry {
  const cols = Math.max(1, Math.min(autoCols(variant, total), total));
  const rows = Math.max(1, Math.ceil(total / cols));
  const cellWidth = variant.avatarSize + variant.gapX;
  const cellHeight =
    variant.avatarSize + variant.gapY + (variant.names ? NAME_BLOCK : 0);
  const titleHeight = variant.title ? TITLE_HEIGHT : 0;
  return {
    cols,
    cellWidth,
    cellHeight,
    width: cols * cellWidth - variant.gapX + variant.padding * 2,
    gridTop: variant.padding + titleHeight,
    height:
      variant.padding * 2 +
      titleHeight +
      rows * cellHeight -
      variant.gapY,
  };
}

/** 头像转为 JPEG data URI 内嵌：同一图像在 SVG 内体积约为 PNG 的四分之一 */
async function avatarDataUri(
  avatarDir: string,
  contributor: GeneratedContributor,
  size: number,
): Promise<string> {
  try {
    const buf = await readFile(
      path.join(avatarDir, path.basename(contributor.avatar)),
    );
    const jpeg = await sharp(buf)
      .resize(size, size, { fit: "cover" })
      .jpeg({ quality: EMBED_QUALITY, mozjpeg: true })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    return "";
  }
}

export async function renderSvg(
  contributors: GeneratedContributor[],
  avatarDir: string,
  variant: SvgVariant,
): Promise<string> {
  const r = variant.avatarSize / 2;
  const cellWidth = variant.avatarSize + variant.gapX;
  const layouts = variant.names
    ? contributors.map((item) => layoutName(item.name, cellWidth - 12))
    : [];
  const { cols, cellHeight, gridTop, width, height } = gridGeometry(
    variant,
    contributors.length,
  );
  const avatars = await Promise.all(
    contributors.map((contributor) =>
      avatarDataUri(avatarDir, contributor, variant.embedSize),
    ),
  );

  /** 单元格左上角与水平中心：最后一行不满时整行居中 */
  function cellOrigin(index: number): { top: number; cx: number } {
    const row = Math.floor(index / cols);
    const col = index % cols;
    const itemsInRow = Math.min(cols, contributors.length - row * cols);
    const rowOffset = ((cols - itemsInRow) * cellWidth) / 2;
    const left = variant.padding + rowOffset + col * cellWidth;
    return { top: gridTop + row * cellHeight, cx: left + r };
  }

  const ring = variant.avatarSize >= 72 ? 2 : 1.5;
  const cells: string[] = [];
  contributors.forEach((contributor, index) => {
    const { top, cx } = cellOrigin(index);
    const href = avatars[index];
    const layout = layouts[index];
    cells.push(`    <a href="${escapeXml(contributor.url)}" target="_blank">`);
    cells.push(
      `      <title>${escapeXml(contributor.name)}（${contributor.contributions} 次贡献）</title>`,
    );
    cells.push(
      `      <circle cx="${cx}" cy="${top + r}" r="${r + ring}" fill="#ffffff" stroke="${BORDER_COLOR}"/>`,
    );
    if (href) {
      cells.push(
        `      <image x="${cx - r}" y="${top}" width="${variant.avatarSize}" height="${variant.avatarSize}" clip-path="url(#avatar-clip-${index})" xlink:href="${href}"/>`,
      );
    }
    if (layout) {
      // 基线 = 头像下沿（含描边）+ 顶部间距 + 字形高度
      const firstBaseline =
        top + variant.avatarSize + ring + NAME_GAP + NAME_ASCENT;
      layout.lines.forEach((line, lineIndex) => {
        const y = firstBaseline + lineIndex * NAME_LINE_HEIGHT;
        cells.push(
          `      <text x="${cx}" y="${y}" text-anchor="middle" font-family="${FONT_FAMILY}"` +
            ` font-size="${layout.fontSize}" font-weight="600" fill="${TEXT_COLOR}">${escapeXml(line)}</text>`,
        );
      });
    }
    cells.push("    </a>");
  });

  const clipPaths = contributors
    .map((_, index) => {
      const { top, cx } = cellOrigin(index);
      return `    <clipPath id="avatar-clip-${index}"><circle cx="${cx}" cy="${top + r}" r="${r}"/></clipPath>`;
    })
    .join("\n");

  const title = variant.title
    ? `  <text x="${width / 2}" y="${variant.padding + TITLE_HEIGHT / 2}" dy="0.35em"
        text-anchor="middle" font-family="${FONT_FAMILY}"
        font-size="22" font-weight="600" fill="${TEXT_COLOR}">Contributors · ${contributors.length}</text>\n`
    : "";

  const background = variant.title
    ? `  <rect width="100%" height="100%" rx="8" fill="#ffffff" stroke="${BORDER_COLOR}"/>\n`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"
     role="img" aria-label="Contributors">
  <defs>
${clipPaths}
  </defs>
${background}${title}  <g>
${cells.join("\n")}
  </g>
</svg>
`;
}
