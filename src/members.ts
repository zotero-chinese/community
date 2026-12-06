export type MemberType = "regular" | "honorary" | "advisor";
export type MemberStatus = "active" | "inactive" | "emeritus";
export interface CommunityMember {
  name: string;
  github?: string;
  institution?: string;
  roles: string[];
  memberType: MemberType;
  status: MemberStatus;
  since?: string;
  until?: string;
}

export const members = [
  {
    name: "Northword",
    github: "northword",
    institution: "大学",
    roles: ["核心维护者", "开发者"],
    memberType: "regular",
    status: "active",
    since: "2024-01-01",
  },
] satisfies CommunityMember[];
