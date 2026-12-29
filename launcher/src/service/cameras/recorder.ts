import * as fs from "fs";
import * as http from "http";
import * as net from "net";
import * as os from "os";

import type { CameraTune, RecorderFilm } from "../../shared/cameras/cameras";

import { type Digest, isStale, readDigest } from "./digest";

/** Everything needed to ask the owner's recorder; `realm` names this one wherever its address goes. */
export interface Recorder {
  readonly host: string;
  readonly password: string;
  readonly port: number;
  readonly realm: string;
  readonly user: string;
  readonly web: number;
}

export type RecorderFault = "locked" | "refused" | "unreachable";

export class RecorderError extends Error {
  public readonly fault: RecorderFault;
  public constructor(fault: RecorderFault, message: string) {
    super(message);
    this.fault = fault;
    // The service is compiled to ES5, where a class of its own would lose its name.
    Object.setPrototypeOf(this, RecorderError.prototype);
  }
}

const ANSWER_MS = 9000;
const LARGEST = 512 * 1024;
const RTSP_PORT = 554;
const LOOK_MS = 400;
const LOOK_TOGETHER = 24;

export const tagOf = (xml: string, name: string) =>
  new RegExp("<" + name + "(?:\\s[^>]*)?>\\s*([^<]*?)\\s*</" + name + ">", "i").exec(xml)?.[1] || "";

/** The recorder writes the time on its own clock, which is the TV's or nearly so, and calls it Z all the same. */
export const momentOf = (text: string) => {
  const [year, month, day, hour, minute, second] = (text.match(/\d+/g) || []).map(Number);
  return year ? new Date(year, month - 1, day, hour, minute, second).getTime() : 0;
};

export const blocks = (xml: string, name: string) => {
  const found: string[] = [];
  const pattern = new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "g");
  for (let block = pattern.exec(xml); block; block = pattern.exec(xml)) {
    found.push(block[1]);
  }
  return found;
};

interface Answer {
  readonly body: Buffer;
  readonly status: number;
}

/** The same page with another value in this place; undefined when it has no such place. */
const withValue = (xml: string, name: string, value: string) => {
  const place = new RegExp("(<" + name + "(?:\\s[^>]*)?>)[^<]*(</" + name + ">)");
  return place.test(xml) ? xml.replace(place, "$1" + value + "$2") : undefined;
};

const SHARES = [
  ["brightness", "color", "brightnessLevel"],
  ["contrast", "color", "contrastLevel"],
  ["saturation", "color", "saturationLevel"],
  ["sharpness", "sharpness", "SharpnessLevel"],
] as const;

