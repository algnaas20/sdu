// Draws the pictures of SDU's own settings menu (sdu/watcher/menu on Samsung, GlassStage.java on Android), out of the same
// glass, weave and icons as the launcher. Run it again after a change here: `node tools/menu-art.mjs` (CHROMIUM names a browser when Playwright has none of its own). The pictures are built into the watcher and into the Android app; what only Android shows lies in the app itself.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { glassLight } from "../launcher/src/shared/turaif/glassLight.ts";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const out = at("../sdu/watcher/menu/art/");
const androidOut = at("../android/app/src/main/assets/glass/");
mkdirSync(out, { recursive: true });
mkdirSync(androidOut, { recursive: true });

const CREAM = "#fff1dc";
/** Name of the picture: the icon of the kit it is drawn from. */
const ICONS = {
  account: "user-round",
  ai: "sparkles",
  audiolanguage: "languages",
  bluetooth: "bluetooth",
  brightness: "sun",
  captions: "captions",
  connection: "wifi",
  energy: "leaf",
  game: "gamepad-2",
  lan: "ethernet-port",
  multiview: "picture-in-picture-2",
  numbers: "hash",
  original: "panels-top-left",
  picture: "monitor",
  picturemode: "circle-dot",
  settings: "settings",
  sleep: "moon-star",
  smartfeature: "sliders-horizontal",
  sound: "volume-2",
  soundmode: "audio-lines",
  soundoutput: "speaker",
  support: "life-buoy",
  system: "shield-check",
  person: "user-round",
  prayer: "sunset",
  trophy: "trophy",
  car: "car-front",
  camera: "cctv",
};
/** Android has other settings, and a panel of its sources. */
const ANDROID_ICONS = {
  apps: "layout-grid",
  disc: "disc-3",
  hdmi: "hdmi-port",
  "key-delete": "delete",
  "key-shift": "arrow-big-up",
  keyboard: "keyboard",
  power: "power",
  receiver: "router",
  smart: "sparkles",
  source: "monitor-up",
  tv: "tv",
};
const svg = async (name, size, colour = CREAM, stroke = 1.75) => {
  const { __iconData } = await import(`../node_modules/lucide-preact/dist/esm/icons/${name}.mjs`);
  const parts = __iconData.node.map(
    ([tag, { key: _key, ...rest }]) =>
      `<${tag} ${Object.entries(rest)
        .map(([attribute, value]) => `${attribute}="${value}"`)
        .join(" ")}/>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${colour}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" style="display:block">${parts.join("")}</svg>`;
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
const save = async (name, width, height, html, folder = out) => {
  await page.setContent(`<body style="margin:0;background:transparent">${html}</body>`);
  const picture = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width, height } });
  writeFileSync(`${folder}${name}.png`, picture);
};
/** The light on a drop of glass, exactly as the launcher works it out. */
const light = (shape) => {
  const pixels = Buffer.from(glassLight(shape)).toString("base64");
  return `<canvas id="c" width="${shape.width}" height="${shape.height}" style="position:absolute;inset:0"></canvas><script>{const b=atob("${pixels}");const d=new Uint8ClampedArray(b.length);for(let i=0;i<b.length;i++)d[i]=b.charCodeAt(i);document.getElementById("c").getContext("2d").putImageData(new ImageData(d,${shape.width},${shape.height}),0,0)}</script>`;
};
const box = (width, height, style, inner = "") =>
  `<div style="position:relative;box-sizing:border-box;width:${width}px;height:${height}px;${style}">${inner}</div>`;

