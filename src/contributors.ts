export interface Contributor {
  /**
   * 贡献者的显示名称
   */
  name: string;
  /**
   * 贡献者的 GitHub 用户名
   *
   * 如果没有配置 links 和 avatar，网站将根据这个属性生成链接和头像
   */
  github: string;
  /**
   * 名称别名
   *
   * 主要针对多个账号属于同一个人的情况
   */
  alias?: string[];
  /**
   * 邮箱别名
   *
   * 主要针对多个账号属于同一个人的情况
   */
  emailAlias?: string[];
  /**
   * 主页
   *
   * 可以连接到个人主页，如果不填，默认使用 GitHub 主页
   */
  links?: string[];
  /**
   * 头像
   *
   * 如果不填，网站将根据 `github` 生成头像
   */
  avatar?: string;
}

/**
 * 生成数据中的单条贡献者
 *
 * 由 `scripts/generate-contributors.ts` 生成，详见 `docs/contributors.md`。
 */
export interface GeneratedContributor {
  /** 显示名：有档案记录用档案的 name，否则用 login */
  name: string;
  /** GitHub login */
  github: string;
  /** 贡献次数 */
  contributions: number;
  /** 头像路径，约定所有路径字段相对 `generated/` 根目录 */
  avatar: string;
  /** 档案 links[0] 或 https://github.com/{login} */
  url: string;
}

/**
 * 一份产物文件的顶层结构
 *
 * 由 `scripts/generate-contributors.ts` 生成，详见 `docs/contributors.md`。
 */
export interface GeneratedContributorsData {
  /** "owner/name"，组织级为组织名如 "zotero-chinese" */
  repo: string;
  /** 生成日期（YYYY-MM-DD）。粒度为日：数据无变化则产物不变，避免空提交 */
  generatedAt: string;
  totalContributions: number;
  contributors: GeneratedContributor[];
}

export const wikiContributors: Contributor[] = [
  {
    name: "Northword",
    github: "northword",
    alias: ["northword"],
    emailAlias: ["44738481+northword@users.noreply.github.com"],
  },
  {
    name: "Chikit-L",
    github: "Chikit-L",
    alias: ["Chikit_L", "Chikit"],
  },
  {
    name: "l0o0",
    github: "l0o0",
  },
  {
    name: "阿狸",
    github: "Comte0825",
    alias: ["Comte0825", "Ali"],
  },
  {
    name: "Maple-YZ",
    github: "Maple-YZ",
  },
  {
    name: "jiaojiaodubai",
    github: "jiaojiaodubai",
  },
  {
    name: "可口可乐",
    github: "wakewon",
    alias: ["Victor", "wakewon"],
  },
  {
    name: "syt2",
    github: "syt2",
  },
  {
    name: "windingwind",
    github: "windingwind",
    alias: ["winding"],
  },
  {
    name: "X木林森 Z2.3",
    github: "MoYuXianR",
    alias: ["MoYuXianR"],
  },
  {
    name: "zepinglee",
    github: "zepinglee",
  },
  {
    name: "redleafnew",
    github: "redleafnew",
    alias: ["韩小土"],
    emailAlias: ["redleafnew@163.com"],
  },
];
