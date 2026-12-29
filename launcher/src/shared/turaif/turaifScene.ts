/* eslint-disable no-param-reassign -- a canvas is sized and drawn in place */
import {
  clearCopy,
  deepCopy,
  type GlassLook,
  paintBehindGlass,
  paintCalm,
  paintGlass,
  paintTuraif,
  type PaneBox,
  setGlassClarity,
  softCopy,
  type TuraifArt,
} from "./turaifPainter";
import { momentKey, type TuraifMoment, type TuraifScene } from "./turaifTimeline";

const FOLDER = "assets/turaif/";
const RETRY_MS = 60 * 1000;

const nextFrame = () => new Promise((resolve) => window.requestAnimationFrame(resolve));

export const loadImage = (file: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Wallpaper file missing: " + file));
    image.src = FOLDER + file;
  });

export interface GlassPane {
  readonly canvas: HTMLCanvasElement;
  look(): GlassLook;
  measure(): PaneBox;
}

let aside: boolean | undefined;
/**
 * Whether the glass can be painted on a canvas aside. Chromium 79 (LG of 2021) has one that refuses to cut by a fill rule,
 * and that error left the whole page without the remote.
 */
const drawsAside = () => {
  if (aside === undefined) {
    try {
      const context = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(1, 1).getContext("2d") : null;
      context?.clip("evenodd");
      aside = context !== null;
    } catch {
      aside = false;
    }
  }
  return aside;
};

/**
 * Paints aside and hands the canvas a finished bitmap. A canvas that keeps its drawing commands is sent along again with
 * every small change on the page (the countdown, once a second); a bitmap is not.
 */
const present = (canvas: HTMLCanvasElement, paint: (target: HTMLCanvasElement) => void) => {
  // eslint-disable-next-line compat/compat -- engines without it draw on the canvas itself
  const apart = drawsAside() ? new OffscreenCanvas(canvas.width, canvas.height) : undefined;
  const screen = apart && canvas.getContext("bitmaprenderer");
  if (!apart || !screen) {
    paint(canvas);
    return;
  }
  paint(apart as unknown as HTMLCanvasElement);
  if (canvas.width !== apart.width || canvas.height !== apart.height) {
    canvas.width = apart.width;
    canvas.height = apart.height;
  }
  screen.transferFromImageBitmap(apart.transferToImageBitmap());
};

/**
 * Draws the Turaif wallpaper of the hour and the glass cut from it. It has no loop and no timer of its own: the clock
 * hands it a moment once a minute, and a moment that looks the same as the last one is dropped.
 */
export const createTuraifScene = () => {
  const panes = new Set<GlassPane>();
  const art = new Map<TuraifScene, Promise<TuraifArt>>();
  let moonTexture: Promise<HTMLImageElement> | undefined;
  let picture: HTMLCanvasElement | undefined;
  let soft: HTMLCanvasElement | undefined;
  let shown: TuraifMoment | undefined;
  let wanted = "";
  let retryAt = 0;
  let paneFrame = 0;
  let deep: HTMLCanvasElement | undefined;
  let clear: HTMLCanvasElement | undefined;
  let calm: HTMLCanvasElement | null = null;

  const load = (scene: TuraifScene) => {
    let entry = art.get(scene);
    if (!entry) {
      entry = Promise.all([loadImage(scene + "-sky.webp"), loadImage(scene + "-land.webp")]).then(([sky, land]) => ({
        sky,
        land,
      }));
      art.set(scene, entry);
    }
    return entry;
  };

  const paintPane = (pane: GlassPane) => {
    if (picture && clear && shown) {
      const look = pane.look();
      const body = look.depth && soft ? soft : clear;
      const moment = shown;
      present(pane.canvas, (canvas) => paintGlass(canvas, pane.measure(), body, moment, look));
      pane.canvas.parentElement?.setAttribute("data-painted", "true");
    }
  };

  /** One card a frame: together they would be one long task on a TV. */
  const paintPanes = () => {
    window.cancelAnimationFrame(paneFrame);
    const waiting = [...panes];
    const next = () => {
      const pane = waiting.shift();
      if (pane) {
        if (panes.has(pane)) {
          paintPane(pane);
        }
        paneFrame = window.requestAnimationFrame(next);
      }
    };
    paneFrame = window.requestAnimationFrame(next);
  };

  return {
    attach(canvas: HTMLCanvasElement, behindApps: HTMLCanvasElement | null) {
      picture = canvas;
      calm = behindApps;
      wanted = "";
      return () => {
        if (picture === canvas) {
          picture = undefined;
          shown = undefined;
        }
      };
    },
    addPane(pane: GlassPane) {
      panes.add(pane);
      paintPane(pane);
      return () => {
        panes.delete(pane);
      };
    },
    repaintPane: paintPane,
    /** The owner chose how clear the glass is: every pane on screen follows at once. */
    setClarity(percent: number) {
      if (setGlassClarity(percent)) {
        paintPanes();
      }
    },
    async show(moment: TuraifMoment, hijriDay: number) {
      const key = momentKey(moment, hijriDay);
      if (!picture || key === wanted || Date.now() < retryAt) {
        return;
      }
      wanted = key;
      const target = picture;
      try {
        moonTexture = moment.moon ? (moonTexture ?? loadImage("moon.webp")) : undefined;
        const [from, to, moon] = await Promise.all([
          load(moment.from),
          moment.mix ? load(moment.to) : undefined,
          moonTexture,
        ]);
        if (wanted !== key || picture !== target) {
          return;
        }
        present(target, (canvas) => paintTuraif(canvas, moment, { from, to, moon }, hijriDay));
        const first = !shown;
        if (!first) {
          await nextFrame();
        }
        const behind = moment.moon ? paintBehindGlass(moment, { from, to }) : target;
        soft = softCopy(behind, soft);
        if (!first) {
          await nextFrame();
        }
        deep = deepCopy(soft, deep);
        clear = clearCopy(behind, clear);
        if (calm) {
          const blurred = deep;
          present(calm, (canvas) => paintCalm(canvas, blurred));
        }
        shown = moment;
        target.setAttribute("data-scene", moment.mix > 0.5 ? moment.to : moment.from);
        if (first) {
          // Home shows itself whole: sky, glass and text in one frame (Home.module.css, data-dressed).
          panes.forEach(paintPane);
          target.closest("[data-home]")?.setAttribute("data-dressed", "true");
        } else {
          paintPanes();
        }
        // Only the pictures on screen stay in memory.
        for (const scene of [...art.keys()]) {
          if (scene !== moment.from && !(moment.mix && scene === moment.to)) {
            art.delete(scene);
          }
        }
      } catch (error) {
        console.warn("Wallpaper not drawn", error);
        art.clear();
        moonTexture = undefined;
        wanted = "";
        retryAt = Date.now() + RETRY_MS;
      }
    },
  };
};

export const turaifScene = createTuraifScene();
