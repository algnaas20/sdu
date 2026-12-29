import * as net from "net";

import { type Digest, isStale, readDigest } from "./digest";
import { createFrames, type Picture, setupOf } from "./frames";
import { type Recorder, RecorderError } from "./recorder";

const SILENT_MS = 8000;
const KEEP_MS = 20_000;
const LONGEST_HEAD = 16 * 1024;

export interface StreamTaker {
  ended(error: Error): void;
  opened(hevc: boolean): void;
  picture(picture: Picture): void;
}

interface Reply {
  readonly body: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly status: number;
}

const two = (value: number) => ("0" + value).slice(-2);
const recorderTime = (time: number) => {
  const at = new Date(time);
  return (
    at.getFullYear() +
    two(at.getMonth() + 1) +
    two(at.getDate()) +
    "t" +
    two(at.getHours()) +
    two(at.getMinutes()) +
    two(at.getSeconds()) +
    "z"
  );
};

export const livePath = (channel: number, sharp: boolean) => "/Streaming/Channels/" + channel + (sharp ? "01" : "02");
/**
 * What the recorder kept from this moment on, in its own time, which is the TV's. Without an end: a Hikvision that is told
 * one inside the file it would play says yes and sends nothing. Whoever asks stops it.
 */
export const keptPath = (channel: number, from: number) =>
  `/Streaming/tracks/${channel}01?starttime=${recorderTime(from)}`;

/**
 * One stream of the recorder: RTSP with the pictures on the same connection (RFC 2326, interleaved); the same talk as
 * android/.../CamStream.java. Gives back the way to end it.
 */
export const openStream = (at: Recorder, path: string, taker: StreamTaker) => {
  const url = `rtsp://${at.host}:${at.port}${path}`;
  const socket = net.connect(at.port, at.host);
  let rest: Buffer = Buffer.alloc(0);
  let digest: Digest | undefined;
  let session = "";
  let sequence = 0;
  let keep: ReturnType<typeof setInterval> | undefined;
  let frames: ((packet: Buffer) => void) | undefined;
  let waiting: ((reply: Reply) => void) | undefined;
  let over = false;

  const end = (error: Error) => {
    if (over) {
      return;
    }
    over = true;
    if (keep) {
      clearInterval(keep);
    }
    socket.destroy();
    taker.ended(error);
  };
  const send = (method: string, uri: string, headers = "") => {
    socket.write(
      `${method} ${uri} RTSP/1.0\r\nCSeq: ${++sequence}\r\nUser-Agent: SDU\r\n` +
        (digest ? `Authorization: ${digest.answer(method, uri, at.user, at.password)}\r\n` : "") +
        (session ? `Session: ${session}\r\n` : "") +
        headers +
        "\r\n",
    );
  };
  const ask = async (method: string, uri: string, headers = ""): Promise<Reply> => {
    for (let times = 0; ; times++) {
      const known = digest !== undefined;
      const reply = await new Promise<Reply>((resolve) => {
        waiting = resolve;
        send(method, uri, headers);
      });
      if (reply.status === 200) {
        return reply;
      }
      const header = reply.headers["www-authenticate"];
      const wanted = reply.status === 401 ? readDigest(header) : undefined;
      if (wanted && (!known || isStale(header)) && times < 2) {
        digest = wanted;
      } else {
        throw new RecorderError(
          reply.status === 401 || reply.status === 403 ? "refused" : "unreachable",
          method + " " + reply.status,
        );
      }
    }
  };
  /** One answer out of what has come; false while it is not whole yet. */
  const answered = () => {
    const stop = rest.indexOf("\r\n\r\n");
    if (stop < 0) {
      if (rest.length > LONGEST_HEAD) {
        end(new Error("Not an answer"));
      }
      return false;
    }
    const [first, ...lines] = rest.slice(0, stop).toString("utf8").split("\r\n");
    const headers: Record<string, string> = {};
    lines.forEach((line) => {
      const colon = line.indexOf(":");
      const name = line.slice(0, colon).toLowerCase();
      const value = line.slice(colon + 1).trim();
      // Some offer the open way first and the safe one second.
      if (colon > 0 && (name !== "www-authenticate" || /^digest/i.test(value))) {
        headers[name] = value;
      }
    });
    const length = Number(headers["content-length"]) || 0;
    if (rest.length < stop + 4 + length) {
      return false;
    }
    const body = rest.slice(stop + 4, stop + 4 + length).toString("utf8");
    rest = rest.slice(stop + 4 + length);
    const answer = waiting;
    waiting = undefined;
    answer?.({ status: Number(first.split(" ")[1]) || 0, headers, body });
    return true;
  };
  const talk = async () => {
    const description = await ask("DESCRIBE", url, "Accept: application/sdp\r\n");
    const video = description.body.split(/^(?=m=)/m).find((part) => part.indexOf("m=video") === 0);
    if (!video) {
      throw new Error("No pictures in this stream");
    }
    const hevc = /^a=rtpmap:.*(H265|HEVC)/im.test(video);
    const fmtp = /^a=fmtp:\S+ (.*)$/m.exec(video)?.[1] || "";
    const control = (/^a=control:(.*)$/m.exec(video)?.[1] || "trackID=1").trim();
    const base = (description.headers["content-base"] || url).replace(/\/?$/, "/");
    const setup = await ask(
      "SETUP",
      /^rtsp:/.test(control) ? control : base + control,
      "Transport: RTP/AVP/TCP;unicast;interleaved=0-1\r\n",
    );
    session = (setup.headers.session || "").split(";")[0].trim();
    frames = createFrames(hevc, setupOf(hevc, fmtp), (picture) => taker.picture(picture));
    taker.opened(hevc);
    await ask("PLAY", url, "Range: npt=0.000-\r\n");
    keep = setInterval(() => send("GET_PARAMETER", url), KEEP_MS);
  };

  socket.setNoDelay(true);
  socket.setTimeout(SILENT_MS, () => end(new RecorderError("unreachable", "The recorder fell silent")));
  socket.on("error", (error) => end(new RecorderError("unreachable", error.message)));
  socket.on("close", () => end(new RecorderError("unreachable", "The recorder ended the stream")));
  socket.on("connect", () => {
    talk().catch((error: Error) => end(error));
  });
  socket.on("data", (data: Buffer) => {
    rest = rest.length ? Buffer.concat([rest, data]) : data;
    while (!over && rest.length >= 4) {
      if (rest[0] === 36) {
        const length = rest.readUInt16BE(2);
        if (rest.length < 4 + length) {
          return;
        }
        if (rest[1] === 0) {
          frames?.(rest.slice(4, 4 + length));
        }
        rest = rest.slice(4 + length);
      } else if (!answered()) {
        return;
      }
    }
  });
  return () => end(new Error("closed"));
};
