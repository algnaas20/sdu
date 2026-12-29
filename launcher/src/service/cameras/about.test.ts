import { describe, expect, it } from "vitest";

import {
  createAbout,
  readDisks,
  readLog,
  readSegments,
  serialOf,
  visitsOf,
  withCentre,
  withMotion,
  withPhone,
} from "./about";

const MOTION =
  "<MotionDetection><enabled>false</enabled><enableHighlight>false</enableHighlight><Grid><rowGranularity>18</rowGranularity>" +
  `<columnGranularity>22</columnGranularity></Grid><sensitivityLevel>0</sensitivityLevel><gridMap>${"0".repeat(108)}</gridMap></MotionDetection>`;
const TRIGGER =
  "<EventTrigger><id>VMD-3</id><EventTriggerNotificationList><EventTriggerNotification><id>record-3</id>" +
  "<notificationMethod>record</notificationMethod></EventTriggerNotification></EventTriggerNotificationList></EventTrigger>";
const item = (from: string, to: string, meta: string) =>
  `<searchMatchItem><trackID>301</trackID><timeSpan><startTime>${from}</startTime><endTime>${to}</endTime></timeSpan>` +
  `<metadataMatches><metadataDescriptor>recordType.meta.hikvision.com/${meta}</metadataDescriptor></metadataMatches></searchMatchItem>`;

describe("his phone and the recorder", () => {
  const facts = (whole: string, short = "") =>
    `<DeviceInfo><model>DS-1</model><serialNumber>${whole}</serialNumber>${short}</DeviceInfo>`;
  it("finds the short number in both of the ways it is written", () => {
    expect(serialOf(facts("DS-7608NXI-I2/8P/S0820200101CCWRA12345678WCVU"))).toBe("A12345678");
    expect(serialOf(facts("DS-7608NXI-I2/8P/S0820200101CCWRFP1234567WCVU"))).toBe("FP1234567");
    expect(serialOf(facts("DS-KH6350-WTE10120200101WRA12345678"))).toBe("A12345678");
    expect(serialOf(facts("whatever", "<subSerialNumber>FP7654321</subSerialNumber>"))).toBe("FP7654321");
    expect(serialOf(facts("0820200101"))).toBeUndefined();
  });
  it("opens the recorder to the app, and leaves a word that is there alone", () => {
    const off = "<EZVIZ><enabled>false</enabled><registerStatus>false</registerStatus>";
    expect(withPhone(off + "</EZVIZ>", "A2B3")).toBe(
      "<EZVIZ><enabled>true</enabled><registerStatus>false</registerStatus><verificationCode>A2B3</verificationCode></EZVIZ>",
    );
    expect(withPhone(off + "<verificationCode/></EZVIZ>", "A2B3")).toContain("<verificationCode>A2B3<");
    expect(withPhone(off + "<verificationCode>Mine22</verificationCode></EZVIZ>", "A2B3")).toContain(">Mine22<");
    // Stars are what it shows, not its word: written back they would become it.
    expect(withPhone(off + "<verificationCode>******</verificationCode></EZVIZ>", "A2B3")).toBe(
      "<EZVIZ><enabled>true</enabled><registerStatus>false</registerStatus></EZVIZ>",
    );
  });
  it("says what the phone needs, and no stars for a word", async () => {
    const answers = (word: string) => (path: string) =>
      Promise.resolve({
        status: 200,
        text: path.endsWith("EZVIZ")
          ? `<EZVIZ><enabled>true</enabled><registerStatus>true</registerStatus><verificationCode>${word}</verificationCode></EZVIZ>`
          : facts("DS-10120200101WRA12345678"),
      });
    const known = { model: "DS-1", on: true, online: true, serial: "A12345678" };
    expect(await createAbout(answers("Word22")).pair()).toEqual({ ...known, code: "Word22" });
    expect(await createAbout(answers("******")).pair()).toEqual(known);
    expect(await createAbout(() => Promise.resolve({ status: 403, text: "" })).pair()).toBeUndefined();
  });
});

