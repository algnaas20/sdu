import { useLayoutEffect, useRef, useState } from "preact/hooks";

import type { AppPresentation } from "../../../contracts/launcher";
import type { useImageSequence } from "../../hooks/useImageSequence";
import type { AppFallbackVariant } from "../AppFallback/AppFallback";
import { AppFallback } from "../AppFallback/AppFallback";

import styles from "./AppArtworkContent.module.css";

/** Wider than this the picture is a TV banner and fills the tile; squarer, it is an icon that sits in the glass. */
const BANNER_RATIO = 1.4;
const AURA = { width: 5, height: 3 };

/** The app's own colours, a handful of pixels of its icon stretched soft over the tile: glass tinted by whatever is in it. */
const paintAura = (canvas: HTMLCanvasElement, icon: HTMLImageElement) => {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  context.clearRect(0, 0, AURA.width, AURA.height);
  context.filter = "saturate(1.7)";
  context.drawImage(icon, 0, -(AURA.width - AURA.height) / 2, AURA.width, AURA.width);
  context.filter = "none";
};

export const AppArtworkContent = ({
  presentation,
  artwork,
  variant = "home",
}: {
  presentation: AppPresentation;
  artwork: ReturnType<typeof useImageSequence>;
  variant?: AppFallbackVariant;
}) => {
  const compact = artwork.loaded && !!presentation.appIcon && artwork.src === presentation.appIcon;
  const aura = useRef<HTMLCanvasElement>(null);
  const image = artwork.ref;
  const [banner, setBanner] = useState(false);
  useLayoutEffect(() => {
    const canvas = aura.current;
    const source = image.current;
    if (artwork.loaded && source) {
      setBanner(source.naturalWidth > source.naturalHeight * BANNER_RATIO);
    }
    if (artwork.loaded && canvas && source) {
      paintAura(canvas, source);
    }
  }, [artwork.loaded, artwork.src, image]);
  return (
    <div
      class={styles.content + " " + styles[variant] + (compact ? " " + styles.compact : "")}
      data-app-artwork-shape={artwork.loaded && banner ? "banner" : "icon"}
      data-app-artwork-loaded={artwork.loaded ? "true" : "false"}
      data-app-artwork-kind={compact ? "icon" : "artwork"}
    >
      {variant === "home" && <canvas ref={aura} class={styles.aura} width={AURA.width} height={AURA.height} />}
      {artwork.src ? (
        <img
          key={artwork.src}
          ref={artwork.ref}
          class={styles.image + (compact ? " " + styles.icon : "")}
          data-app-artwork
          alt=""
          src={artwork.src}
          hidden={!artwork.loaded}
          style={{ display: artwork.loaded ? undefined : "none" }}
          onLoad={artwork.onLoad}
          onError={artwork.onError}
        />
      ) : null}
      <AppFallback title={presentation.title} hidden={artwork.loaded && !compact} variant={variant} compact={compact} />
    </div>
  );
};
