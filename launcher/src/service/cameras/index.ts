import { randomBytes } from "crypto";
import type { IncomingMessage, ServerResponse } from "http";

import type { DiagnosticsStorageHost } from "../../diagnostics/service/openDiagnosticsStore";
import { type CameraChoice, type CameraEvent, CAMERAS_SPEAK, type CameraState } from "../../shared/cameras/cameras";
import openHomeStore from "../openHomeStore";

import { createAbout } from "./about";
import { addEvent, caresFor, readEvent, type Seen } from "./events";
import type { Picture } from "./frames";
import { createGoals } from "./goals";
import { createKeeper, type OwnClip } from "./keeper";
import { openPhone, type Typed, typedOf } from "./phone";
import { createRecorder, findRecorders, isRecorder, type Recorder, RecorderError } from "./recorder";
import { openShare, takeShare } from "./share";
import { keptPath, livePath, openStream } from "./stream";

const CAMERAS_PATH = "/cameras/";
const LINK_FILE = "sdu-cameras-link.json";
const KEEP_FILE = "sdu-cameras-keep.json";
const KEY_FILE = "sdu-cameras-key.txt";
const GOALS_FILE = "sdu-goals-plan.json";
const LONGEST = 16 * 1024;
const FRESH_MS = 5 * 60_000;
/** One that did not answer is asked again soon: a TV that wakes is up before its network. */
const SILENT_AGAIN_MS = 15_000;
/** A clock further away than this is wrong, and the TV's own is taken. */
const CLOCK_MS = 60 * 60_000;
/** The recorder does not play what he wants to see yet (the page shows its still and asks again, playCamera.ts). */
const TOO_EARLY = 425;
/** The page begins a recording so long before the alert (CamerasPage.tsx). */
const BEFORE_MS = 5000;
/** A recorder locks a user after a few wrong passwords: one that was refused is hardly ever tried by itself again. */
const REFUSED_MS = 6 * 60 * 60_000;
const LOCKED_MS = 40 * 60_000;
/** The recorder says something at least every few seconds. */
const SILENT_MS = 90_000;
const AGAIN_MS = [2000, 5000, 15_000, 30_000, 60_000];
/** One notice for one kind at one camera in this time; the log has them all. */
const QUIET_MS = 60_000;
const WAIT_MS = 25_000;
/** A page that no longer takes the pictures gets none until it does. */
const MOST_WAITING = 6 * 1024 * 1024;
/** An answered notice opens its camera now or not at all. */
const OPEN_MS = 15_000;
const HOME_MS = 3000;
/** So often the recorder's log is read, where the recorder itself tells nobody of a movement. */
const LOG_MS = 12_000;
const TELLS_MS = 30 * 60_000;
/** The watcher asks every half minute, the page while Home is seen: when neither does, the TV is dark. */
const LISTENS_MS = 90_000;
const LOG_KEPT = 200;
const MOST_KEPT = 64 * 1024;

interface Notice extends Seen {
  readonly at: number;
  readonly id: number;
  readonly name: string;
}
type Store = Parameters<Parameters<typeof openHomeStore>[1]>[0];