describe("a moment out of what it keeps", () => {
  const MINUTE = 60_000;
  const now = Math.floor(Date.now() / 1000) * 1000;
  const two = (value: number) => String(value).padStart(2, "0");
  const at = (moment: number) => {
    const day = new Date(moment);
    return (
      `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}T` +
      `${two(day.getHours())}:${two(day.getMinutes())}:${two(day.getSeconds())}Z`
    );
  };
  const file = (from: number, to: number) =>
    `<searchMatchItem><timeSpan><startTime>${at(from)}</startTime><endTime>${at(to)}</endTime></timeSpan></searchMatchItem>`;
  const kept = (from: number, ...files: string[]) =>
    createAbout(() => Promise.resolve({ status: 200, text: `<r>${files.join("")}</r>` })).kept(3, from);
  const closed = file(now - 60 * MINUTE, now - 30 * MINUTE);
  const writing = file(now - 30 * MINUTE, now - 2000);

  it("plays out of a file that is closed, and later out of the one being written", async () => {
    const early = now - 40 * MINUTE;
    expect(await kept(early, closed, writing)).toBe(early);
    expect(await kept(now - 10 * MINUTE, writing)).toBe("later");
    expect(await kept(now - 3000)).toBe("later");
  });
  it("goes on to the next file where one ends at once, and does not know what never was", async () => {
    const old = file(now - 90 * MINUTE, now - 60 * MINUTE);
    expect(await kept(now - 60 * MINUTE - 2000, old, closed, writing)).toBe(now - 60 * MINUTE);
    expect(await kept(now - 60 * MINUTE)).toBeUndefined();
  });
  it("finds the still the recorder took", async () => {
    const asked: string[] = [];
    const about = createAbout((_path, _method, body = "") => {
      asked.push(body);
      const address = "http://10.0.0.9/picture/Streaming/tracks/303/?starttime=1&amp;name=ch3&amp;size=9";
      return Promise.resolve({ status: 200, text: `<r><playbackURI>${address}</playbackURI></r>` });
    });
    expect(await about.still(3, now)).toBe("/picture/Streaming/tracks/303/?starttime=1&name=ch3&size=9");
    expect(asked[0]).toContain("<trackID>303</trackID>");
    expect(await createAbout(() => Promise.resolve({ status: 200, text: "<r/>" })).still(3, now)).toBeUndefined();
  });
});

