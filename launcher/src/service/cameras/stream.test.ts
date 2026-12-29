// @vitest-environment node
import * as net from "net";
import { afterEach, describe, expect, it } from "vitest";

import { keptPath, openStream } from "./stream";

/** A recorder as his is: told an end inside the file it would play, it says yes and sends nothing. */
const openRecorder = () =>
  new Promise<net.Server>((resolve) => {
    const server = net.createServer((socket) => {
      socket.on("error", () => undefined);
      socket.on("data", (data) => {
        const [first, ...lines] = data.toString().split("\r\n");
        const [method, uri] = first.split(" ");
        const number = lines.find((line) => line.startsWith("CSeq"));
        const body =
          method === "DESCRIBE" ? "m=video 0 RTP/AVP 96\r\na=control:trackID=1\r\na=rtpmap:96 H265/90000\r\n" : "";
        socket.write(`RTSP/1.0 200 OK\r\n${number}\r\nSession: 7\r\nContent-Length: ${body.length}\r\n\r\n${body}`);
        if (method === "PLAY" && !uri.includes("endtime")) {
          [32, 33, 34, 19].forEach((kind, index) => {
            const packet = Buffer.alloc(4 + 12 + 6);
            packet.write("$", 0);
            packet.writeUInt16BE(18, 2);
            packet[4] = 0x80;
            packet[5] = index === 3 ? 0xe0 : 0x60;
            packet.writeUInt16BE(index, 6);
            packet[16] = kind << 1;
            socket.write(packet);
          });
        }
      });
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });

describe("what the recorder kept", () => {
  let server: net.Server | undefined;
  afterEach(() => server?.close());

  it("is asked for by its beginning alone", () => {
    expect(keptPath(3, new Date(2026, 11, 29, 5, 52, 11).getTime())).toBe(
      "/Streaming/tracks/301?starttime=20261229t055211z",
    );
  });

  it("comes from the middle of a file", async () => {
    server = await openRecorder();
    const { port } = server.address() as net.AddressInfo;
    const at = { host: "127.0.0.1", port, web: 80, user: "u", password: "", realm: "" };
    const picture = await new Promise<{ key: boolean }>((resolve, reject) => {
      const close = openStream(at, keptPath(3, Date.now() - 600_000), {
        opened: () => undefined,
        ended: reject,
        picture(one) {
          resolve(one);
          close();
        },
      });
    });
    expect(picture.key).toBe(true);
  });
});
