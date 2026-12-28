import type { SduReleaseSource, SduUpdateInstaller } from "../../contracts/updates";
import { readReleaseFor } from "../../services/createLauncherUpdates";
import { SDU_REPOSITORY, SDU_VERSION } from "../../shared/sduVersion";

// The LG file lies beside the others in the same release: vX.Y.Z carries sdu-lg-X.Y.Z.ipk.
export const webosAssetName = (version: string) => "sdu-lg-" + version + ".ipk";
const readWebosRelease = readReleaseFor("v", webosAssetName);

export const WEBOS_RELEASES: SduReleaseSource = {
  url: "https://api.github.com/repos/" + SDU_REPOSITORY + "/releases?per_page=100",
  read(value) {
    for (const item of Array.isArray(value) ? (value as unknown[]) : []) {
      const release = readWebosRelease(item);
      if (release) {
        return release;
      }
    }
    return null;
  },
};

// An ordinary app may not install anything on an LG, itself neither: SDU says that there is a new one, and the computer
// it was installed from brings it. `undefined` is how an installer says so.
const installer: SduUpdateInstaller = {
  confirm: () => Promise.resolve(),
  fetch: () => Promise.resolve(),
  install: () => Promise.resolve(),
  status: () => Promise.resolve(undefined),
};

export const createWebosUpdates = () => ({
  byComputer: true,
  installer,
  release: WEBOS_RELEASES,
  version: SDU_VERSION,
});