const EMPTY: CameraState = { status: "none", cameras: [] };
const PORT = (port: number) => port % 1 === 0 && port > 0 && port < 65536;
const USER = /^[^"\\]{1,64}$/;
const HOST = /^[A-Za-z0-9.-]{1,253}$/;

/** A word for Hikvision's app that can be typed on a phone: nothing in it looks like something else. */
const newWord = () => {
  const bytes = randomBytes(8);
  const pick = (from: string, at: number) => from[bytes[at] % from.length];
  return [0, 1, 2, 3].map((at) => pick("ABCDEFGHJKLMNPQRSTUVWXYZ", at) + pick("23456789", at + 4)).join("");
};

const parse = (text: string | undefined): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(text || "");
    return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * The owner's recorder for the page and the watcher, which cannot reach it themselves: pictures, what was seen, and the
 * link. Only this TV may ask (127.0.0.1), and only with the key that lies in the app's own folder.
 */
const startCameras = (host: DiagnosticsStorageHost | null, record: (event: string, data?: unknown) => void) => {
  const key = randomBytes(24).toString("hex");
  const stores: Partial<Record<string, Store>> = {};
  let state: CameraState = EMPTY;
  let recorder: Recorder | undefined;
  let choice: CameraChoice | undefined;
  let log: readonly CameraEvent[] = [];
  let phone: ReturnType<typeof openPhone> | undefined;
  let share: Awaited<ReturnType<typeof openShare>>;
  let shareTurn = 0;
  let revision = 1;
  let waiting: (() => void)[] = [];
  let refreshed = 0;
  /** When it was last looked for all over the house. */
  let followed = 0;
  let turn = 0;
  let stopEvents: (() => void) | undefined;
  let notice: Notice | undefined;
  let notices: (() => void)[] = [];
  let goalWaits: (() => void)[] = [];
  const goals = createGoals(() => {
    const all = goalWaits;
    goalWaits = [];
    all.forEach((answer) => answer());
  });
  const told: Record<string, number> = {};
  const keeper = createKeeper();
  /** This one refused SDU's own clips: every alert would be another wrong password, and those lock the user. */
  let noClips: { readonly at: Recorder; readonly until: number } | undefined;
  let homeAsked = 0;
  /** When somebody last wanted to know what the cameras see. */
  let asked = Date.now();
  let opened: { channel: number; id: number } | undefined;
  let stopped = false;

  const changed = () => {
    revision++;
    const all = waiting;
    waiting = [];
    all.slice().forEach((answer) => answer());
  };
  /** The recorder does not want this user now: nothing is asked of it, or it locks him. */
  const barred = () => state.status === "refused" || state.status === "locked";
  const write = (file: string, value: string) => {
    try {
      stores[file]?.setValue("", value);
    } catch (error) {
      record("cameras.storage_failed", { reason: (error as Error).name });
    }
  };
  const keep = () => write(KEEP_FILE, JSON.stringify({ choice, state, log: log.slice(0, LOG_KEPT) }));
  const say = (next: Partial<CameraState>) => {
    state = { ...state, ...next };
    keep();
    changed();
  };

  // ---- The recorder ------------------------------------------------------------------------------------------------------

  const linkAt = async (wanted: string, user: string, password: string): Promise<CameraState["status"]> => {
    // A recorder with other ports is written address:web:pictures.
    const [name, web = "80", port = "554"] = wanted.split(":");
    const next = { host: name, web: Number(web), port: Number(port), user, password, realm: "" };
    if (!HOST.test(name) || !PORT(next.web) || !PORT(next.port)) {
      say({ status: "unreachable" });
      return "unreachable";
    }
    try {
      const asks = createRecorder(next);
      await asks.check();
      const facts = await asks.facts();
      if (!facts.model && !facts.cameras.length) {
        throw new RecorderError("unreachable", "It is no recorder");
      }
      recorder = { ...next, realm: asks.realm() };
      write(LINK_FILE, JSON.stringify(recorder));
      refreshed = Date.now();
      say({ ...facts, address: name, status: "ready" });
      watch();
      return "ready";
    } catch (error) {
      const status = error instanceof RecorderError ? error.fault : "unreachable";
      say({ status });
      return status;
    }
  };
  const link = async ({ address, user, password }: Typed): Promise<CameraState["status"]> => {
    if (!USER.test(user) || /\s/.test(user) || !password || password.length > 128) {
      return "refused";
    }
    say({ status: "connecting" });
    if (address.trim()) {
      return linkAt(address.trim(), user, password);
    }
    const there = Object.keys(await findRecorders()).sort();
    const ours = await Promise.all(there.map((host) => isRecorder(host)));
    const homes = there.filter((_host, index) => ours[index]).slice(0, 3);
    // A camera with an address of its own is one as well: the next is tried when the first does not know the user.
    let status: CameraState["status"] = "unreachable";
    for (let home = homes.shift(); home; home = homes.shift()) {
      const now = await linkAt(home, user, password);
      if (now === "ready" || now === "locked") {
        return now;
      }
      // One that knows the user but not the password says more than another that is silent.
      status = status === "refused" ? status : now;
    }
    say({ status });
    return status;
  };
  /** The same recorder at the address it has now; false when it is nowhere else. */
  const follow = async () => {
    if (!recorder?.realm) {
      return false;
    }
    const all = await findRecorders();
    const there = Object.keys(all).find((address) => all[address] === recorder?.realm && address !== recorder.host);
    if (!there) {
      return false;
    }
    recorder = { ...recorder, host: there };
    write(LINK_FILE, JSON.stringify(recorder));
    return true;
  };
  let refreshing: Promise<void> | undefined;
  const look = async (again = true): Promise<void> => {
    if (!recorder) {
      return;
    }
    refreshed = Date.now();
    const was = barred();
    const mine = recorder;
    try {
      const facts = await createRecorder(mine).facts();
      if (recorder !== mine) {
        // Unlinked or linked anew meanwhile: this is about another one.
        return;
      }
      say({ ...facts, address: mine.host, status: "ready" });
      if (was) {
        watch();
      }
    } catch (error) {
      const status = error instanceof RecorderError ? error.fault : "unreachable";
      if (status === "unreachable" && again && Date.now() - followed > FRESH_MS) {
        followed = Date.now();
        if (await follow()) {
          return look(false);
        }
      }
      if (recorder !== mine) {
        return;
      }
      say({ status: status === "unreachable" && was ? state.status : status });
    }
  };
  /** One question for all who want to know, and seldom where the last answer was no. */
  const refresh = (): Promise<void> => {
    const rest = { refused: REFUSED_MS, locked: LOCKED_MS, unreachable: SILENT_AGAIN_MS } as Partial<
      Record<CameraState["status"], number>
    >;
    if (!refreshing && recorder && choice?.on && Date.now() - refreshed >= (rest[state.status] ?? FRESH_MS)) {
      refreshing = look().then(() => {
        refreshing = undefined;
      });
    }
    return refreshing ?? Promise.resolve();
  };

  // ---- What it sees ------------------------------------------------------------------------------------------------------

  const tell = (seen: Pick<Notice, "channel" | "kind">) => {
    notice = {
      channel: seen.channel,
      kind: seen.kind,
      at: Date.now(),
      id: (notice?.id || 0) + 1,
      name: choice?.names[String(seen.channel)]?.trim() || "D" + seen.channel,
    };
    const all = notices;
    notices = [];
    all.slice().forEach((answer) => answer());
  };
  const hear = (seen: Seen | undefined) => {
    if (!seen || !choice || choice.hidden[String(seen.channel)]) {
      return;
    }
    const now = Date.now();
    const at = seen.at && Math.abs(seen.at - now) < CLOCK_MS ? seen.at : now;
    const next = addEvent(log, seen, at);
    log = next.log;
    if (!next.fresh) {
      return;
    }
    keep();
    changed();
    const cares = caresFor(choice.cares[String(seen.channel)], seen.kind);
    const from = recorder;
    const rests = noClips !== undefined && noClips.at === from && now < noClips.until;
    if (cares && from && !barred() && !rests && now - asked < LISTENS_MS) {
      keeper.keep(from, seen.channel, at, (error) => {
        if (error instanceof RecorderError && error.fault !== "unreachable") {
          noClips = { at: from, until: Date.now() + REFUSED_MS };
        }
      });
    }
    // Something that only moved is told of once for all that goes on at that camera; a person or a car by themselves.
    const name = seen.channel + seen.kind;
    const last = seen.kind === "motion" ? told[String(seen.channel)] : told[name];
    if (!cares || now - (last || 0) < QUIET_MS) {
      return;
    }
    told[name] = now;
    told[String(seen.channel)] = now;
    tell(seen);
  };
  const listen = async (mine: number) => {
    for (let tries = 0; mine === turn && recorder; tries++) {
      try {
        const since = Date.now();
        await createRecorder(recorder).listen(
          SILENT_MS,
          (xml) => hear(readEvent(xml)),
          (close) => {
            stopEvents = close;
            if (mine !== turn) {
              close();
            }
          },
        );
        tries = Date.now() - since > SILENT_MS ? 0 : tries;
      } catch (error) {
        if (error instanceof RecorderError && error.fault !== "unreachable") {
          record("cameras.events_refused");
          say({ status: error.fault });
          return;
        }
      }
      if (mine === turn && tries === 3) {
        await follow();
      }
      const wait = AGAIN_MS[Math.min(tries, AGAIN_MS.length - 1)];
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  };
  /**
   * A recorder may notice every movement and only write it down: nobody is told unless "Notify Surveillance Center" is set for
   * it, and that is the owner's to change. Then its log is read, a short question every few seconds.
   */
  const readOn = async (mine: number) => {
    let since = 0;
    let lookedAt = 0;
    let tells = false;
    while (mine === turn && recorder) {
      let wait = LOG_MS;
      if (Date.now() - asked > LISTENS_MS) {
        // What moved meanwhile is in the log and no news any more.
        since = 0;
        await new Promise((resolve) => setTimeout(resolve, wait));
        continue;
      }
      try {
        const asks = createRecorder(recorder);
        await asks.check();
        const about = createAbout(asks.ask);
        if (Date.now() - lookedAt > TELLS_MS) {
          tells = await about.tells(shown());
          lookedAt = Date.now();
        }
        if (tells) {
          wait = TELLS_MS;
        } else {
          since = since || Date.now() + (await about.ahead());
          const lines = await about.movedSince(since + 1000);
          if (!lines) {
            return;
          }
          lines.forEach(({ at, channel, kind }) => {
            since = Math.max(since, at);
            if (mine === turn) {
              hear({ at, channel, kind });
            }
          });
        }
      } catch (error) {
        if (error instanceof RecorderError && error.fault !== "unreachable") {
          say({ status: error.fault });
          return;
        }
        since = 0;
        wait = AGAIN_MS[AGAIN_MS.length - 1];
      }
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  };
  const watch = () => {
    turn++;
    stopEvents?.();
    stopEvents = undefined;
    if (choice?.on && recorder && !stopped && !barred()) {
      void listen(turn);
      void readOn(turn);
    }
  };

  // ---- For the page and the watcher --------------------------------------------------------------------------------------

  /** A picture for the page: how long, whether it stands on its own (1) and is H.265 (2), when (µs), and the picture. */
  const packed = (hevc: boolean, { data, key: whole, timeUs }: Picture) => {
    const head = Buffer.alloc(13);
    head.writeUInt32BE(data.length + 9, 0);
    head[4] = (hevc ? 2 : 0) | (whole ? 1 : 0);
    head.writeDoubleBE(timeUs, 5);
    return Buffer.concat([head, data]);
  };
  /**
   * Of a recording only the beginning counts; the page leaves when it has seen enough. Undefined: not to be seen yet. Throws
   * when the recorder does not want this user: the stream would only be the next wrong password.
   */
  const wayOf = async (
    at: Recorder,
    channel: number,
    query: Record<string, unknown>,
  ): Promise<OwnClip | string | undefined> => {
    const from = Number(query.from);
    if (!(from > 0)) {
      return livePath(channel, query.sharp === "1");
    }
    const asks = createRecorder(at);
    const kept = await asks
      .check()
      .then(() => createAbout(asks.ask).kept(channel, from))
      .catch((error: unknown) => {
        if (error instanceof RecorderError && error.fault !== "unreachable") {
          throw error;
        }
        return undefined;
      });
    return kept === "later" ? keeper.find(channel, from + BEFORE_MS) : keptPath(channel, kept ?? from);
  };
  const live = async (query: Record<string, unknown>, request: IncomingMessage, reply: ServerResponse) => {
    const channel = Number(query.channel);
    const no = (status: number) => {
      reply.writeHead(status, { "Access-Control-Allow-Origin": "*" });
      reply.end();
    };
    const at = recorder;
    if (!at || !(channel > 0) || barred()) {
      no(409);
      return;
    }
    let gone = false;
    let close = (): void => undefined;
    const leave = () => {
      gone = true;
      close();
    };
    request.on("close", leave);
    reply.on("close", leave);
    let way: OwnClip | string | undefined;
    try {
      way = await wayOf(at, channel, query);
    } catch (error) {
      if (recorder === at) {
        say({ status: (error as RecorderError).fault });
      }
      no(409);
      return;
    }
    if (gone) {
      return;
    }
    if (way === undefined) {
      no(TOO_EARLY);
      return;
    }
    reply.writeHead(200, {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
      "Content-Type": "application/octet-stream",
    });
    if (typeof way !== "string") {
      way.pictures.forEach((picture) => reply.write(packed(way.hevc, picture)));
      reply.end();
      return;
    }
    let ready = true;
    let coded = false;
    close = openStream(at, way, {
      opened(hevc) {
        coded = hevc;
        if (state.status === "unreachable") {
          // It plays: what was said of it before is no longer true.
          refreshed = 0;
          void refresh();
        }
      },
      picture(picture) {
        if (!ready && !picture.key) {
          return;
        }
        ready = reply.writableLength < MOST_WAITING;
        if (ready) {
          reply.write(packed(coded, picture));
        }
      },
      ended(error) {
        if (error instanceof RecorderError && error.fault !== "unreachable") {
          say({ status: error.fault });
        }
        reply.end();
      },
    });
  };
  const json = (reply: ServerResponse, value: unknown, status = 200) => {
    reply.writeHead(status, {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
    });
    reply.end(JSON.stringify(value));
  };
  const read = () => ({
    ...state,
    ...(phone?.url() ? { phone: phone.url() } : {}),
    ...(opened && Date.now() - opened.id < OPEN_MS ? { open: opened } : {}),
    ...(Date.now() - homeAsked < HOME_MS ? { home: homeAsked } : {}),
    revision,
    speaks: CAMERAS_SPEAK,
  });
  /** Answers when something is new, or after a while with what is known. */
  const later = (list: (() => void)[], reply: ServerResponse, answer: () => void) => {
    let done = false;
    const end = () => {
      done = true;
      clearTimeout(timer);
      // The service lives for weeks: what was answered is not kept.
      const at = list.indexOf(once);
      if (at >= 0) {
        list.splice(at, 1);
      }
    };
    const once = () => {
      if (!done) {
        end();
        answer();
      }
    };
    const timer = setTimeout(once, WAIT_MS);
    reply.on("close", end);
    list.push(once);
  };

  const shown = () => state.cameras.filter((camera) => camera.online).map((camera) => camera.channel);
  const command = async (name: string, body: Record<string, unknown>): Promise<unknown> => {
    const asks = recorder && !barred() ? createRecorder(recorder) : undefined;
    const about = asks && createAbout(asks.ask, asks.film);
    switch (name) {
      case "choice": {
        const next = body as unknown as CameraChoice;
        const before = choice;
        choice = { ...next, cares: next.cares || {}, hidden: next.hidden || {}, names: next.names || {} };
        if (JSON.stringify(before) !== JSON.stringify(choice)) {
          keep();
        }
        if (before?.on !== choice.on) {
          watch();
        }
        void refresh();
        return {};
      }
      case "goals":
        // Not a camera, but the same door: Home leaves the games of his teams here.
        if (!goals.take(body)) {
          return undefined;
        }
        write(GOALS_FILE, JSON.stringify(body));
        return {};
      case "give":
        // His settings for his other TVs; without any the door is closed.
        share?.close();
        share = undefined;
        shareTurn += 1;
        if (typeof body.settings === "string" && body.settings) {
          const mine = shareTurn;
          const door = await openShare(body.settings);
          if (mine !== shareTurn || stopped) {
            // He closed the page while it was being opened.
            door?.close();
            return { code: "" };
          }
          share = door;
        }
        return { code: share?.code ?? "" };
      case "take":
        return { settings: await takeShare(String(body.code)) };
      case "link":
        return {
          status: await link(typedOf(body)),
        };
      case "open":
        // The watcher tells of an answered notice; the page opens that camera once.
        opened = { channel: Number(body.channel), id: Date.now() };
        changed();
        return {};
      case "home":
        // The remote's Home key while SDU is on the screen: no key of that name ever reaches the page.
        homeAsked = Date.now();
        changed();
        return {};
      case "sample": {
        // The owner wants to see how a notice looks.
        const camera = state.cameras.filter((one) => one.online)[0];
        if (camera) {
          tell({ channel: camera.channel, kind: "person" });
        }
        return {};
      }
      case "unlink":
        recorder = undefined;
        log = [];
        keeper.stop();
        write(LINK_FILE, "");
        watch();
        state = EMPTY;
        say({});
        return {};
      case "phone":
        phone?.close();
        phone = body.on === true ? openPhone(link, changed) : undefined;
        return {};
      case "about":
        return about ? about.about(shown()) : undefined;
      case "clips":
        return { clips: about ? await about.clips(shown(), Number(body.from), Number(body.to)) : [] };
      case "pair":
        return { pair: await about?.pair() };
      case "pairOn":
        return { taken: about ? await about.pairOn(newWord()) : false };
      case "watch":
        return { taken: about ? await about.watch(Number(body.channel)) : false };
      case "zone":
        return {
          taken: about ? await about.zone(Number(body.channel), body.zone === "street" ? "street" : "whole") : false,
        };
      case "film":
        return {
          taken: asks ? await asks.setFilm(Number(body.channel), Number(body.quality), Number(body.rate)) : false,
        };
      case "tunes":
        return asks ? asks.tunes(Number(body.channel)) : {};
      case "tune":
        return { taken: asks ? await asks.tune(Number(body.channel), body.change || {}) : false };
      default:
        return undefined;
    }
  };

  [LINK_FILE, KEEP_FILE, KEY_FILE, GOALS_FILE].forEach((file) =>
    openHomeStore(
      host,
      (store) => {
        stores[file] = store;
        if (!store || stopped) {
          return;
        }
        const text = () => {
          try {
            return store.getValue(file);
          } catch {
            return "";
          }
        };
        if (file === KEY_FILE) {
          write(KEY_FILE, key);
        } else if (file === GOALS_FILE) {
          goals.take(parse(text()));
        } else if (file === LINK_FILE) {
          const known = parse(text());
          recorder = known && typeof known.host === "string" ? (known as unknown as Recorder) : undefined;
          watch();
        } else {
          const known = parse(text());
          state = { ...EMPTY, ...((known?.state as CameraState | undefined) || {}) };
          log = Array.isArray(known?.log) ? (known.log as CameraEvent[]) : [];
          choice = choice || (known?.choice as CameraChoice | undefined);
          watch();
          changed();
        }
      },
      file,
      MOST_KEPT,
    ),
  );

  return {
    /** True when the request was for the cameras. */
    answer(pathname: string, query: Record<string, unknown>, request: IncomingMessage, reply: ServerResponse) {
      if (pathname.indexOf(CAMERAS_PATH) !== 0) {
        return false;
      }
      if (query.key !== key) {
        json(reply, { error: "Not for you" }, 403);
        return true;
      }
      const name = pathname.slice(CAMERAS_PATH.length);
      if (name === "live") {
        // After a while the first question is asked once, not by every picture at the same time.
        void refresh().then(() => live(query, request, reply));
      } else if (name === "state") {
        asked = Date.now();
        if (state.status === "unreachable") {
          void refresh();
        }
        if (Number(query.since) === revision) {
          later(waiting, reply, () => json(reply, { ...read(), events: log }));
        } else {
          json(reply, { ...read(), events: log });
        }
      } else if (name === "notice") {
        // Without notices the watcher asks all night, only to hear whether he has turned them on.
        if (choice?.on && choice.alerts !== "off") {
          asked = Date.now();
        }
        const answer = () =>
          json(reply, {
            notice,
            choice: {
              alerts: choice?.alerts,
              except: choice?.except,
              on: choice?.on === true && choice.alerts !== "off" && recorder !== undefined,
            },
          });
        if (Number(query.since) === (notice?.id || 0)) {
          later(notices, reply, answer);
        } else {
          answer();
        }
      } else if (name === "goals" && request.method === "GET") {
        const answer = () => json(reply, goals.answer());
        goals.heard();
        if (Number(query.since) === goals.id()) {
          later(goalWaits, reply, answer);
        } else {
          answer();
        }
      } else if (name === "still" && recorder && !barred()) {
        const asks = createRecorder(recorder);
        const channel = Number(query.channel);
        const from = Number(query.from);
        // Now, or the one the recorder took of what it saw then.
        const then = async () => {
          await asks.check();
          const path = await createAbout(asks.ask).still(channel, from);
          return path ? asks.picture(path) : undefined;
        };
        (from > 0 ? then() : asks.still(channel)).then(
          (still) => {
            reply.writeHead(still ? 200 : 404, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
            reply.end(still);
          },
          () => json(reply, {}, 502),
        );
      } else {
        const parts: Buffer[] = [];
        let length = 0;
        request.on("data", (part: Buffer) => {
          length += part.length;
          if (length > LONGEST) {
            request.destroy();
            return;
          }
          parts.push(part);
        });
        request.on("end", () => {
          command(name, parse(Buffer.concat(parts).toString("utf8")) || {}).then(
            (done) => json(reply, done ?? { error: "Unknown" }, done === undefined ? 404 : 200),
            () => json(reply, {}, 502),
          );
        });
      }
      return true;
    },
    stop() {
      stopped = true;
      goals.stop();
      keeper.stop();
      watch();
      phone?.close();
      share?.close();
    },
  };
};

export default startCameras;
