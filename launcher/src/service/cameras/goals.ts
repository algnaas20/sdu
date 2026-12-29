import * as https from "https";

import {
  BOARD,
  createGoalKeeper,
  gamesOn,
  type Goal,
  type GoalPlan,
  type Scored,
  SCORES,
} from "../../shared/goals/goals";

const LOOK_MS = 30_000;
const IDLE_MS = 5 * 60_000;
const EARLY_MS = 60_000;
const ANSWER_MS = 15_000;
const MOST = 2 * 1024 * 1024;
/** The watcher asks at least every half minute; when it no longer does, the TV is off and nobody wants to know. */
const LISTENS_MS = 90_000;

interface Notice extends Goal {
  readonly at: number;
  readonly id: number;
}

const readBoard = (path: string) =>
  new Promise<readonly Scored[]>((resolve, reject) => {
    const request = https.get(SCORES + path, (answer) => {
      let text = "";
      answer.setEncoding("utf8");
      answer.on("data", (part: string) => {
        text += part;
        if (text.length > MOST) {
          request.destroy();
        }
      });
      answer.on("error", reject);
      answer.on("end", () => {
        try {
          const events = (JSON.parse(text) as { events?: unknown }).events;
          resolve(Array.isArray(events) ? (events as Scored[]) : []);
        } catch {
          reject(new Error("No scoreboard"));
        }
      });
    });
    request.setTimeout(ANSWER_MS, () => request.destroy());
    request.on("error", reject);
  });

const isPlan = (value: unknown): value is GoalPlan => {
  const plan = value as Partial<GoalPlan> | undefined;
  return typeof plan?.alerts === "string" && Array.isArray(plan.games) && Array.isArray(plan.except);
};

/**
 * Watches the scores while a team of his plays, and tells the watcher of a goal (sdu/watcher/SaduGoals.cs). Home leaves
 * the plan (useGoalPlan.ts); at any other time nothing is asked of the network.
 */
export const createGoals = (told: () => void, read = readBoard) => {
  const keeper = createGoalKeeper();
  let plan: GoalPlan | undefined;
  let notice: Notice | undefined;
  let heard = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const games = () => (plan && plan.alerts !== "off" ? plan.games : []);
  const on = () => gamesOn(games(), Date.now()).length > 0;
  const look = async () => {
    const wanted = keeper.wanted(games(), Date.now());
    if (!plan || !wanted.length || Date.now() - heard > LISTENS_MS) {
      return;
    }
    const { word } = plan;
    const paths = wanted
      .map(({ path }) => path)
      .filter((path, at, all) => BOARD.test(path) && all.indexOf(path) === at);
    const boards = await Promise.all(paths.map((path) => read(path).catch((): readonly Scored[] => [])));
    const events = ([] as Scored[]).concat(...boards.map((board) => board.slice()));
    keeper.look(wanted, events, word, Date.now()).forEach((goal) => {
      notice = { ...goal, at: Date.now(), id: (notice?.id || 0) + 1 };
      told();
    });
  };
  const next = () => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = undefined;
    if (stopped || !games().length) {
      return;
    }
    const now = Date.now();
    const waits = games()
      .map(({ at }) => at - EARLY_MS - now)
      .filter((wait) => wait > 0);
    timer = setTimeout(
      () => {
        void look().then(next, next);
      },
      keeper.wanted(games(), now).length ? LOOK_MS : Math.max(1000, Math.min(IDLE_MS, ...waits)),
    );
  };

  return {
    /** What the watcher is told: the last goal, and where he wants to hear of one. */
    answer: () => ({ notice, choice: { alerts: plan?.alerts, except: plan?.except, on: on() } }),
    heard: () => {
      heard = Date.now();
    },
    id: () => notice?.id || 0,
    look,
    stop() {
      stopped = true;
      next();
    },
    /** True when it was a plan. */
    take(value: unknown) {
      if (!isPlan(value)) {
        return false;
      }
      plan = value;
      next();
      return true;
    },
  };
};
