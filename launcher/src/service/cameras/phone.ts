import * as crypto from "crypto";
import * as fs from "fs";
import * as http from "http";
import type { Socket } from "net";
import * as os from "os";
import * as path from "path";

const PORT = 8790;
const PORTS = 5;
const OPEN_MS = 10 * 60_000;
const MOST_TRIES = 8;
const LONGEST = 2048;
const LAST_WORD_MS = 2000;
/** The page itself, the same on every TV; beside the service in the package. */
const PAGE = path.join(__dirname, "../assets/cameras/phone.html");

export interface Typed {
  readonly address: string;
  readonly password: string;
  readonly user: string;
}

/** What was typed, whatever else came with it. */
export const typedOf = (value: unknown): Typed => {
  const row = (value !== null && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const text = (name: string) => (typeof row[name] === "string" ? (row[name]) : "");
  return { address: text("address"), user: text("user"), password: text("password") };
};

const homeAddress = () =>
  Object.values(os.networkInterfaces()).reduce<string>(
    (found, own) =>
      found || (own || []).find((one) => one.family === "IPv4" && !one.internal)?.address || "",
    "",
  );

/**
 * Lets the owner type the recorder's user on his phone: a page served by the TV itself for a few minutes, only to who has
 * read the code on the screen. The code carries a key that is never sent; what the phone sends is locked with it
 * (assets/cameras/phone.html does the same sums; android/.../CamPhone.java).
 */
export const openPhone = (link: (typed: Typed) => Promise<string>, changed: () => void) => {
  const key = crypto.randomBytes(16);
  const until = Date.now() + OPEN_MS;
  let time = 1;
  let port = 0;
  let closed = false;
  const sum = (word: string, rest: Buffer) => crypto.createHash("sha256").update(key).update(word).update(rest).digest();

  const unlock = (body: string): Typed | undefined => {
    if (closed) {
      return undefined;
    }
    const now = time++;
    const [hex, mac] = body.trim().split(".");
    if (!/^([0-9a-f]{2})+$/.test(hex) || !/^[0-9a-f]{64}$/.test(mac || "")) {
      return undefined;
    }
    const locked = Buffer.from(hex, "hex");
    if (!crypto.timingSafeEqual(sum("m" + now + ".", locked), Buffer.from(mac, "hex"))) {
      return undefined;
    }
    for (let block = 0; block * 32 < locked.length; block++) {
      const stream = sum("s" + now + "." + block, Buffer.alloc(0));
      for (let index = 0; index < 32 && block * 32 + index < locked.length; index++) {
        locked[block * 32 + index] ^= stream[index];
      }
    }
    try {
      return typedOf(JSON.parse(locked.toString("utf8").trim()));
    } catch {
      return undefined;
    }
  };

  const server = http.createServer((request, reply) => {
    const say = (kind: string, body: Buffer | string, status = 200) => {
      reply.writeHead(status, {
        "Content-Type": kind,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        Connection: "close",
      });
      reply.end(body);
    };
    if (request.method === "GET" && request.url === "/time") {
      say("application/json", JSON.stringify({ time }));
    } else if (request.method === "GET" && request.url === "/") {
      fs.readFile(PAGE, (error, page) => (error ? say("text/plain", "", 404) : say("text/html; charset=utf-8", page)));
    } else if (request.method === "POST" && request.url === "/link") {
      let body = "";
      request.on("data", (part: Buffer) => {
        body += part.toString("latin1");
        if (body.length > LONGEST) {
          request.destroy();
        }
      });
      request.on("end", () => {
        const typed = unlock(body);
        void (typed ? link(typed) : Promise.resolve("closed")).then((status) => {
          say("application/json", JSON.stringify({ status }));
          if (status === "ready" || time > MOST_TRIES) {
            close();
          }
        });
      });
    } else {
      say("text/plain", "", 404);
    }
  });
  const lines = new Set<Socket>();
  server.on("connection", (line) => {
    lines.add(line);
    line.on("close", () => lines.delete(line));
  });
  const timer = setTimeout(() => close(), OPEN_MS);
  const close = () => {
    if (closed) {
      return;
    }
    closed = true;
    clearTimeout(timer);
    key.fill(0);
    server.close();
    // Whoever still holds a line gets the time for his answer and no more.
    setTimeout(() => lines.forEach((line) => line.destroy()), LAST_WORD_MS).unref();
    changed();
  };
  const listen = (wanted: number) => {
    server.once("error", () => {
      if (wanted + 1 < PORT + PORTS) {
        listen(wanted + 1);
      } else {
        close();
      }
    });
    server.listen(wanted, () => {
      port = wanted;
      changed();
    });
  };
  listen(PORT);
  return {
    close,
    /** What the code on the screen says; empty until the door is open, and without a network. */
    url() {
      const address = homeAddress();
      return closed || !port || !address || Date.now() > until ? "" : `http://${address}:${port}/#${key.toString("hex")}`;
    },
  };
};
