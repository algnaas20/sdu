/* eslint-disable no-param-reassign -- a canvas is drawn by setting its context */
import { glassLight, rimWidth } from "./glassLight";
import { moonAge, type TuraifMoment, type TuraifScene } from "./turaifTimeline";

/** The page is laid out at this size on every TV (index.html). */
export const TURAIF_WIDTH = 1920;
export const TURAIF_HEIGHT = 1080;
const LAND_TOP = 500;
const SOFT_WIDTH = 480;
const SOFT_HEIGHT = 270;
const CLEAR_WIDTH = 960;
const CLEAR_HEIGHT = 540;
const TAU = Math.PI * 2;

/** How deep the brown of the glass is at each hour: cream text must stay readable over a bright sky. */
const GLASS_TINT: Record<TuraifScene, number> = {
  night: 0.04,
  dawn: 0.16,
  sunrise: 0.62,
  noon: 0.6,
  asr: 0.62,
  sunset: 0.36,
  dusk: 0.16,
};

/** How much of the wallpaper the glass lets through, in percent: the owner's choice in Settings. */
export const GLASS_CLARITY = [20, 40, 60, 80, 100] as const;
export const DEFAULT_CLARITY = 60;
let clarity: number = DEFAULT_CLARITY;
/** True when it changed and every pane has to be painted again. */
export const setGlassClarity = (percent: number) => {
  const changed = percent !== clarity;
  clarity = percent;
  return changed;
};
/** At 60 the tint of the hour as it is; above, less of it; below, more, and a body of its own. */
const tintShare = () => (clarity >= DEFAULT_CLARITY ? 1 - (clarity - DEFAULT_CLARITY) / 62 : 1 + (60 - clarity) / 60);
const bodyShare = () => Math.max(0, DEFAULT_CLARITY - clarity) / 60;

const makeCanvas = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

interface Star {
  readonly light: number;
  readonly size: number;
  readonly x: number;
  readonly y: number;
}

/** A fixed sky of stars: the same every night, denser toward the top. */
export const stars: readonly Star[] = (() => {
  let seed = 20261224;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: 240 }, () => {
    const bright = random();
    return {
      x: random() * TURAIF_WIDTH,
      y: Math.pow(random(), 1.5) * 640,
      size: bright > 0.94 ? 1.9 : 0.7 + bright * 0.6,
      light: bright > 0.94 ? 0.95 : 0.25 + random() * 0.45,
    };
  });
})();