/** Asks a Hikvision recorder what it is, which cameras it has and what they see (ISAPI); android/.../CamRecorder.java. */
export const createRecorder = (at: Recorder) => {
  let digest: Digest | undefined;

  const send = (method: string, path: string, body: string, answered: (reply: http.IncomingMessage) => void) => {
    const request = http.request(
      {
        host: at.host,
        port: at.web,
        method,
        path,
        // A line for each question: newer Nodes keep one open, and a recorder that hung up on it meanwhile looked silent.
        agent: false,
        headers: {
          Accept: "*/*",
          ...(digest ? { Authorization: digest.answer(method, path, at.user, at.password) } : {}),
          ...(body ? { "Content-Type": "application/xml", "Content-Length": Buffer.byteLength(body) } : {}),
        },
      },
      answered,
    );
    request.end(body);
    return request;
  };

  /** The stream of an answer once the question for the password is settled. */
  const open = (method: string, path: string, body: string, silentMs: number) =>
    new Promise<{ close(): void; reply: http.IncomingMessage }>((resolve, reject) => {
      const attempt = (times: number) => {
        const known = digest !== undefined;
        const request = send(method, path, body, (reply) => {
          const header = reply.headers["www-authenticate"];
          const wanted = reply.statusCode === 401 ? readDigest(header) : undefined;
          if (wanted && (!known || isStale(header)) && times < 2) {
            digest = wanted;
            reply.resume();
            attempt(times + 1);
            return;
          }
          resolve({ reply, close: () => request.abort() });
        });
        request.setTimeout(silentMs, () => request.abort());
        request.on("error", (error) => reject(new RecorderError("unreachable", error.message)));
      };
      attempt(0);
    });

  const ask = async (path: string, method = "GET", body = ""): Promise<Answer> => {
    const { reply, close } = await open(method, path, body, ANSWER_MS);
    const whole = await new Promise<Buffer>((resolve, reject) => {
      const parts: Buffer[] = [];
      let size = 0;
      reply.on("data", (part: Buffer) => {
        size += part.length;
        parts.push(part);
        if (size > LARGEST) {
          close();
        }
      });
      reply.on("end", () => resolve(Buffer.concat(parts)));
      reply.on("aborted", () => reject(new RecorderError("unreachable", "The answer broke off")));
    });
    if (reply.statusCode === 401) {
      const locked = tagOf(whole.toString("utf8"), "lockStatus").toLowerCase() === "lock";
      throw new RecorderError(locked ? "locked" : "refused", "The recorder refuses the user");
    }
    return { status: reply.statusCode || 0, body: whole };
  };
  const text = async (path: string) => {
    const answer = await ask(path);
    return answer.status === 200 ? answer.body.toString("utf8") : "";
  };
  const put = async (path: string, body: string) => (await ask(path, "PUT", body)).status === 200;
  const turn = async (channel: number, block: string, name: string, value: string) => {
    const path = `/ISAPI/Image/channels/${channel}/${block}`;
    const next = withValue(await text(path), name, value);
    return next !== undefined && put(path, next);
  };
  /** A recorder may know the picture of its cameras only as one piece, and refuse the blocks of it ("notSupport"). */
  const turnWhole = async (channel: number, values: Record<string, string>) => {
    for (const path of ["Image", "ContentMgmt/ImageProxy"].map((way) => `/ISAPI/${way}/channels/${channel}`)) {
      const xml = await text(path);
      const next = Object.keys(values).reduce((whole, name) => withValue(whole, name, values[name]) ?? whole, xml);
      if (next !== xml && (await put(path, next))) {
        return;
      }
    }
  };
  const tunes = async (channel: number) => {
    const xml = await text("/ISAPI/Image/channels/" + channel);
    const tune = SHARES.reduce<Record<string, unknown>>((found, [part, , name]) => {
      const value = tagOf(xml, name);
      return /^\d{1,3}$/.test(value) ? { ...found, [part]: Number(value) } : found;
    }, {});
    const light = tagOf(xml, "IrcutFilterType").toLowerCase();
    if (["auto", "day", "night"].indexOf(light) >= 0) {
      tune.light = light;
    }
    const flip = blocks(xml, "ImageFlip")[0];
    if (flip) {
      tune.turned = tagOf(flip, "enabled").toLowerCase() === "true";
    }
    return tune;
  };
  const filmPath = (channel: number) => `/ISAPI/Streaming/channels/${channel}01`;
  /** How well the recorder keeps what a camera sees; undefined when it does not say. */
  const film = async (channel: number): Promise<RecorderFilm | undefined> => {
    const now = await text(filmPath(channel));
    const can = await text(filmPath(channel) + "/capabilities");
    const rate = Number(tagOf(now, "vbrUpperCap"));
    const mostRate = Number(/<vbrUpperCap[^>]*\smax="(\d+)"/.exec(can)?.[1]);
    const qualities = (/<fixedQuality[^>]*\sopt="([\d,\s]+)"/.exec(can)?.[1] ?? "")
      .split(",")
      .map(Number)
      .filter(Boolean);
    return rate && mostRate && qualities.length
      ? { channel, mostRate, qualities, quality: Number(tagOf(now, "fixedQuality")), rate }
      : undefined;
  };

  return {
    /** For what is asked elsewhere (about.ts). */
    async ask(path: string, method?: string, body?: string) {
      const answer = await ask(path, method, body);
      return { status: answer.status, text: answer.body.toString("utf8") };
    },
    /** Whether this user may look; fails with the reason when not. */
    async check() {
      const xml = (await ask("/ISAPI/Security/userCheck")).body.toString("utf8");
      if (tagOf(xml, "lockStatus").toLowerCase() === "lock") {
        throw new RecorderError("locked", "The recorder has locked the user");
      }
      if (tagOf(xml, "statusValue") === "401") {
        throw new RecorderError("refused", "The recorder refuses the user");
      }
    },
    async facts() {
      const model = tagOf(await text("/ISAPI/System/deviceInfo"), "model");
      const names = blocks(await text("/ISAPI/ContentMgmt/InputProxy/channels"), "InputProxyChannel").reduce<
        Record<string, string>
      >((all, block) => ({ ...all, [tagOf(block, "id")]: tagOf(block, "name") }), {});
      const cameras = blocks(
        await text("/ISAPI/ContentMgmt/InputProxy/channels/status"),
        "InputProxyChannelStatus",
      ).map((block) => ({
        channel: Number(tagOf(block, "id")),
        name: names[tagOf(block, "id")] || "",
        online: tagOf(block, "online").toLowerCase() === "true",
      }));
      if (cameras.length) {
        return { model, cameras };
      }
      // A user who may only look is not told the list; what can be streamed tells the same.
      const streams = blocks(await text("/ISAPI/Streaming/channels"), "StreamingChannel");
      return {
        model,
        cameras: streams.reduce<{ channel: number; name: string; online: boolean }[]>((all, block) => {
          const channel = /^(\d+)01$/.exec(tagOf(block, "id"))?.[1];
          return channel
            ? [...all, { channel: Number(channel), name: tagOf(block, "channelName"), online: true }]
            : all;
        }, []),
      };
    },
    /** What it sees, message by message, until it breaks off or `close` is called. */
    async listen(silentMs: number, hear: (xml: string) => void, opened: (close: () => void) => void) {
      const { reply, close } = await open("GET", "/ISAPI/Event/notification/alertStream", "", silentMs);
      if (reply.statusCode !== 200) {
        close();
        throw new RecorderError(
          reply.statusCode === 401 || reply.statusCode === 403 ? "refused" : "unreachable",
          "Events " + reply.statusCode,
        );
      }
      opened(close);
      const last = "</EventNotificationAlert>";
      await new Promise<void>((resolve) => {
        let said = "";
        reply.on("data", (part: Buffer) => {
          said += part.toString("utf8");
          for (let end = said.indexOf(last); end >= 0; end = said.indexOf(last)) {
            const from = said.indexOf("<EventNotificationAlert");
            if (from >= 0 && from < end) {
              hear(said.slice(from, end + last.length));
            }
            said = said.slice(end + last.length);
          }
          said = said.length > LARGEST ? "" : said;
        });
        reply.on("end", resolve);
        reply.on("aborted", resolve);
      });
    },
    realm: () => digest?.realm || at.realm,
    /** A still of a camera now, as JPEG; undefined when it gives none. */
    async still(channel: number) {
      return this.picture(
        `/ISAPI/Streaming/channels/${channel}02/picture`,
        `/ISAPI/ContentMgmt/StreamingProxy/channels/${channel}01/picture`,
      );
    },
    /** The first of these pages that is an image. */
    async picture(...paths: readonly string[]) {
      for (const path of paths) {
        const { status, body } = await ask(path);
        if (status === 200 && body.length > 1000 && body[0] === 0xff) {
          return body;
        }
      }
      return undefined;
    },
    film,
    /** Only when the owner chooses it himself: the disk is full sooner. */
    async setFilm(channel: number, quality: number, rate: number) {
      const next = withValue(await text(filmPath(channel)), "fixedQuality", String(quality));
      const both = next && withValue(next, "vbrUpperCap", String(rate));
      if (!both || !(await put(filmPath(channel), both))) {
        return false;
      }
      const now = await film(channel);
      return now?.quality === quality && now.rate === rate;
    },
    /** Changes the named things and looks whether they are so now; false when one of them is not. */
    async tune(channel: number, change: CameraTune) {
      const whole: Record<string, string> = {};
      const wanted: Record<string, unknown> = {};
      for (const [part, block, name] of SHARES) {
        const share = change[part];
        if (typeof share === "number") {
          const value = Math.max(0, Math.min(100, Math.round(share)));
          wanted[part] = value;
          if (!(await turn(channel, block, name, String(value)))) {
            whole[name] = String(value);
          }
        }
      }
      if (change.light && ["auto", "day", "night"].indexOf(change.light) >= 0) {
        wanted.light = change.light;
        if (!(await turn(channel, "ircutFilter", "IrcutFilterType", change.light))) {
          whole.IrcutFilterType = change.light;
        }
      }
      if (typeof change.turned === "boolean") {
        wanted.turned = change.turned;
        await turn(channel, "imageFlip", "enabled", String(change.turned));
      }
      if (Object.keys(whole).length) {
        await turnWhole(channel, whole);
      }
      const now = await tunes(channel);
      return Object.keys(wanted).every((name) => now[name] === wanted[name]);
    },
    tunes,
  };
};

