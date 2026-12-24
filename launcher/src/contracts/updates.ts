import type { Store } from "../shared/state/createStore";

export type LauncherUpdateCheck = "idle" | "checking" | "current" | "failed";

// What the TV can do with a newer SDU release. "unavailable": no root shell, the notice only tells.
// "pconly": the release changes config.xml, which only an install from the PC can register.
// "notallowed": Android's question was refused or nobody answered it; a press asks again.
export type LauncherUpdateInstall =
  "none" | "unavailable" | "downloading" | "ready" | "installing" | "failed" | "notallowed" | "pconly";

// "manual": the TV downloads by itself and installs on a press. "auto": it also installs by itself once Home
// has been left alone for a while and nothing plays.
export type SduUpdateMode = "manual" | "auto";

export interface LauncherUpdateSnapshot {
  // Result of the last check started from Settings. Background checks stay silent.
  readonly check: LauncherUpdateCheck;
  readonly install: LauncherUpdateInstall;
  readonly installedVersion: string;
  readonly latestVersion: string | null;
  readonly releaseNotes: readonly string[];
  readonly unread: boolean;
}

export interface LauncherUpdateNotice extends Store<LauncherUpdateSnapshot> {
  acknowledge(): void;
  checkNow(): void;
  // Download if needed, then install on the TV. Home closes and opens again.
  install(): void;
}

export interface SduUpdateStatus {
  readonly stage: string;
  readonly state: "downloading" | "ready" | "installing" | "installed" | "failed";
  readonly version: string;
}

export interface SduRelease {
  readonly sha256: string;
  readonly version: string;
}

// Where a TV finds its releases: the GitHub API address and how to read its answer. Samsung and Android TVs
// have separate releases in the same repository.
export interface SduReleaseSource {
  read(value: unknown): SduRelease | null;
  readonly url: string;
}

export interface SduUpdateInstaller {
  // Tells the install job that this Home started; without it the job puts the previous files back.
  confirm(version: string): Promise<void>;
  fetch(version: string, sha256: string): Promise<void>;
  install(version: string): Promise<void>;
  // undefined: no root shell on this TV. null: nothing downloaded yet.
  status(): Promise<SduUpdateStatus | null | undefined>;
}
