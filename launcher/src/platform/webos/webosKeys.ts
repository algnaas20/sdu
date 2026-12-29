/** Back on LG's remote. Everything in SDU knows Back as Escape too. */
const WEBOS_BACK = 461;
const ESCAPE = 27;

/**
 * LG sends its own number for Back. The event is renamed before anybody else hears it, so that no page of SDU needs to
 * know a third number.
 */
export const renameBack = (host: Pick<Window, "addEventListener">) => {
  const rename = (event: KeyboardEvent) => {
    if (event.keyCode === WEBOS_BACK) {
      Object.defineProperty(event, "keyCode", { value: ESCAPE });
      Object.defineProperty(event, "key", { value: "Escape" });
    }
  };
  host.addEventListener("keydown", rename, true);
  host.addEventListener("keyup", rename, true);
};