/** The addresses this TV has spoken to lately; nothing where the system does not tell. */
const neighbours = () => {
  try {
    return fs
      .readFileSync("/proc/net/arp", "utf8")
      .split("\n")
      .map((line) => line.split(/\s+/)[0])
      .filter((host) => /^\d+(\.\d+){3}$/.test(host));
  } catch {
    return [];
  }
};

const realmAt = (host: string, patience: number) =>
  new Promise<string | undefined>((resolve) => {
    const socket = net.connect(RTSP_PORT, host);
    const done = (realm?: string) => {
      socket.destroy();
      resolve(realm);
    };
    socket.setTimeout(patience, () => done());
    socket.on("error", () => done());
    socket.on("connect", () => {
      socket.setTimeout(3 * LOOK_MS, () => done());
      socket.write(`DESCRIBE rtsp://${host}:${RTSP_PORT}/Streaming/Channels/101 RTSP/1.0\r\nCSeq: 1\r\n\r\n`);
    });
    socket.on("data", (said) =>
      done(readDigest(/^www-authenticate:\s*(digest.*)$/im.exec(said.toString("latin1"))?.[1])?.realm),
    );
  });

const ISAPI_ASKS = /^HTTP\/1\.\d 401[^]*^www-authenticate:\s*digest/im;
/** Whether it speaks a Hikvision recorder's own language: other makers' devices ask for a password too. */
export const isRecorder = (host: string, port = 80) =>
  new Promise<boolean>((resolve) => {
    let said = "";
    const socket = net.connect(port, host);
    const done = (ours: boolean) => {
      socket.destroy();
      resolve(ours);
    };
    socket.setTimeout(5 * LOOK_MS, () => done(false));
    socket.on("error", () => done(false));
    socket.on("connect", () =>
      socket.write(`GET /ISAPI/System/deviceInfo HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`),
    );
    socket.on("end", () => done(ISAPI_ASKS.test(said)));
    socket.on("data", (more) => {
      said += more.toString("latin1");
      if (said.indexOf("\r\n\r\n") >= 0 || said.length > 8192) {
        done(ISAPI_ASKS.test(said));
      }
    });
  });

