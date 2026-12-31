export const Kind = { ADMIN: "admin", MEMBER: "member" } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];
