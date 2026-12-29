import type { AppRecord, AppsPlatform } from "../../contracts/apps";
import type { SettingsService, SettingsSnapshot } from "../../contracts/preferences";
import type { Translate } from "../i18n/createTranslations";

/** Buttons that open nothing but something of SDU's own. They stand among the apps: placed, moved and removed as those. */
export const QURAN_TILE = "sdu:quran";
export const GUESTS_TILE = "sdu:guests";
/** As long as a Samsung store name, so that no TV takes them for a part of its system. */
const PACKAGE = "sduOwnTile";

const NAMES = { [GUESTS_TILE]: "guests.title", [QURAN_TILE]: "quran.title" } as const;

type OwnTile = keyof typeof NAMES;

export const ownTileIds = ({ saduGuestWifi, saduQuranRadio }: SettingsSnapshot) =>
  ([QURAN_TILE, GUESTS_TILE] as const).filter((id) => (id === QURAN_TILE ? saduQuranRadio : saduGuestWifi !== null));

export const OWN_TILES = [QURAN_TILE, GUESTS_TILE] as const;

/** The TV's apps and those buttons in one list. */
export const withOwnTiles = (
  platform: AppsPlatform,
  settings: Pick<SettingsService, "getSnapshot">,
  { open, translate }: { open(id: string): void; translate: Translate },
): AppsPlatform => {
  const isOwn = (id: string): id is OwnTile => id in NAMES;
  return {
    ...platform,
    readInstalled: (done) =>
      platform.readInstalled((records) =>
        done(
          Array.isArray(records)
            ? [
                ...(records as AppRecord[]),
                ...ownTileIds(settings.getSnapshot()).map((id) => ({
                  iconPath: "",
                  id,
                  name: translate(NAMES[id]),
                  packageId: PACKAGE,
                })),
              ]
            : records,
        ),
      ),
    launch(app, refresh) {
      if (isOwn(app.id)) {
        open(app.id);
      } else {
        platform.launch(app, refresh);
      }
    },
  };
};
