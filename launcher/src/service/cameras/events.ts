import type { CameraEvent, CameraEventKind } from "../../shared/cameras/cameras";

import { momentOf, tagOf } from "./recorder";

const MOST = 200;
/** Quiet for so long and the next is another one. */
const ONE_MS = 12_000;
const RECENT = 12;
/** Kinds of messages that mean something moved, without saying what. */
const MOVES = /^(vmd|loitering)$|linedetection|fielddetection|region/;

export interface Seen {
  /** When, on the recorder's clock: what it kept is asked for by that one. */
  readonly at?: number;
  readonly channel: number;
  readonly kind: CameraEventKind;
}

/** What one message of the recorder means; undefined for its heartbeat and for what is no picture's business. */
export const readEvent = (xml: string): Seen | undefined => {
  if (tagOf(xml, "eventState").toLowerCase() !== "active") {
    return undefined;
  }
  const type = tagOf(xml, "eventType").toLowerCase();
  const target = [tagOf(xml, "detectionTarget"), tagOf(xml, "targetType"), tagOf(xml, "object_type")]
    .join(" ")
    .toLowerCase();
  const said = Number(tagOf(xml, "channelID")) || Number(tagOf(xml, "dynChannelID")) || 0;
  // A recorder counts its network cameras from 33 in some messages.
  const channel = said > 32 ? said - 32 : said;
  if (channel <= 0) {
    return undefined;
  }
  const at = momentOf(tagOf(xml, "dateTime"));
  const seen = (kind: CameraEventKind) => ({ channel, kind, ...(at ? { at } : {}) });
  if (/human|person/.test(target) || /face/.test(type)) {
    return seen("person");
  }
  if (/vehicle/.test(target) || /vehicle|^anpr$/.test(type)) {
    return seen("car");
  }
  return MOVES.test(type) ? seen("motion") : undefined;
};

/** Whether he wants to be told of this kind at a camera; of everything, when he has not chosen. */
export const caresFor = (cares: string | undefined, kind: CameraEventKind) =>
  cares === kind || cares === undefined || cares === "any" || (cares === "people" && kind !== "motion");

/** Adds what was seen to the log, newest first; the same one still going on only grows longer. */
export const addEvent = (
  log: readonly CameraEvent[],
  seen: Seen,
  now: number,
): { fresh: boolean; log: readonly CameraEvent[] } => {
  const at = log
    .slice(0, RECENT)
    .findIndex(
      (event) => event.channel === seen.channel && event.kind === seen.kind && now - (event.to ?? event.from) < ONE_MS,
    );
  if (at >= 0) {
    return { fresh: false, log: log.map((event, index) => (index === at ? { ...event, to: now } : event)) };
  }
  const { channel, kind } = seen;
  return { fresh: true, log: [{ channel, kind, from: now, to: now }, ...log].slice(0, MOST) };
};
