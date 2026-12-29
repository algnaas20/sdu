// @vitest-environment node
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { afterEach, expect, it } from "vitest";

import { createRecorder } from "./recorder";

let server: Server | undefined;
afterEach(() => server?.close());

/** A recorder that knows the picture of a camera only as one piece, as some do. */
const recorderWith = async (known: Record<string, string>, stubborn = false) => {
  const pages = { ...known };
  const written: string[] = [];
  server = createServer((request, reply) => {
    let body = "";
    request.on("data", (part: Buffer) => {
      body += part.toString();
    });
    request.on("end", () => {
      const path = request.url ?? "";
      if (!(path in pages)) {
        reply.writeHead(403);
        reply.end("<ResponseStatus><subStatusCode>notSupport</subStatusCode></ResponseStatus>");
        return;
      }
      if (request.method === "PUT") {
        written.push(path);
        pages[path] = stubborn ? pages[path] : body;
      }
      reply.end(pages[path]);
    });
  });
  await new Promise<void>((resolve) => {
    server?.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  const asks = createRecorder({
    host: "127.0.0.1",
    web: port,
    port: 554,
    user: "tv",
    password: "for-this-test",
    realm: "",
  });
  return { asks, pages, written };
};
const IMAGE = "/ISAPI/Image/channels/3";
const picture = (light: number) =>
  `<ImageChannel><id>3</id><Color><brightnessLevel>${light}</brightnessLevel><contrastLevel>50</contrastLevel>` +
  "<saturationLevel>50</saturationLevel></Color><enableImageLossDetection>false</enableImageLossDetection></ImageChannel>";

it("changes the picture as one piece where the recorder has no blocks of it, and looks whether it is so now", async () => {
  const { asks, pages, written } = await recorderWith({ [IMAGE]: picture(50) });
  expect(await asks.tunes(3)).toEqual({ brightness: 50, contrast: 50, saturation: 50 });
  expect(await asks.tune(3, { brightness: 65 })).toBe(true);
  expect(pages[IMAGE]).toBe(picture(65));
  expect(written).toEqual([IMAGE]);
});

it("does not call it done when the recorder only says so", async () => {
  const { asks } = await recorderWith({ [IMAGE]: picture(50) }, true);
  expect(await asks.tune(3, { brightness: 65 })).toBe(false);
});

it("reads how well a camera is kept, and changes only that", async () => {
  const path = "/ISAPI/Streaming/channels/301";
  const film = (quality: number, rate: number) =>
    `<StreamingChannel><Video><videoCodecType>H.265</videoCodecType><fixedQuality>${quality}</fixedQuality>` +
    `<vbrUpperCap>${rate}</vbrUpperCap><vbrLowerCap>32</vbrLowerCap></Video></StreamingChannel>`;
  const { asks, pages } = await recorderWith({
    [path]: film(60, 6144),
    [path + "/capabilities"]:
      '<a><fixedQuality opt="20,30,45,60,75,90">60</fixedQuality><vbrUpperCap min="32" max="16384">6144</vbrUpperCap></a>',
  });
  expect(await asks.film(3)).toEqual({
    channel: 3,
    mostRate: 16_384,
    qualities: [20, 30, 45, 60, 75, 90],
    quality: 60,
    rate: 6144,
  });
  expect(await asks.setFilm(3, 90, 16_384)).toBe(true);
  expect(pages[path]).toBe(film(90, 16_384));
});
