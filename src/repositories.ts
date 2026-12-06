interface Repositorie {
  repo: string;
  name?: string;
  enabled?: boolean;
}

export const repositories: Repositorie[] = [
  {
    repo: "zotero-chinese/wiki",
    enabled: true,
  },
  {
    repo: "zotero-chinese/styles",
    enabled: true,
  },
  {
    repo: "zotero-chinese/zotero-plugins",
    enabled: true,
  },
  {
    repo: "l0o0/translators_CN",
    enabled: true,
  },
];
