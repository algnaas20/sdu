import type { InstalledApp } from "../contracts/launcher";

// Preserve preview IDs before sorting, including the partial last row.
const NAMES = [
  "YouTube",
  "Netflix",
  "Stremio",
  "Prime Video",
  "Spotify - Music and Podcasts",
  "TizenBrew",
  "Disney+",
  "Plex",
  "Apple TV",
  "BBC iPlayer",
  "Channel 4",
  "Crunchyroll",
  "DAZN",
  "discovery+",
  "Hulu",
  "ITVX",
  "Jellyfin",
  "Max",
  "My5",
  "NOW",
  "Paramount+",
  "Rakuten TV",
  "Samsung TV Plus",
  "Tubi",
  "Twitch",
] as const;

export const previewAppId = (name: (typeof NAMES)[number]) => "demo" + NAMES.indexOf(name);

const COLOURS = ["#ff5a4f", "#2f7bff", "#12b886", "#ffb020", "#8a5bff", "#ff4fa0", "#19b5d8", "#7ac74f"];
const SHAPES = [
  "<path d='M124 92l92 60-92 60z'/>",
  "<circle cx='152' cy='152' r='54' fill='none' stroke='#fff' stroke-width='26'/>",
  "<rect x='92' y='104' width='120' height='96' rx='22'/>",
  "<path d='M152 82l66 70-66 70-66-70z'/>",
  "<path d='M88 196c0-60 30-104 64-104s64 44 64 104z'/>",
];
/** Made-up icons at the size a TV stores (304 px), so the tiles can be judged on a PC without anybody's logo. */
const sampleIcon = (index: number) => {
  const colour = COLOURS[index % COLOURS.length];
  // One in six is a wide banner, as Android TV apps have.
  const width = index % 6 === 4 ? 540 : 304;
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='" +
    width +
    "' height='304'><defs><linearGradient id='g' x2='1' y2='1'><stop stop-color='" +
    colour +
    "'/><stop offset='1' stop-color='" +
    COLOURS[(index * 3 + 5) % COLOURS.length] +
    "'/></linearGradient></defs><rect width='" +
    width +
    "' height='304' rx='" +
    (width === 304 ? 66 : 0) +
    "' fill='url(#g)'/><g fill='#fff' transform='translate(" +
    (width - 304) / 2 +
    ")'>" +
    SHAPES[index % SHAPES.length] +
    "</g></svg>";
  return "data:image/svg+xml," + encodeURIComponent(svg);
};

export const previewApps: readonly InstalledApp[] = Object.freeze(
  NAMES.map((name, index) => Object.freeze({ id: "demo" + index, name, icon: sampleIcon(index) })).sort((left, right) =>
    left.name.localeCompare(right.name),
  ),
);
