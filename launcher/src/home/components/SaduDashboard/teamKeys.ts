/** The rows of the matches card, one per team the owner follows. The first two names date from two fixed teams. */
export const TEAM_KEYS = ["sadu-hilal", "sadu-nassr", "sadu-team-3", "sadu-team-4"] as const;
export type TeamKey = (typeof TEAM_KEYS)[number];

export const teamSlot = (key: string | undefined) => TEAM_KEYS.indexOf(key as TeamKey);
