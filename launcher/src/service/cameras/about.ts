import type { CameraEvent, RecorderAbout } from "../../shared/cameras/cameras";

import { blocks, tagOf } from "./recorder";

// What the recorder keeps and what it watches for (ISAPI); android/.../CamAbout.java is the same.

interface Answer {
  readonly status: number;
  readonly text: string;
}
type Ask = (path: string, method?: string, body?: string) => Promise<Answer>;

const DAY_MS = 86_400_000;
const PAGE = 40;
const MOST_PAGES = 4;
/** Clips of one camera: more than he will ever go through. */
const MOST = 200;
const MOST_ASKS = 16;
const SHORTEST_MS = 1_800_000;
/** A recording that only ran because it was time to, and not because something moved. */
const USUAL = /^(timing|cmr|manual|schedule|)$/;

/** Sizes in megabytes. */
export const readDisks = (xml: string): RecorderAbout["disks"] =>
  blocks(xml, "hdd").map((disk) => ({
    capacity: Math.round(Number(tagOf(disk, "capacity")) || 0),
    free: Math.round(Number(tagOf(disk, "freeSpace")) || 0),
    good: /^(ok|idle|sleeping|)$/.test(tagOf(disk, "status").toLowerCase()),
  }));

/** The recorder writes the time on its own clock, which is the TV's, and calls it Z all the same. */
const momentOf = (text: string) => {
  const [year, month, day, hour, minute, second] = (text.match(/\d+/g) || []).map(Number);
  return year ? new Date(year, month - 1, day, hour, minute, second).getTime() : 0;
};
const two = (value: number) => (value < 10 ? "0" : "") + value;
const written = (moment: number) => {
  const at = new Date(moment);
  return (
    [at.getFullYear(), two(at.getMonth() + 1), two(at.getDate())].join("-") +
    "T" +
    [two(at.getHours()), two(at.getMinutes()), two(at.getSeconds())].join(":") +
    "Z"
  );
};

export interface Segment {
  readonly from: number;
  /** It was kept because something moved. */
  readonly moved: boolean;
  readonly to: number;
}

export const readSegments = (xml: string): Segment[] =>
  blocks(xml, "searchMatchItem")
    .map((item) => ({
      from: momentOf(tagOf(item, "startTime")),
      to: momentOf(tagOf(item, "endTime")),
      moved: !USUAL.test((tagOf(item, "metadataDescriptor").toLowerCase().split("/").pop() || "").trim()),
    }))
    .filter((segment) => segment.from > 0);

const searchFor = (channel: number, from: number, to: number, position: number, most: number) =>
  '<?xml version="1.0" encoding="utf-8"?><CMSearchDescription><searchID>' +
  `C5D2A7E0-${channel.toString().padStart(4, "0")}-0000-0000-${(from % 1e12).toString().padStart(12, "0")}</searchID>` +
  `<trackIDList><trackID>${channel}01</trackID></trackIDList><timeSpanList><timeSpan>` +
  `<startTime>${written(from)}</startTime><endTime>${written(to)}</endTime></timeSpan></timeSpanList>` +
  `<maxResults>${most}</maxResults><searchResultPostion>${position}</searchResultPostion>` +
  "<metadataList><metadataDescriptor>//recordType.meta.std-cgi.com</metadataDescriptor></metadataList>" +
  "</CMSearchDescription>";

/** Detection switched on, over the whole picture where no part of it was chosen yet; everything else as it was. */
export const withMotion = (xml: string) => {
  const rows = Number(tagOf(xml, "rowGranularity")) || 18;
  const columns = Number(tagOf(xml, "columnGranularity")) || 22;
  return xml
    .replace(/(<enabled>\s*)false(\s*<\/enabled>)/, "$1true$2")
    .replace(/(<sensitivityLevel>\s*)0(\s*<\/sensitivityLevel>)/, "$160$2")
    .replace(/(<gridMap>\s*)(0+)(\s*<\/gridMap>)/, (_, open: string, map: string, close: string) => {
      const wide = Math.floor(map.length / rows) || Math.ceil(columns / 4);
      let row = "";
      for (let digit = 0; digit < wide; digit++) {
        const lit = Math.max(0, Math.min(4, columns - digit * 4));
        row += ((0xf << (4 - lit)) & 0xf).toString(16);
      }
      return open + Array.from({ length: rows }, () => row).join("") + close;
    });
};

const tells = (xml: string) => /<notificationMethod>\s*center\s*<\/notificationMethod>/i.test(xml);
const CENTRE =
  "<EventTriggerNotification><id>center</id><notificationMethod>center</notificationMethod></EventTriggerNotification>";

