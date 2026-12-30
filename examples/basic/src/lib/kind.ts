export const Kind = { MEMBER: "member", ADMIN: "admin" } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];