const BODY = "background:linear-gradient(180deg,#5b3b2a,#3d2114 46%,#29130b)";
/** Room round a panel for its shadow. */
const ROOM = 36;
for (const [name, width, height, radius] of [
  ["quick", 420, 566, 46],
  ["list", 525, 704, 46],
]) {
  await save(
    `${name}-body`,
    width + ROOM * 2,
    height + ROOM * 2,
    `<div style="padding:${ROOM}px">${box(width, height, `border-radius:${radius}px;${BODY};box-shadow:0 10px 26px #00000073`)}</div>`,
  );
  await save(`${name}-light`, width, height, box(width, height, "", light({ width, height, radius })));
}
// Stretched between their corners (nine pieces).
await save(
  "bubble",
  96,
  96,
  box(96, 96, `border-radius:28px;${BODY};box-shadow:inset 0 1px 1px #ffffff66,inset 0 0 0 1px #ffe6c84d`),
);
await save("card", 64, 64, box(64, 64, "border-radius:24px;background:#ffe9d012;box-shadow:inset 0 0 0 1px #ffe6c81f"));
await save(
  "plate",
  64,
  64,
  box(64, 64, "border-radius:22px;background:#ffffff2e;box-shadow:inset 0 1px 1px #ffffff8c"),
);
// The ring stands four pixels outside what it marks; the numbers are the corners of the thing itself.
for (const [name, radius] of [
  ["ring-row", 22],
  ["ring-dot", 26],
  ["ring-pill", 29],
  ["ring-tab", 34],
  ["ring-round", 46],
]) {
  const size = radius * 2 + 8;
  await save(
    name,
    size + 24,
    size + 24,
    `<div style="padding:12px">${box(size, size, `border-radius:${radius + 4}px;border:3px solid #ffe4b8;box-shadow:0 0 12px #ffd69e59,inset 0 0 8px #ffd69e26`)}</div>`,
  );
}
await save("spot", 24, 24, box(24, 24, "border-radius:12px;background:#fff"));
await save(
  "tile",
  84,
  84,
  box(84, 84, "border-radius:42px;background:#ffe9d01c", light({ width: 84, height: 84, radius: 42 })),
);
await save(
  "tile-on",
  84,
  84,
  box(
    84,
    84,
    "border-radius:42px;background:linear-gradient(160deg,#ffe2b0cc,#d99a5acc)",
    light({ width: 84, height: 84, radius: 42 }),
  ),
);
await save("tab", 68, 68, box(68, 68, `border-radius:34px;${BODY}`, light({ width: 68, height: 68, radius: 34 })));
await save("pill", 120, 58, box(120, 58, `border-radius:29px;${BODY}`, light({ width: 120, height: 58, radius: 29 })));
await save(
  "back",
  52,
  52,
  box(52, 52, "border-radius:26px;background:#ffe9d01c", light({ width: 52, height: 52, radius: 26 })),
);

// A switch is its groove, the light in it and the knob, so that the knob can glide and the light come up.
await save("switch-track", 72, 40, box(72, 40, "border-radius:20px;background:#f4ecdc10;border:2px solid #d9c2a8a6"));
await save(
  "switch-lit",
  72,
  40,
  box(72, 40, "border-radius:20px;background:linear-gradient(160deg,#ffe2b0,#e0a965);border:2px solid #ffe4b8"),
);
for (const [name, colour] of [
  ["switch-knob", "#d9c2a8"],
  ["switch-knob-lit", "#2a1510"],
]) {
  await save(
    name,
    34,
    34,
    `<div style="padding:4px">${box(26, 26, `border-radius:13px;background:${colour};box-shadow:0 2px 4px #0000004d`)}</div>`,
  );
}
await save("track", 24, 8, box(24, 8, "border-radius:4px;background:#f4ecdc3d"));
await save("fill", 24, 8, box(24, 8, "border-radius:4px;background:linear-gradient(180deg,#ffe2b0,#e0a965)"));
await save(
  "knob",
  36,
  36,
  `<div style="padding:4px">${box(28, 28, "border-radius:14px;background:radial-gradient(circle at 36% 30%,#fff,#ffe9c9 55%,#d9a566);box-shadow:0 2px 4px #00000066")}</div>`,
);
await save("choice-off", 34, 34, box(34, 34, "border-radius:17px;border:2px solid #d9c2a8a6"));
await save(
  "choice-on",
  34,
  34,
  box(
    34,
    34,
    "border-radius:17px;background:linear-gradient(160deg,#ffe2b0,#d99a5a)",
    `<div style="position:absolute;inset:6px">${await svg("check", 22, "#2a1510", 3)}</div>`,
  ),
);
await save("dot-off", 10, 10, box(10, 10, "border-radius:5px;background:#fff1dc4d"));
await save("dot-on", 10, 10, box(10, 10, "border-radius:5px;background:#ffd69e"));
await save("line", 8, 2, box(8, 1, "background:#e9d6bf33"));
await save("thumb", 6, 24, box(6, 24, "border-radius:3px;background:#e9ceb573"));