/** Address by address: the recorders at home and the realm each one asks for a password with. */
export const findRecorders = async () => {
  const homes = Object.values(os.networkInterfaces()).reduce<string[]>((all, own) => {
    (own || []).forEach((one) => {
      if (one.family === "IPv4" && !one.internal && /^(10|172|192)\./.test(one.address)) {
        all.push(one.address.replace(/\d+$/, ""));
      }
    });
    return all;
  }, []);
  const all = homes.reduce<string[]>((hosts, home) => {
    for (let last = 1; last < 255; last++) {
      hosts.push(home + last);
    }
    return hosts;
  }, []);
  // Who is known to be there comes first. A TV looks for hundreds at once more slowly than a PC: whoever is silent is
  // asked once more, and given more time.
  const known = neighbours().filter((host) => all.indexOf(host) >= 0);
  const found: Record<string, string> = {};
  const look = async (hosts: string[], patience: number) => {
    const work = async () => {
      for (let host = hosts.shift(); host; host = hosts.shift()) {
        const realm = await realmAt(host, patience);
        if (realm) {
          found[host] = realm;
        }
      }
    };
    await Promise.all(Array.from({ length: LOOK_TOGETHER }, work));
    return Object.keys(found).length > 0;
  };
  if (!(await look(known, 4 * LOOK_MS)) && !(await look(all.slice(), LOOK_MS))) {
    await look(all, 3 * LOOK_MS);
  }
  return found;
};