/** "Notify Surveillance Center": only then does a movement reach whoever listens. What it did before it goes on doing. */
export const withCentre = (xml: string) => {
  if (tells(xml)) {
    return xml;
  }
  if (/<EventTriggerNotificationList[^>]*\/>/.test(xml)) {
    return xml.replace(
      /<EventTriggerNotificationList([^>]*)\/>/,
      `<EventTriggerNotificationList$1>${CENTRE}</EventTriggerNotificationList>`,
    );
  }
  return xml.indexOf("</EventTriggerNotificationList>") >= 0
    ? xml.replace("</EventTriggerNotificationList>", CENTRE + "</EventTriggerNotificationList>")
    : xml.replace(
        "</EventTrigger>",
        `<EventTriggerNotificationList>${CENTRE}</EventTriggerNotificationList></EventTrigger>`,
      );
};

const motionPath = (channel: number) => `/ISAPI/ContentMgmt/InputProxy/channels/${channel}/video/motionDetection`;
const triggerPath = (channel: number) => "/ISAPI/Event/triggers/VMD-" + channel;

export const createAbout = (ask: Ask) => {
  const text = async (path: string) => {
    const answer = await ask(path);
    return answer.status === 200 ? answer.text : "";
  };
  const search = async (channel: number, from: number, to: number, position: number, most: number) => {
    const answer = await ask("/ISAPI/ContentMgmt/search", "POST", searchFor(channel, from, to, position, most));
    return answer.status === 200 ? answer.text : "";
  };
  /** All there is in this time, as far as so many pages carry it. */
  const between = async (channel: number, from: number, to: number) => {
    const segments: ReturnType<typeof readSegments>[number][] = [];
    for (let page = 0; page < MOST_PAGES; page++) {
      const found = await search(channel, from, to, segments.length, PAGE);
      const more = readSegments(found);
      segments.push(...more);
      if (!more.length || tagOf(found, "responseStatusStrg").toUpperCase() !== "MORE") {
        return { segments, whole: true };
      }
    }
    return { segments, whole: false };
  };
  const motionOf = async (channel: number) => ({
    channel,
    detects: tagOf(await text(motionPath(channel)), "enabled").toLowerCase() === "true",
    tells: tells(await text(triggerPath(channel))),
  });

  return {
    async about(channels: readonly number[]): Promise<RecorderAbout> {
      const motions: Awaited<ReturnType<typeof motionOf>>[] = [];
      let oldest = 0;
      for (const channel of channels) {
        motions.push(await motionOf(channel));
        const [first] = readSegments(await search(channel, new Date(2015, 0, 1).getTime(), Date.now(), 0, 1));
        oldest = first && (!oldest || first.from < oldest) ? first.from : oldest;
      }
      const cloud = await text("/ISAPI/System/Network/EZVIZ");
      const serial = /[A-Z]\d{8}(?=[A-Z]*$)/.exec(tagOf(await text("/ISAPI/System/deviceInfo"), "serialNumber"))?.[0];
      return {
        disks: readDisks(await text("/ISAPI/ContentMgmt/Storage")),
        motions,
        ...(oldest ? { oldest } : {}),
        ...(cloud
          ? {
              app: {
                on: tagOf(cloud, "enabled").toLowerCase() === "true",
                online: tagOf(cloud, "registerStatus").toLowerCase() === "true",
              },
            }
          : {}),
        ...(serial ? { serial } : {}),
      };
    },
    /** What was kept because something moved, the newest first. */
    async clips(channels: readonly number[], from: number, to: number): Promise<CameraEvent[]> {
      const all: CameraEvent[] = [];
      // The password is settled by a question without a body: some recorders lose the line over one they did not expect.
      await ask("/ISAPI/Security/userCheck");
      const first = Math.max(from, to - 7 * DAY_MS);
      for (const channel of channels) {
        // The recorder begins with the oldest. Where it has more than fits, a shorter time is asked for, from the end back.
        const kept = new Set<number>();
        for (let end = to, span = to - first, asks = 0; end > first && kept.size < MOST && asks < MOST_ASKS; asks++) {
          const start = Math.max(first, end - span);
          const { segments, whole } = await between(channel, start, end);
          if (whole || span <= SHORTEST_MS) {
            segments
              // One that lies on the border comes twice.
              .filter((segment) => segment.moved && !kept.has(segment.from))
              .forEach((segment) => {
                kept.add(segment.from);
                all.push({ channel, kind: "motion", from: segment.from, to: segment.to });
              });
            end = start;
            // Quiet again: longer at once, or the asking ends before the first day does.
            span *= segments.length <= PAGE ? 4 : 1;
          } else {
            span /= 4;
          }
        }
      }
      return all.sort((one, other) => other.from - one.from);
    },
    /** Switches detection on for one camera and has the recorder tell of it; false when it does not let this user. */
    async watch(channel: number) {
      const motion = await text(motionPath(channel));
      const trigger = await text(triggerPath(channel));
      if (!motion || !trigger) {
        return false;
      }
      const lit = withMotion(motion);
      const told = withCentre(trigger);
      return (
        (lit === motion || (await ask(motionPath(channel), "PUT", lit)).status === 200) &&
        (told === trigger || (await ask(triggerPath(channel), "PUT", told)).status === 200)
      );
    },
  };
};
