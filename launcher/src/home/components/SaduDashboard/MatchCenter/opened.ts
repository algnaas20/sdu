import type { Season } from "./matchReport";

/** What was pressed on the sheet: a player or a team. */
export type Opened =
  | {
      readonly id?: string;
      readonly kind: "player";
      readonly name: string;
      readonly season?: Season;
      readonly team?: TeamRef;
    }
  | { readonly kind: "team"; readonly team: TeamRef };
export interface TeamRef {
  readonly id?: string;
  readonly logo?: string;
  readonly name: string;
}
