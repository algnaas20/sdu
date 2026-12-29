import type { CameraEvent, CameraEventKind, RecorderAbout, RecorderFilm } from "../../shared/cameras/cameras";

import { blocks, tagOf } from "./recorder";

// What the recorder keeps and what it watches for (ISAPI); android/.../CamAbout.java is the same.

interface Answer {
  readonly status: number;
  readonly text: string;
}
type Ask = (path: string, method?: string, body?: string) => Promise<Answer>;
type AskFilm = (channel: number) => Promise<RecorderFilm | undefined>;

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
export const readDisks = (xml: string): NonNullable<RecorderAbout["disks"]> =>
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

/** One line of the recorder's own log: something began or stopped to move at a camera. */
export interface LogLine {
  readonly at: number;
  readonly begins: boolean;
  readonly channel: number;
  readonly kind: CameraEventKind;
}
const LOG_NAME = /\/Alarm\/(\w+?)(Start|Stop)(?:ed)?\/[A-Za-z]*(\d+)/;
const MOVES = /motion|vmd|line|field|region|loiter|pir|human|people|person|face|vehicle/i;
const LOG_PAGE = 100;
const LOG_PAGES = 8;
/** So close after each other it is still the same visit. */
const SAME_MS = 45_000;
const USUAL_MS = 10_000;

const kindOf = (name: string): CameraEventKind => {
  if (/human|people|person|face/i.test(name)) {
    return "person";
  }
  return /vehicle/i.test(name) ? "car" : "motion";
};

export const readLog = (xml: string): LogLine[] =>
  blocks(xml, "searchMatchItem").reduce<LogLine[]>((lines, item) => {
    const name = LOG_NAME.exec(tagOf(item, "metaId"));
    const at = momentOf(tagOf(item, "StartDateTime"));
    if (name && at && MOVES.test(name[1])) {
      const said = Number(name[3]);
      lines.push({ at, begins: name[2] === "Start", channel: said > 32 ? said - 32 : said, kind: kindOf(name[1]) });
    }
    return lines;
  }, []);

/** Beginnings and ends put together to visits, the newest first. */
export const visitsOf = (channels: readonly number[], lines: readonly LogLine[]): CameraEvent[] => {
  const visits: { channel: number; from: number; kind: CameraEventKind; to: number }[] = [];
  const last: Partial<Record<string, (typeof visits)[number]>> = {};
  lines
    .filter((line) => channels.indexOf(line.channel) >= 0)
    .forEach(({ at, begins, channel, kind }) => {
      const visit = last[channel + kind];
      const same = visit !== undefined && at - visit.to < SAME_MS;
      if (begins && !same) {
        const next = { channel, from: at, kind, to: at + USUAL_MS };
        last[channel + kind] = next;
        visits.unshift(next);
      } else if (visit) {
        visit.to = Math.max(at + (begins ? USUAL_MS : 0), visit.from + 1000);
      }
    });
  return visits;
};

const logFor = (what: string, from: number, to: number, position: number) =>
  '<?xml version="1.0" encoding="utf-8"?><CMSearchDescription><searchID>' +
  `C5D2A7E0-0000-0001-0000-${(from % 1e12).toString().padStart(12, "0")}</searchID>` +
  `<metaId>log.std-cgi.com/${what}</metaId><timeSpanList><timeSpan><startTime>${written(from)}</startTime>` +
  `<endTime>${written(to)}</endTime></timeSpan></timeSpanList><maxResults>${LOG_PAGE}</maxResults>` +
  `<searchResultPostion>${position}</searchResultPostion></CMSearchDescription>`;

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

export const createAbout = (ask: Ask, filmOf: AskFilm = () => Promise.resolve(undefined)) => {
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
  /** Undefined when this recorder keeps no such log, or does not show it to this user. */
  const log = async (what: string, from: number, to: number, position: number) => {
    const answer = await ask("/ISAPI/ContentMgmt/logSearch", "POST", logFor(what, from, to, position));
    return answer.status === 200 ? answer.text : undefined;
  };
  /** The visits in the recorder's own log, the newest first; undefined as above. */
  const logged = async (channels: readonly number[], from: number, to: number) => {
    const all: CameraEvent[] = [];
    for (
      let end = to, span = Math.min(to - from, DAY_MS / 2), asks = 0;
      end > from && all.length < MOST && asks < MOST_ASKS;
      asks++
    ) {
      // It begins with the oldest, and the newest are wanted: from the end back, a shorter time where much happened.
      const start = Math.max(from, end - span);
      const lines: LogLine[] = [];
      let whole = false;
      for (let page = 0, seen = 0; page < LOG_PAGES && !whole; page++) {
        const found = await log("Alarm", start, end, seen);
        if (found === undefined) {
          return undefined;
        }
        const more = blocks(found, "searchMatchItem").length;
        seen += more;
        lines.push(...readLog(found));
        whole = !more || tagOf(found, "responseStatusStrg").toUpperCase() !== "MORE";
      }
      if (whole || span <= SHORTEST_MS) {
        all.push(...visitsOf(channels, lines));
        end = start;
        span *= lines.length <= LOG_PAGE ? 2 : 1;
      } else {
        span /= 4;
      }
    }
    return all;
  };
  const motionOf = async (channel: number) => ({
    channel,
    detects: tagOf(await text(motionPath(channel)), "enabled").toLowerCase() === "true",
    tells: tells(await text(triggerPath(channel))),
  });

  return {
    async about(channels: readonly number[]): Promise<RecorderAbout> {
      const motions: Awaited<ReturnType<typeof motionOf>>[] = [];
      const films: RecorderFilm[] = [];
      let oldest = 0;
      for (const channel of channels) {
        motions.push(await motionOf(channel));
        const film = await filmOf(channel);
        if (film) {
          films.push(film);
        }
        const [first] = readSegments(await search(channel, new Date(2015, 0, 1).getTime(), Date.now(), 0, 1));
        oldest = first && (!oldest || first.from < oldest) ? first.from : oldest;
      }
      const cloud = await text("/ISAPI/System/Network/EZVIZ");
      const serial = /[A-Z]\d{8}(?=[A-Z]*$)/.exec(tagOf(await text("/ISAPI/System/deviceInfo"), "serialNumber"))?.[0];
      const storage = await text("/ISAPI/ContentMgmt/Storage");
      return {
        ...(storage ? { disks: readDisks(storage) } : {}),
        films,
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
    /** How far the recorder's clock is ahead of the TV's. */
    async ahead() {
      const there = momentOf(tagOf(await text("/ISAPI/System/time"), "localTime"));
      return there ? there - Date.now() : 0;
    },
    /** What began to move after this moment of the recorder's clock; undefined where it keeps no log for this user. */
    async movedSince(since: number) {
      const found = await log("Alarm/motionStart", since, since + DAY_MS, 0);
      return found === undefined ? undefined : readLog(found);
    },
    /** Whether the recorder tells whoever listens of every movement at these cameras. */
    async tells(channels: readonly number[]) {
      for (const channel of channels) {
        if (!(await motionOf(channel)).tells) {
          return false;
        }
      }
      return true;
    },
    /** What moved, the newest first: out of the recorder's log, or of what it kept for it. */
    async clips(channels: readonly number[], from: number, to: number): Promise<CameraEvent[]> {
      const all: CameraEvent[] = [];
      // The password is settled by a question without a body: some recorders lose the line over one they did not expect.
      await ask("/ISAPI/Security/userCheck");
      const first = Math.max(from, to - 7 * DAY_MS);
      const visits = await logged(channels, first, to);
      if (visits?.length) {
        return visits.slice(0, MOST);
      }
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
