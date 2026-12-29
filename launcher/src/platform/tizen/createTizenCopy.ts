import type { TvCopy } from "../../shared/copySettings/copySettings";

import type { ReadonlyTizenFilesystem } from "./readonlyFilesystem";
import { createServiceLine } from "./serviceLine";

/** Settings from TV to TV on a Samsung: its page can open no door, SDU's own service does (service/cameras/share.ts). */
export const createTizenCopy = (files: ReadonlyTizenFilesystem | undefined): TvCopy => {
  const line = createServiceLine({ files });
  return {
    give: (settings) =>
      line.send("give", { settings }).then((answer) => (answer as { code?: string } | undefined)?.code ?? ""),
    stop: () => void line.send("give", {}),
    take: (code) =>
      line
        .send("take", { code })
        .then((answer) => (answer as { settings?: string } | undefined)?.settings || undefined),
  };
};
