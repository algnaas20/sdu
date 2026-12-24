import type { ComponentChildren, JSX } from "preact";

/** One thing on the match sheet the remote can stand on and press (stops.ts moves between them). */
export const Stop = ({
  children,
  onPress,
  ...rest
}: { children: ComponentChildren; onPress(): void } & Omit<JSX.HTMLAttributes<HTMLDivElement>, "children">) => (
  <div {...rest} data-stop tabIndex={-1} role="button" onClick={onPress}>
    {children}
  </div>
);