describe("what the recorder keeps and watches for", () => {
  it("reads its disks in megabytes", () => {
    const xml =
      "<storage><hddList><hdd><id>1</id><status>ok</status><capacity>1907729</capacity><freeSpace>0</freeSpace></hdd>" +
      "<hdd><id>2</id><status>error</status><capacity>100</capacity><freeSpace>7</freeSpace></hdd></hddList></storage>";
    expect(readDisks(xml)).toEqual([
      { capacity: 1907729, free: 0, good: true },
      { capacity: 100, free: 7, good: false },
    ]);
  });
  it("switches detection on over the whole picture and leaves the rest alone", () => {
    const lit = withMotion(MOTION);
    expect(lit).toContain("<enabled>true</enabled><enableHighlight>false</enableHighlight>");
    expect(lit).toContain(`<gridMap>${"fffffc".repeat(18)}</gridMap>`);
    expect(lit).toContain("<sensitivityLevel>60</sensitivityLevel>");
    const chosen = MOTION.replace(/0{108}/, "0f".repeat(54)).replace(">0<", ">80<");
    expect(withMotion(chosen)).toBe(chosen.replace("<enabled>false", "<enabled>true"));
  });
  it("has it tell of a movement, once, and go on recording", () => {
    const told = withCentre(TRIGGER);
    expect(told).toContain("<notificationMethod>center</notificationMethod>");
    expect(told).toContain("<notificationMethod>record</notificationMethod>");
    expect(withCentre(told)).toBe(told);
    expect(withCentre("<EventTrigger><EventTriggerNotificationList/></EventTrigger>")).toContain("center");
    expect(withCentre("<EventTrigger><id>1</id></EventTrigger>")).toContain("center");
  });
  it("takes its Z for the clock on the wall, and tells a movement from the usual recording", () => {
    const [first, second] = readSegments(
      item("2026-12-28T10:00:00Z", "2026-12-28T10:00:30Z", "motion") +
        item("2026-12-28T11:00:00Z", "2026-12-28T12:00:00Z", "timing"),
    );
    expect(first).toEqual({
      from: new Date(2026, 11, 28, 10).getTime(),
      to: new Date(2026, 11, 28, 10, 0, 30).getTime(),
      moved: true,
    });
    expect(second.moved).toBe(false);
  });
  it("asks page by page, and gives the newest movement first", async () => {
    const pages = [
      `<r><responseStatusStrg>MORE</responseStatusStrg>${item("2026-12-28T08:00:00Z", "2026-12-28T08:01:00Z", "motion")}</r>`,
      `<r><responseStatusStrg>OK</responseStatusStrg>${item("2026-12-28T09:00:00Z", "2026-12-28T09:01:00Z", "VMD")}</r>`,
    ];
    const asked: string[] = [];
    const about = createAbout((path, _, body = "") => {
      if (!path.endsWith("/search")) {
        return Promise.resolve({ status: 200, text: "" });
      }
      asked.push(body);
      return Promise.resolve({ status: 200, text: pages.shift() ?? "" });
    });
    const to = new Date(2026, 11, 28, 12).getTime();
    const clips = await about.clips([3], to - 86_400_000, to);
    expect(clips.map((clip) => new Date(clip.from).getHours())).toEqual([9, 8]);
    expect(asked[1]).toContain("<searchResultPostion>1</searchResultPostion>");
  });
  const HOUR = 3_600_000;
  const to = new Date(2026, 11, 28, 12).getTime();
  const everyTwenty = Array.from({ length: 216 }, (_, index) => to - 72 * HOUR + index * (HOUR / 3));
  // Every minute for four hours of the last evening, and one an hour otherwise.
  const windy = [
    ...Array.from({ length: 54 }, (_, index) => to - 72 * HOUR + index * HOUR),
    ...Array.from({ length: 240 }, (_, index) => to - 18 * HOUR + index * 60_000),
    ...Array.from({ length: 13 }, (_, index) => to - 13 * HOUR + index * HOUR),
  ];
  it.each([
    ["regular movement", everyTwenty, 216],
    ["a windy evening", windy, 200],
  ])("gives the newest, and reaches back, with %s", async (_name, there, least) => {
    const stamp = (at: number) =>
      new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 19) + "Z";
    const read = (written: string) => new Date(written.slice(0, 19)).getTime();
    const about = createAbout((path, _, body = "") => {
      if (!path.endsWith("/search")) {
        return Promise.resolve({ status: 200, text: "" });
      }
      const start = read(/<startTime>([^<]*)/.exec(body)?.[1] ?? "");
      const end = read(/<endTime>([^<]*)/.exec(body)?.[1] ?? "");
      const position = Number(/<searchResultPostion>(\d+)/.exec(body)?.[1]);
      const fits = there.filter((at) => at + 60_000 > start && at < end);
      const page = fits.slice(position, position + 40);
      const more = position + page.length < fits.length;
      return Promise.resolve({
        status: 200,
        text: `<r><responseStatusStrg>${more ? "MORE" : "OK"}</responseStatusStrg>${page.map((at) => item(stamp(at), stamp(at + 60_000), "motion")).join("")}</r>`,
      });
    });
    const clips = await about.clips([3], to - 72 * HOUR, to);
    expect(clips[0].from).toBe(there[there.length - 1]);
    expect(new Set(clips.map((clip) => clip.from)).size).toBe(clips.length);
    expect(clips.length).toBeGreaterThanOrEqual(least);
  });
  it("says no when the user may not change it, and sends nothing when all is set already", async () => {
    const sent: string[] = [];
    const answers = (motion: string, trigger: string, put = 200) =>
      createAbout((path, method = "GET", body = "") => {
        if (method === "PUT") {
          sent.push(body);
          return Promise.resolve({ status: put, text: "" });
        }
        return Promise.resolve({ status: 200, text: path.includes("triggers") ? trigger : motion });
      });
    expect(await answers(MOTION, TRIGGER, 403).watch(3)).toBe(false);
    sent.length = 0;
    expect(await answers(withMotion(MOTION), withCentre(TRIGGER)).watch(3)).toBe(true);
    expect(sent).toEqual([]);
    expect(await answers(MOTION, TRIGGER).watch(3)).toBe(true);
    expect(sent).toHaveLength(2);
  });

  // As a recorder writes it: one line for the beginning, one for the end, the oldest first.
  const logged = (name: string, at: string) =>
    `<searchMatchItem><logDescriptor><metaId>log.hikvision.com/Alarm/${name}</metaId><StartDateTime>${at}</StartDateTime>` +
    "<localID>D3</localID></logDescriptor></searchMatchItem>";
  const NIGHT =
    logged("motionStart/3", "2026-03-04T10:10:17") +
    logged("motionStart/4", "2026-03-04T10:10:17") +
    logged("motionStop/3", "2026-03-04T10:10:23") +
    logged("motionStop/4", "2026-03-04T10:10:29") +
    logged("motionStart/3", "2026-03-04T10:10:50") +
    logged("motionStop/3", "2026-03-04T10:11:05") +
    logged("videoLostStart/3", "2026-03-04T10:25:00") +
    logged("motionStart/3", "2026-03-04T11:20:39");
  const clock = (hour: number, minute: number, second: number) => new Date(2026, 2, 4, hour, minute, second).getTime();

  it("reads who moved out of the recorder's own log, and takes what follows at once for one visit", () => {
    const visits = visitsOf([3, 4], readLog(NIGHT));
    expect(visits).toEqual([
      { channel: 3, kind: "motion", from: clock(11, 20, 39), to: clock(11, 20, 49) },
      { channel: 4, kind: "motion", from: clock(10, 10, 17), to: clock(10, 10, 29) },
      { channel: 3, kind: "motion", from: clock(10, 10, 17), to: clock(10, 11, 5) },
    ]);
    expect(visitsOf([4], readLog(NIGHT))).toHaveLength(1);
  });
  it("prefers that log to the recordings, which run all day and say nothing of a movement", async () => {
    const asked: string[] = [];
    const about = createAbout((path, _, body = "") => {
      asked.push(path);
      const text = path.endsWith("/logSearch") && body.includes("<searchResultPostion>0<") ? NIGHT : "";
      return Promise.resolve({ status: 200, text: `<r><responseStatusStrg>OK</responseStatusStrg>${text}</r>` });
    });
    const clips = await about.clips([3, 4], clock(8, 0, 0), clock(14, 0, 0));
    expect(clips.map((clip) => clip.channel)).toEqual([3, 4, 3]);
    expect(asked.filter((path) => path.endsWith("ContentMgmt/search"))).toEqual([]);
  });
  it("says that a page is missing instead of calling it empty", async () => {
    const about = createAbout((path) =>
      Promise.resolve(path.endsWith("/Storage") ? { status: 403, text: "" } : { status: 200, text: "<r></r>" }),
    );
    expect(await about.about([3])).not.toHaveProperty("disks");
  });
});
