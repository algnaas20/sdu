import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";

import { FocusOutline } from "../../../shared/components/FocusOutline/FocusOutline";
import { useStoreSelector } from "../../../shared/hooks/useStore";
import type { HomeEnvironment } from "../../types";

import styles from "./HomeFocusIndicator.module.css";

interface Plate {
  borderRadius: string;
  height: string;
  transform: string;
  width: string;
}
const HEADER_KEYS = ["gear", "sdu-update", "samsung-home-shortcut"];

export const HomeFocusIndicator = ({
  env,
  container,
  header = false,
  blocked = false,
  layout,
}: {
  blocked?: boolean;
  container: RefObject<HTMLElement>;
  env: HomeEnvironment;
  header?: boolean;
  layout: readonly string[];
}) => {
  const key = useStoreSelector(env.state, (state) =>
    state.active && !state.menu && HEADER_KEYS.includes(state.selected) === header ? state.selected : "",
  );
  const horizontalOffset = useStoreSelector(env.state, (state) =>
    state.selected.startsWith("continue:") ? state.continueOffset : state.appOffset,
  );
  const [plate, setPlate] = useState<{ motion: boolean; style: Plate; visible: boolean }>({
    motion: false,
    style: { borderRadius: "24px", height: "0px", transform: "translate3d(0,0,0)", width: "0px" },
    visible: false,
  });
  useLayoutEffect(() => {
    const node = env.nodes.get(key);
    const host = container.current;
    if (!node || !host || blocked || !host.contains(node)) {
      setPlate((previous) => (previous.visible ? { ...previous, visible: false } : previous));
      return;
    }
    const measure = () => {
      // Follow the artwork only, leaving the library name outside the focus frame.
      const target = node.querySelector<HTMLElement>("[data-pinned-logo], [data-app-artwork-kind]") ?? node;
      const rect = target.getBoundingClientRect();
      const parent = host.getBoundingClientRect();
      const track = node.closest<HTMLElement>('[data-scroller-track][data-enabled="true"]');
      let horizontalCorrection = 0;
      if (track) {
        // Measure the destination, rather than the track's current animated position.
        const transform = getComputedStyle(track).transform;
        const values = transform.slice(transform.indexOf("(") + 1, -1).split(",");
        const current = Number(values[transform.startsWith("matrix3d") ? 12 : 4]) || 0;
        const destination = document.documentElement.dir === "rtl" ? horizontalOffset : -horizontalOffset;
        horizontalCorrection = destination - current;
      }
      const gap = 5;
      const style = {
        borderRadius: (parseFloat(getComputedStyle(target).borderRadius) || 0) + gap + "px",
        height: rect.height + gap * 2 + "px",
        transform:
          "translate3d(" +
          (rect.left - parent.left + horizontalCorrection - gap) +
          "px," +
          (rect.top - parent.top - gap) +
          "px,0)",
        width: rect.width + gap * 2 + "px",
      };
      setPlate((previous) => {
        if (
          previous.visible &&
          previous.style.transform === style.transform &&
          previous.style.width === style.width &&
          previous.style.height === style.height &&
          previous.style.borderRadius === style.borderRadius
        ) {
          return previous;
        }
        return { motion: previous.visible, style, visible: true };
      });
    };
    measure();
    window.addEventListener("resize", measure);
    document.fonts?.addEventListener("loadingdone", measure);
    return () => {
      window.removeEventListener("resize", measure);
      document.fonts?.removeEventListener("loadingdone", measure);
    };
  }, [env, key, container, blocked, layout, horizontalOffset]);
  return (
    <div
      aria-hidden="true"
      class={styles.indicator}
      data-home-focus={header ? "header" : "content"}
      data-visible={plate.visible ? "true" : undefined}
      data-motion={plate.motion ? "true" : undefined}
      style={{ ...plate.style }}
    >
      <FocusOutline
        width={parseFloat(plate.style.width)}
        height={parseFloat(plate.style.height)}
        radius={parseFloat(plate.style.borderRadius)}
        motion={plate.motion}
      />
    </div>
  );
};
