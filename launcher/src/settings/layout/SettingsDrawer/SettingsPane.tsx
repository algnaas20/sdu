import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";

interface Props {
  active: boolean;
  draw(active: boolean): ComponentChildren;
  shown: boolean;
}

/** A section out of sight is drawn once more to come to rest, and then left alone: opening costs the TV only one. */
export const SettingsPane = ({ active, draw, shown }: Props) => {
  const kept = useRef<{ active: boolean; drawn: ComponentChildren }>();
  const live = active && shown;
  if (!kept.current || shown || kept.current.active) {
    kept.current = { active: live, drawn: draw(live) };
  }
  return <>{kept.current.drawn}</>;
};