export const glow = (
  context: CanvasRenderingContext2D,
  { x, y }: { x: number; y: number },
  radius: number,
  colour: string,
  strength: number,
) => {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${colour},${strength})`);
  gradient.addColorStop(0.18, `rgba(${colour},${strength * 0.46})`);
  gradient.addColorStop(0.48, `rgba(${colour},${strength * 0.13})`);
  gradient.addColorStop(1, `rgba(${colour},0)`);
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

const drawSun = (context: CanvasRenderingContext2D, sun: NonNullable<TuraifMoment["sun"]>) => {
  const low = 1 - Math.min(1, sun.height * 1.7);
  const colour = `255,${Math.round(236 - 78 * low)},${Math.round(196 - 118 * low)}`;
  context.save();
  context.globalCompositeOperation = "lighter";
  glow(context, sun, 460 + 160 * low, colour, 0.5);
  glow(context, sun, 130, "255,232,190", 0.34);
  context.restore();
  const radius = 25 + 15 * low;
  const disc = context.createRadialGradient(sun.x, sun.y, radius * 0.7, sun.x, sun.y, radius);
  disc.addColorStop(0, `rgba(255,${Math.round(253 - 5 * low)},${Math.round(242 - 24 * low)},1)`);
  disc.addColorStop(1, `rgba(${colour},0)`);
  context.fillStyle = disc;
  context.fillRect(sun.x - radius, sun.y - radius, radius * 2, radius * 2);
};

/** The lit part of the disc for the moon's age, softened along the edge of the shadow. */
const moonDisc = (texture: CanvasImageSource, age: number, size: number) => {
  const mask = makeCanvas(size, size);
  const shape = mask.getContext("2d");
  const disc = makeCanvas(size, size);
  const context = disc.getContext("2d");
  if (!shape || !context) {
    return disc;
  }
  const r = size / 2;
  const waxing = age <= 0.5;
  const steps = 6;
  shape.fillStyle = `rgba(255,255,255,${1 / steps})`;
  shape.globalCompositeOperation = "lighter";
  shape.translate(r, r);
  // The horns of a crescent over Riyadh point up and away from the sun that has just set.
  shape.rotate(waxing ? 0.7 : -0.7);
  for (let index = 0; index < steps; index++) {
    const bulge = Math.cos(TAU * Math.min(0.999, Math.max(0.001, age + (index / steps - 0.5) * 0.035)));
    const side = waxing ? 1 : -1;
    shape.beginPath();
    for (let step = 0; step <= 60; step++) {
      const angle = -Math.PI / 2 + (Math.PI * step) / 60;
      shape.lineTo(side * Math.cos(angle) * r, Math.sin(angle) * r);
    }
    for (let step = 60; step >= 0; step--) {
      const angle = -Math.PI / 2 + (Math.PI * step) / 60;
      shape.lineTo(side * Math.cos(angle) * r * bulge, Math.sin(angle) * r);
    }
    shape.fill();
  }
  context.drawImage(texture, 0, 0, size, size);
  context.globalCompositeOperation = "destination-in";
  context.drawImage(mask, 0, 0);
  return disc;
};

const drawMoon = (
  context: CanvasRenderingContext2D,
  moon: NonNullable<TuraifMoment["moon"]>,
  texture: CanvasImageSource,
  hijriDay: number,
) => {
  const size = 84;
  // The far town is misty: a moon behind it would shine through the walls, so it fades out above the roofs.
  const clear = Math.min(1, Math.max(0, (640 - moon.y) / 70));
  if (!clear) {
    return;
  }
  const age = moonAge(hijriDay);
  const lit = (1 - Math.cos(TAU * age)) / 2;
  context.save();
  context.globalCompositeOperation = "lighter";
  glow(context, moon, 330, "150,176,235", (0.1 + 0.2 * lit) * clear);
  context.restore();
  context.save();
  context.globalAlpha = 0.1 * clear;
  context.drawImage(texture, moon.x - size / 2, moon.y - size / 2, size, size);
  context.globalAlpha = clear;
  context.drawImage(moonDisc(texture, age, size * 2), moon.x - size / 2, moon.y - size / 2, size, size);
  context.restore();
};

/** Tonight's moon alone, for the idle screen. */
export const paintMoonFace = (canvas: HTMLCanvasElement, texture: CanvasImageSource, hijriDay: number) => {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  const { width } = canvas;
  context.clearRect(0, 0, width, width);
  context.globalAlpha = 0.14;
  context.drawImage(texture, 0, 0, width, width);
  context.globalAlpha = 1;
  context.drawImage(moonDisc(texture, moonAge(hijriDay), width), 0, 0);
};

export interface TuraifArt {
  readonly land: CanvasImageSource;
  readonly sky: CanvasImageSource;
}

/** One still picture of the moment. Nothing here runs again until the moment changes. */
export const paintTuraif = (
  canvas: HTMLCanvasElement,
  moment: TuraifMoment,
  art: { readonly from: TuraifArt; readonly to?: TuraifArt; readonly moon?: CanvasImageSource },
  hijriDay: number,
) => {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  const layer = (name: "land" | "sky", y: number) => {
    context.drawImage(art.from[name], 0, y);
    if (art.to && moment.mix) {
      context.globalAlpha = moment.mix;
      context.drawImage(art.to[name], 0, y);
      context.globalAlpha = 1;
    }
  };
  context.fillStyle = "#05070f";
  context.fillRect(0, 0, TURAIF_WIDTH, TURAIF_HEIGHT);
  layer("sky", 0);
  // The clock and the dates sit on the bare sky.
  const top = context.createLinearGradient(0, 0, 0, 250);
  top.addColorStop(0, "rgba(6,9,20,0.42)");
  top.addColorStop(1, "rgba(6,9,20,0)");
  context.fillStyle = top;
  context.fillRect(0, 0, TURAIF_WIDTH, 250);
  if (moment.stars) {
    context.fillStyle = "#f3ecdd";
    for (const star of stars) {
      context.globalAlpha = star.light * moment.stars * Math.min(1, (680 - star.y) / 260);
      context.beginPath();
      context.arc(star.x, star.y, star.size, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
  }
  if (moment.moon && art.moon) {
    drawMoon(context, moment.moon, art.moon, hijriDay);
  }
  if (moment.sun) {
    drawSun(context, moment.sun);
  }
  layer("land", LAND_TOP);
};

/**
 * The same moment without its moon, half the size: what glass is cut from. Through glass the moon is a pale spot that
 * stands under somebody's words.
 */
export const paintBehindGlass = (moment: TuraifMoment, art: Parameters<typeof paintTuraif>[2]) => {
  const canvas = makeCanvas(CLEAR_WIDTH, CLEAR_HEIGHT);
  canvas.getContext("2d")?.scale(CLEAR_WIDTH / TURAIF_WIDTH, CLEAR_HEIGHT / TURAIF_HEIGHT);
  paintTuraif(canvas, { ...moment, moon: null }, art, 0);
  return canvas;
};

/** The picture as brown glass shows it: every shape still there, its colours drawn toward amber. */
export const clearCopy = (picture: HTMLCanvasElement, clear = makeCanvas(CLEAR_WIDTH, CLEAR_HEIGHT)) => {
  const context = clear.getContext("2d");
  if (context) {
    context.filter = "sepia(0.04) saturate(1.5) contrast(1.1) brightness(1.06)";
    context.drawImage(picture, -4, -2, CLEAR_WIDTH + 8, CLEAR_HEIGHT + 4);
    context.filter = "none";
  }
  return clear;
};

/** A small soft copy of the picture: the body of every glass card is cut from it, so no card needs a live blur. */
export const softCopy = (picture: HTMLCanvasElement, soft = makeCanvas(SOFT_WIDTH, SOFT_HEIGHT)) => {
  const context = soft.getContext("2d");
  if (!context) {
    return soft;
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.filter = "blur(0.8px) sepia(0.16) saturate(1.4)";
  // Drawn a little larger than the canvas, so the blur does not pull in empty edges.
  context.drawImage(picture, -8, -5, SOFT_WIDTH + 16, SOFT_HEIGHT + 10);
  context.filter = "none";
  return soft;
};

export interface PaneBox {
  readonly height: number;
  readonly radius: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

const roundedPath = (
  context: CanvasRenderingContext2D,
  inset: number,
  { width, height, radius }: PaneBox,
  fresh = true,
) => {
  const r = Math.max(0, Math.min(radius - inset, (width - inset * 2) / 2, (height - inset * 2) / 2));
  const right = width - inset;
  const bottom = height - inset;
  if (fresh) {
    context.beginPath();
  }
  context.moveTo(inset + r, inset);
  context.arcTo(right, inset, right, bottom, r);
  context.arcTo(right, bottom, inset, bottom, r);
  context.arcTo(inset, bottom, inset, inset, r);
  context.arcTo(inset, inset, right, inset, r);
  context.closePath();
};

/** Panels this large are painted at half size: their picture is soft anyway, and opening one must not stall. */
const LARGE_AREA = 500 * 1000;

export interface GlassLook {
  /** Extra tint for panels that carry a lot of text. */
  readonly depth?: number;
}

const lights = new Map<string, HTMLCanvasElement>();
const LIGHTS_KEPT = 20;

/** The light map of a size, computed once. */
const lightOf = (box: PaneBox, scale: number) => {
  const key = [box.width, box.height, box.radius, scale].join(":");
  const known = lights.get(key);
  if (known) {
    return known;
  }
  const canvas = makeCanvas(Math.round(box.width * scale), Math.round(box.height * scale));
  canvas.getContext("2d")?.putImageData(new ImageData(glassLight(box, scale), canvas.width, canvas.height), 0, 0);
  if (lights.size >= LIGHTS_KEPT) {
    lights.delete([...lights.keys()][0]);
  }
  lights.set(key, canvas);
  return canvas;
};

/** Computes the light of a panel before it is asked for, so its first opening does not wait for it. */
export const warmGlass = (box: Pick<PaneBox, "height" | "radius" | "width">) => {
  lightOf({ ...box, x: 0, y: 0 }, box.width * box.height > LARGE_AREA ? 0.5 : 1);
};

/**
 * Liquid glass over the wallpaper, in the order light meets it: the picture bends in the rounded rim, the brown of the
 * glass takes some of it away, then the lamps are mirrored in its surface. There are no drawn outlines.
 */
export const paintGlass = (
  canvas: HTMLCanvasElement,
  box: PaneBox,
  body: HTMLCanvasElement,
  moment: TuraifMoment,
  { depth = 0 }: GlassLook = {},
) => {
  const context = canvas.getContext("2d");
  if (!context || box.width < 2 || box.height < 2) {
    return;
  }
  const { x, y, width, height } = box;
  const large = width * height > LARGE_AREA;
  const size = large ? 0.5 : 1;
  const pixels = { width: Math.round(width * size), height: Math.round(height * size) };
  if (canvas.width !== pixels.width || canvas.height !== pixels.height) {
    canvas.width = pixels.width;
    canvas.height = pixels.height;
  }
  const scale = body.width / TURAIF_WIDTH;
  context.setTransform(size, 0, 0, size, 0, 0);
  context.clearRect(0, 0, width, height);
  context.save();
  roundedPath(context, 0, box);
  context.clip();
  context.drawImage(body, x * scale, y * scale, width * scale, height * scale, 0, 0, width, height);
  // Rings thin enough to flow into each other: the nearer the edge, the further out the glass looks.
  const rim = rimWidth(box);
  const ring = large ? 4 : 2;
  for (let inset = rim - ring; inset >= 0; inset -= ring) {
    const bend = 96 * Math.pow(1 - inset / rim, 2.4);
    context.save();
    context.beginPath();
    roundedPath(context, inset, box, false);
    roundedPath(context, inset + ring + 0.7, box, false);
    context.clip("evenodd");
    context.drawImage(
      body,
      (x - bend) * scale,
      (y - bend) * scale,
      (width + bend * 2) * scale,
      (height + bend * 2) * scale,
      0,
      0,
      width,
      height,
    );
    context.restore();
  }
  const tint = Math.min(
    1,
    (GLASS_TINT[moment.from] + (GLASS_TINT[moment.to] - GLASS_TINT[moment.from]) * moment.mix + depth) * tintShare(),
  );
  context.globalCompositeOperation = "multiply";
  context.fillStyle = `rgba(142,126,124,${tint})`;
  context.fillRect(0, 0, width, height);
  // The sky brightens toward the horizon; the glass deepens with it, so the lower lines read as well as the upper.
  const horizon = context.createLinearGradient(0, 300 - y, 0, 680 - y);
  horizon.addColorStop(0, "rgba(150,96,62,0)");
  horizon.addColorStop(1, `rgba(150,96,62,${0.7 * tint})`);
  context.fillStyle = horizon;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "lighter";
  context.fillStyle = `rgba(96,52,26,${0.12 - tint * 0.1})`;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "source-over";
  if (bodyShare()) {
    context.fillStyle = `rgba(74,46,32,${bodyShare() * 0.85})`;
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(lightOf(box, size), 0, 0, width, height);
  context.restore();
};

/** Out of focus: seen through the panels that carry text, and behind the list of all apps. */
export const deepCopy = (soft: HTMLCanvasElement, deep = makeCanvas(SOFT_WIDTH, SOFT_HEIGHT)) => {
  const context = deep.getContext("2d");
  if (context) {
    context.filter = "blur(8px)";
    context.drawImage(soft, -24, -14, SOFT_WIDTH + 48, SOFT_HEIGHT + 28);
    context.filter = "none";
  }
  return deep;
};

/** Behind the list of all apps: the same hour, dimmed, so the names read at once. */
export const paintCalm = (canvas: HTMLCanvasElement, deep: HTMLCanvasElement) => {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  context.drawImage(deep, 0, 0, canvas.width, canvas.height);
  const shade = context.createLinearGradient(0, 0, 0, canvas.height);
  shade.addColorStop(0, "rgba(40,25,18,0.56)");
  shade.addColorStop(1, "rgba(26,16,12,0.72)");
  context.fillStyle = shade;
  context.fillRect(0, 0, canvas.width, canvas.height);
};
