import type { JSX } from "preact";

import { ExpandingPanel } from "../../../shared/components/ExpandingPanel/ExpandingPanel";
import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";

import styles from "./SettingsPanel.module.css";

interface Props extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  class?: string;
  expandFrom?: HTMLElement | null;
  expansionKey?: string;
  expansionSession?: number;
}

export const SettingsPanel = ({
  class: className = "",
  expandFrom,
  expansionKey,
  expansionSession,
  ...props
}: Props) =>
  expandFrom ? (
    <ExpandingPanel
      motion="panel"
      material={
        <>
          <GlassSurface depth={0.16} />
          <i class={styles.selvage} />
        </>
      }
      {...props}
      class={styles.panel + " " + className}
      origin={expandFrom}
      transitionKey={expansionKey}
      session={expansionSession}
    />
  ) : (
    <div {...props} class={styles.panel + " " + className} />
  );
