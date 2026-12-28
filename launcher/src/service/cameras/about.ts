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
  `C5D2A7E0-0000-0000-0000-${(from % 1e12).toString().padStart(12, "0")}</searchID>` +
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
      for (const channel of channels) {
        for (let page = 0, position = 0; page < MOST_PAGES; page++) {
          const found = await search(channel, Math.max(from, to - 7 * DAY_MS), to, position, PAGE);
          const segments = readSegments(found);
          segments
            .filter((segment) => segment.moved)
            .forEach((segment) => all.push({ channel, kind: "motion", from: segment.from, to: segment.to }));
          position += segments.length;
          if (!segments.length || tagOf(found, "responseStatusStrg").toUpperCase() !== "MORE") {
            break;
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
