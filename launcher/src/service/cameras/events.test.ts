import { describe, expect, it } from "vitest";

import { addEvent, caresFor, readEvent } from "./events";

const said = (type: string, target = "", channel = 3, state = "active") =>
  `<EventNotificationAlert><channelID>${channel}</channelID><eventType>${type}</eventType><eventState>${state}</eventState>` +
  (target && `<DetectionRegionList><detectionTarget>${target}</detectionTarget></DetectionRegionList>`) +
  "</EventNotificationAlert>";

describe("what the recorder says it saw", () => {
  it("keeps the moment on the recorder's own clock", () => {
    const xml =
      "<E><channelID>3</channelID><dateTime>2026-12-29T11:01:27+03:00</dateTime><eventType>VMD</eventType>" +
      "<eventState>active</eventState><targetType>vehicle</targetType></E>";
    expect(readEvent(xml)).toEqual({ at: new Date(2026, 11, 29, 11, 1, 27).getTime(), channel: 3, kind: "car" });
    expect(addEvent([], { at: 5, channel: 3, kind: "car" }, 5).log).toEqual([
      { channel: 3, from: 5, kind: "car", to: 5 },
    ]);
  });
  it("knows a person from a car, and both from something that only moved", () => {
    expect(readEvent(said("fielddetection", "human"))).toEqual({ channel: 3, kind: "person" });
    expect(readEvent(said("linedetection", "vehicle", 4))).toEqual({ channel: 4, kind: "car" });
    expect(readEvent(said("VMD"))).toEqual({ channel: 3, kind: "motion" });
  });
  it("takes no heartbeat and no failing disk for a visitor", () => {
    expect(readEvent(said("videoloss", "", 0, "inactive"))).toBeUndefined();
    expect(readEvent(said("fielddetection", "human", 3, "inactive"))).toBeUndefined();
    expect(readEvent(said("diskfull"))).toBeUndefined();
  });
  it("reads the number of a network camera both ways", () => {
    expect(readEvent(said("VMD", "", 35))?.channel).toBe(3);
  });
  it("tells of everything until he chooses", () => {
    expect(caresFor(undefined, "motion")).toBe(true);
    expect(caresFor("any", "motion")).toBe(true);
    expect([caresFor("people", "motion"), caresFor("people", "car")]).toEqual([false, true]);
    expect([caresFor("person", "car"), caresFor("none", "person")]).toEqual([false, false]);
  });
  it("writes one line for one visit, from its beginning to its end", () => {
    const seen = { channel: 3, kind: "person" } as const;
    const first = addEvent([], seen, 1000);
    expect(first).toEqual({ fresh: true, log: [{ ...seen, from: 1000, to: 1000 }] });
    const on = addEvent(first.log, seen, 9000);
    expect(on).toEqual({ fresh: false, log: [{ ...seen, from: 1000, to: 9000 }] });
    expect(addEvent(on.log, { channel: 3, kind: "car" }, 9500).log).toHaveLength(2);
    expect(addEvent(on.log, seen, 60_000)).toMatchObject({ fresh: true });
  });
});
