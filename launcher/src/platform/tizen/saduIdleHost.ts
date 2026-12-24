import { requestSaduSystem, requestSaduSystemResult } from "./saduSystem";

/**
 * The idle screen over other apps on Samsung is Home itself: it is always in memory, it already holds the data, and
 * every update reaches it. The watcher (sdu/watcher/SaduIdleHost.cs) asks for it by writing a request and bringing Home
 * to the front; Home answers with the same token. Without an answer the watcher goes back to the separate idle app.
 *   request  watcher -> Home   a token: the moment it asked, epoch ms
 *   shown    Home -> watcher   the same token, for as long as the idle screen is up
 *   wake     Home -> watcher   a key was pressed: bring back the app that was on screen
 */
const REQUEST = "/tmp/sadu-idle-request";
const SHOWN = "/tmp/sadu-idle-shown";
const WAKE = "/tmp/sadu-idle-wake";
const FRESH_MS = 15 * 1000;

export const parseIdleRequest = (text: string | undefined, now: number): string | undefined => {
  const token = text?.trim() ?? "";
  if (!/^\d{13}$/.test(token)) {
    return undefined;
  }
  const age = now - Number(token);
  return age > -2000 && age < FRESH_MS ? token : undefined;
};

/** Takes the watcher's request, if there is a fresh one: it is answered once. */
export const takeIdleRequest = async (): Promise<string | undefined> => {
  try {
    const reply = await requestSaduSystemResult("/exec", { cmd: `cat ${REQUEST} 2>/dev/null; rm -f ${REQUEST}` });
    return parseIdleRequest(reply?.output, Date.now());
  } catch {
    return undefined;
  }
};

const send = (cmd: string) =>
  requestSaduSystem("/exec", { cmd }).catch((error: unknown) => console.warn("Sadu idle over apps", error));

export const confirmIdleShown = (token: string) => send(`rm -f ${WAKE}; printf %s ${token} > ${SHOWN}`);
/**
 * A key: the watcher returns the app that was on screen. False when the watcher has ended the idle screen already (the
 * Home key never reaches the page, the watcher sees it): then nothing comes back and Home itself is wanted.
 */
export const wakeFromIdle = async (): Promise<boolean> => {
  try {
    const cmd = `if [ -f ${SHOWN} ]; then printf wake > ${WAKE}; rm -f ${SHOWN}; echo app; else echo home; fi`;
    return (await requestSaduSystemResult("/exec", { cmd }))?.output?.trim() !== "home";
  } catch (error) {
    console.warn("Sadu idle over apps", error);
    return true;
  }
};
/** The owner went somewhere himself (Home, another app): nothing is brought back. */
export const leaveIdle = () => send(`rm -f ${SHOWN} ${WAKE}`);