const weave = readFileSync(at("../launcher/assets/turaif/sadu-uwairjan.webp")).toString("base64");
await save(
  "weave",
  440,
  24,
  box(
    440,
    24,
    `background:url(data:image/webp;base64,${weave}) center/auto 24px round no-repeat;opacity:.85;-webkit-mask-image:linear-gradient(90deg,transparent,#000 40px,#000 400px,transparent)`,
  ),
);
// The volume bar: the body with room for its shadow, its light, and the band that is woven from the bottom up.
const VOLUME = { width: 58, height: 420, radius: 29 };
await save(
  "volume-body",
  VOLUME.width + ROOM * 2,
  VOLUME.height + ROOM * 2,
  `<div style="padding:${ROOM}px">${box(VOLUME.width, VOLUME.height, `border-radius:${VOLUME.radius}px;${BODY};box-shadow:0 10px 26px #00000073`)}</div>`,
);
await save("volume-light", VOLUME.width, VOLUME.height, box(VOLUME.width, VOLUME.height, "", light(VOLUME)));
// The mark that stays while the sound is off.
const MUTE = { width: 68, height: 68, radius: 34 };
await save(
  "mute-body",
  MUTE.width + ROOM * 2,
  MUTE.height + ROOM * 2,
  `<div style="padding:${ROOM}px">${box(MUTE.width, MUTE.height, `border-radius:${MUTE.radius}px;${BODY};box-shadow:0 10px 26px #00000073`)}</div>`,
);
await save("mute-light", MUTE.width, MUTE.height, box(MUTE.width, MUTE.height, "", light(MUTE)));
// The notice before the TV is turned off: its glass, and the band that grows shorter with the time that is left.
const AWAY = { width: 600, height: 148, radius: 46 };
await save(
  "away-body",
  AWAY.width + ROOM * 2,
  AWAY.height + ROOM * 2,
  `<div style="padding:${ROOM}px">${box(AWAY.width, AWAY.height, `border-radius:${AWAY.radius}px;${BODY};box-shadow:0 10px 26px #00000073`)}</div>`,
);
// What of a camera's picture is seen in its notice: round at the corners like everything of glass.
await save("camera-mask", 392, 220, `<div style="width:392px;height:220px;border-radius:28px;background:#fff"></div>`);
await save("away-light", AWAY.width, AWAY.height, box(AWAY.width, AWAY.height, "", light(AWAY)));
for (const [name, look] of [
  ["away-weave", ""],
  ["away-weave-dim", "opacity:.26;filter:grayscale(.7)"],
]) {
  await save(
    name,
    544,
    20,
    box(
      544,
      20,
      `background:url(data:image/webp;base64,${weave}) center/auto 20px repeat-x;-webkit-mask-image:linear-gradient(90deg,transparent,#000 14px,#000 530px,transparent);${look}`,
    ),
  );
}
for (const [name, look] of [
  ["volume-weave", ""],
  ["volume-weave-dim", "opacity:.26;filter:grayscale(.7)"],
]) {
  await save(
    name,
    30,
    290,
    `<div style="position:absolute;left:0;top:290px;width:290px;height:30px;transform-origin:0 0;transform:rotate(-90deg);background:url(data:image/webp;base64,${weave}) -25px center/auto 30px repeat-x;-webkit-mask-image:linear-gradient(90deg,transparent,#000 8px,#000 282px,transparent);${look}"></div>`,
  );
}
// Where the woven part of the band ends: a line of light that comes up with each step and goes out again.
await save(
  "volume-crest",
  30,
  40,
  `<div style="position:absolute;left:0;top:0;width:30px;height:40px;background:radial-gradient(62% 15% at 50% 50%,#fff8ea 0,#ffe0b0 34%,#ffb86b00 100%)"></div>`,
);
// Twice as large as they are drawn: they swell a little under the remote and stay sharp.
for (const [name, icon] of [
  ["volume-on", "volume-2"],
  ["volume-low", "volume-1"],
  ["volume-off", "volume-x"],
]) {
  await save(name, 56, 56, await svg(icon, 56, CREAM, 2));
}
for (const [name, icon] of Object.entries(ICONS)) {
  await save(`icon-${name}`, 80, 80, await svg(icon, 80));
}
for (const [name, icon] of Object.entries(ANDROID_ICONS)) {
  await save(`icon-${name}`, 80, 80, await svg(icon, 80), androidOut);
}
// Rubbing out goes the way the writing came: to the right in Arabic.
await save("icon-key-delete-rtl", 80, 80, `<div style="width:80px;transform:scaleX(-1)">${await svg("delete", 80)}</div>`, androidOut);
for (const [name, icon, size] of [
  ["left", "chevron-left", 28],
  ["right", "chevron-right", 28],
  ["up", "chevron-up", 28],
  ["down", "chevron-down", 28],
  ["away", "arrow-up-right", 26],
]) {
  await save(`arrow-${name}`, size, size, await svg(icon, size, "#e9ceb5", 2));
}
await browser.close();
