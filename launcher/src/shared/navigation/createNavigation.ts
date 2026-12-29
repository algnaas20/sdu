import type { Store } from "../state/createStore";
import { createStore } from "../state/createStore";

export type Direction = "left" | "right" | "up" | "down";
export interface Navigation extends Store<string | undefined> {
  clear(): void;
  current(): HTMLElement | undefined;
  /** Into the choices of a row, at this one. */
  enter(row: string, key: string): void;
  firstKey(container?: HTMLElement): string | undefined;
  focus(): HTMLElement | undefined;
  /** The choices of a row, as they are read. */
  inside(row: string): HTMLElement[];
  invalidate(): void;
  /** Back onto the row whose choices he was among; false when he was on none. */
  leave(): boolean;
  move(direction: Direction): void;
  register(key: string, node: HTMLElement | null): void;
  reset(key: string): void;
  select(key: string | undefined): void;
  setScope?(element: HTMLElement | null): void;
}
interface Target {
  key: string;
  left: number;
  node: HTMLElement;
}

interface Position {
  readonly column: number;
  readonly row: number;
}
const DIRECTION_OFFSETS = {
  left: { row: 0, column: -1 },
  right: { row: 0, column: 1 },
  up: { row: -1, column: 0 },
  down: { row: 1, column: 0 },
} as const;

/** The stop of a row that holds several choices (ControlGroup). */
export const rowKey = (id: string) => "row:" + id;

const nearestColumn = (targets: readonly Target[], left: number): number =>
  targets.reduce(
    (nearest, target, index) =>
      Math.abs(target.left - left) < Math.abs(targets[nearest].left - left) ? index : nearest,
    0,
  );

// Ref callbacks register controls. Geometry is read only when the layout changes;
// the selected key is observable state, and components render its focus styling.
export const createNavigation = (onFocus: (element: HTMLElement) => void): Navigation => {
  const focused = createStore<string | undefined>(undefined);
  const nodes = new Map<string, HTMLElement>();
  let rows: Target[][] | undefined;
  let scope: HTMLElement | null = null;
  let keys = new Map<string, Position>();
  let position: Position = { row: 0, column: 0 };
  let selected: string | undefined;
  /** The row whose choices are being walked. The choices of all other rows are passed by: a row is one stop. */
  let within: string | undefined;
  const reachable = (node: HTMLElement) =>
    node.dataset.inside === within || (node.dataset.inside === undefined && within === undefined);
  /** A choice stands for its row, from outside. */
  const stopOf = (key: string | undefined) => {
    const inside = key === undefined ? undefined : nodes.get(key)?.dataset.inside;
    return inside === undefined || inside === within ? key : rowKey(inside);
  };
  const getRows = () => {
    if (!rows) {
      // These private layout buffers never change a published snapshot or caller data.
      const measuredRows: Target[][] = [];
      keys = new Map();
      const positions = [...nodes]
        .filter(([, node]) => (!scope || scope.contains(node)) && node.offsetParent !== null && reachable(node))
        .map(([key, node]) => {
          // Top and bottom come from the same measure: while a panel is still scaling in (settings drop out
          // of the gear), screen boxes are small, and mixing them with the full offsetHeight made rows overlap.
          const box = scope ? node.getBoundingClientRect() : undefined;
          const top = box ? box.top : node.offsetTop;
          return {
            key,
            node,
            top,
            bottom: box ? box.bottom : top + node.offsetHeight,
            left: box ? box.left : node.offsetLeft,
          };
        })
        .sort((a, b) => a.top - b.top || a.left - b.left);
      let bottom = -Infinity;
      positions.forEach((target) => {
        if (target.top >= bottom) {
          measuredRows.push([]);
          bottom = target.bottom;
        } else {
          bottom = Math.min(bottom, target.bottom);
        }
        measuredRows[measuredRows.length - 1].push(target);
      });
      measuredRows.forEach((items, rowIndex) => {
        items.sort((a, b) => a.left - b.left);
        items.forEach((target, columnIndex) => keys.set(target.key, { row: rowIndex, column: columnIndex }));
      });
      rows = measuredRows;
    }
    return rows;
  };
  const currentTarget = () => {
    const all = getRows();
    const current = (selected && keys.get(selected)) || position;
    const row = Math.max(0, Math.min(current.row, all.length - 1));
    const column = Math.max(0, Math.min(current.column, (all[row]?.length || 1) - 1));
    position = { row, column };
    return all[row]?.[column];
  };
  const focus = () => {
    const target = currentTarget();
    selected = target?.key;
    focused.set(selected);
    if (target) {
      onFocus(target.node);
    }
    return target?.node;
  };
  return {
    getSnapshot: focused.getSnapshot,
    subscribe: focused.subscribe,
    setScope(element) {
      scope = element;
      rows = undefined;
    },
    register(key, node) {
      if (node) {
        nodes.set(key, node);
      } else {
        nodes.delete(key);
      }
      rows = undefined;
    },
    focus,
    firstKey(container) {
      if (container) {
        for (const row of getRows()) {
          // The first as it is read, which in Arabic is the one furthest to the right.
          const target = row
            .filter((item) => container.contains(item.node))
            .reduce<Target | undefined>(
              (first, item) =>
                first && first.node.compareDocumentPosition(item.node) & Node.DOCUMENT_POSITION_FOLLOWING
                  ? first
                  : item,
              undefined,
            );
          if (target) {
            return target.key;
          }
        }
      }
      return undefined;
    },
    current: () => currentTarget()?.node,
    inside: (row) =>
      [...nodes.values()]
        .filter((node) => node.dataset.inside === row)
        .sort((one, other) => (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)),
    clear: () => focused.set(undefined),
    invalidate: () => {
      rows = undefined;
    },
    select: (key) => {
      const stop = stopOf(key);
      if (within !== undefined && (stop === undefined || nodes.get(stop)?.dataset.inside !== within)) {
        within = undefined;
        rows = undefined;
      }
      selected = stop;
      focused.set(stop);
    },
    enter(row, key) {
      within = row;
      rows = undefined;
      selected = key;
      focused.set(key);
    },
    leave() {
      if (within === undefined) {
        return false;
      }
      selected = rowKey(within);
      within = undefined;
      rows = undefined;
      focused.set(selected);
      return true;
    },
    reset: (key) => {
      within = undefined;
      focused.set(undefined);
      position = { row: 0, column: 0 };
      selected = stopOf(key);
      rows = undefined;
    },
    move: (direction) => {
      const target = currentTarget();
      const offset = DIRECTION_OFFSETS[direction];
      const all = getRows();
      const row = Math.max(0, Math.min(position.row + offset.row, all.length - 1));
      const column =
        offset.row && target && all[row] ? nearestColumn(all[row], target.left) : position.column + offset.column;
      selected = undefined;
      position = { row, column };
      focus();
    },
  };
};
