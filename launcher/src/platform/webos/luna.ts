// The way a page on an LG TV talks to the TV: LG's own message bus, "luna". `PalmServiceBridge` is put on the page by
// the TV itself (LG's webOSTV.js is a thin cover over the same object).
export interface LunaBridge {
  call(address: string, parameters: string): void;
  cancel?(): void;
  onservicecallback: ((reply: string) => void) | null;
}

export type LunaBridgeClass = new () => LunaBridge;
export type LunaReply = Readonly<Record<string, unknown>>;

export interface Luna {
  /** One question, one answer; rejects with the TV's own words when it says no, or nothing for a while. */
  ask(address: string, parameters?: Readonly<Record<string, unknown>>): Promise<LunaReply>;
  /** Goes on answering until the returned function is called. */
  listen(address: string, parameters: Readonly<Record<string, unknown>>, heard: (reply: LunaReply) => void): () => void;
}

const ANSWER_MS = 5000;

const read = (text: string): LunaReply => {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === "object" ? (value as LunaReply) : {};
  } catch {
    return {};
  }
};

export const createLuna = (Bridge: LunaBridgeClass, timers: Pick<Window, "clearTimeout" | "setTimeout">): Luna => {
  // A bridge nobody holds is thrown away by the engine together with its answer.
  const open = new Set<LunaBridge>();
  const close = (bridge: LunaBridge) => {
    // What it still says finds nobody (see `open.has` where it is heard).
    open.delete(bridge);
    try {
      bridge.cancel?.();
    } catch {
      // Already over.
    }
  };
  return {
    ask: (address, parameters = {}) =>
      new Promise((resolve, reject) => {
        const bridge = new Bridge();
        open.add(bridge);
        const timer = timers.setTimeout(() => {
          close(bridge);
          reject(new Error(address + ": no answer"));
        }, ANSWER_MS);
        bridge.onservicecallback = (text) => {
          if (!open.has(bridge)) {
            return;
          }
          timers.clearTimeout(timer);
          close(bridge);
          const reply = read(text);
          if (reply.returnValue === false || reply.errorCode !== undefined) {
            reject(new Error(address + ": " + (typeof reply.errorText === "string" ? reply.errorText : "refused")));
          } else {
            resolve(reply);
          }
        };
        bridge.call(address, JSON.stringify(parameters));
      }),
    listen(address, parameters, heard) {
      const bridge = new Bridge();
      open.add(bridge);
      bridge.onservicecallback = (text) => {
        if (open.has(bridge)) {
          heard(read(text));
        }
      };
      bridge.call(address, JSON.stringify({ ...parameters, subscribe: true }));
      return () => close(bridge);
    },
  };
};
