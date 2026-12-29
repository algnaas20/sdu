import * as crypto from "crypto";
import * as http from "http";
import type { Socket } from "net";
import * as os from "os";

import { readCode, showCode } from "../../shared/copySettings/copySettings";

/** The same on every TV, for the code has no room for it (Share.java). */
const PORT = 8796;
const OPEN_MS = 10 * 60_000;
const MOST_TRIES = 8;
const LONGEST = 64 * 1024;
const ANSWER_MS = 6000;
/** All in all, for a caller that sends a letter at a time. */
const CALL_MS = 10_000;

const homeAddress = () =>
  Object.values(os.networkInterfaces()).reduce<string>(
    (found, own) => found || (own || []).find((one) => one.family === "IPv4" && !one.internal)?.address || "",
    "",
  );

/** Gives his other TVs the settings of this one for some minutes, to who has read the code on its screen. */
export const openShare = (settings: string, port = PORT) =>
  new Promise<{ readonly close: () => void; readonly code: string } | undefined>((resolve) => {
    const address = homeAddress();
    if (!address) {
      resolve(undefined);
      return;
    }
    const secret = String(crypto.randomBytes(4).readUInt32BE(0) % 10_000).padStart(4, "0");
    let wrong = 0;
    const server = http.createServer((request, reply) => {
      const right = request.method === "GET" && request.url === "/settings?code=" + secret && wrong < MOST_TRIES;
      wrong += right ? 0 : 1;
      reply.writeHead(right ? 200 : 403, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        Connection: "close",
      });
      reply.end(right ? settings : "{}");
      if (wrong >= MOST_TRIES) {
        // He still gets his answer.
        setTimeout(() => close(), 100);
      }
    });
    const callers = new Set<Socket>();
    server.on("connection", (caller) => {
      callers.add(caller);
      const late = setTimeout(() => caller.destroy(), CALL_MS);
      caller.on("close", () => {
        clearTimeout(late);
        callers.delete(caller);
      });
    });
    const timer = setTimeout(() => close(), OPEN_MS);
    const close = () => {
      clearTimeout(timer);
      server.close();
      callers.forEach((caller) => caller.destroy());
    };
    server.on("error", () => {
      close();
      resolve(undefined);
    });
    server.listen(port, () => resolve({ close, code: showCode(Number(address.split(".")[3]), secret) }));
  });

/** What the TV with this code gives; empty when there is none. */
export const takeShare = (typed: string, port = PORT, from = homeAddress()) =>
  new Promise<string>((resolve) => {
    const code = readCode(typed);
    if (!code || !from) {
      resolve("");
      return;
    }
    const host = from.split(".").slice(0, 3).concat(String(code.host)).join(".");
    const request = http.get({ host, port, path: "/settings?code=" + code.secret, agent: false }, (answer) => {
      let text = "";
      answer.setEncoding("utf8");
      answer.on("data", (part: string) => {
        text += part;
        if (text.length > LONGEST) {
          request.destroy();
        }
      });
      answer.on("end", () => resolve(answer.statusCode === 200 ? text : ""));
      answer.on("error", () => resolve(""));
    });
    request.setTimeout(ANSWER_MS, () => request.destroy());
    const late = setTimeout(() => request.destroy(), CALL_MS);
    request.on("error", () => resolve(""));
    request.on("close", () => {
      clearTimeout(late);
      resolve("");
    });
  });
