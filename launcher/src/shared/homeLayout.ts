export type HomeSection = "apps" | "continueWatching" | "inputs";
export type HomeAppArrangement = "grid" | "scroll";

export interface HomeLayoutDefinition {
  readonly appArrangement: HomeAppArrangement | "preference";
  readonly backdropLookup: boolean;
  readonly belowFold: readonly HomeSection[];
  readonly dockInputsWhenSpaceAllows: boolean;
  readonly main: readonly HomeSection[];
  readonly scroll: "offset" | "native";
}

const homeLayouts = {
  standard: {
    appArrangement: "preference",
    backdropLookup: false,
    belowFold: [],
    dockInputsWhenSpaceAllows: true,
    main: ["apps", "continueWatching", "inputs"],
    scroll: "offset",
  },
  cinema: {
    appArrangement: "scroll",
    backdropLookup: true,
    belowFold: ["apps", "inputs"],
    dockInputsWhenSpaceAllows: false,
    main: ["continueWatching"],
    scroll: "native",
  },
} as const satisfies Readonly<Record<string, HomeLayoutDefinition>>;

export type HomeLayoutId = keyof typeof homeLayouts;

export const DEFAULT_HOME_LAYOUT: HomeLayoutId = "standard";
export const HOME_LAYOUT_IDS: readonly HomeLayoutId[] = Object.keys(homeLayouts) as HomeLayoutId[];

export const getHomeLayout = (id: HomeLayoutId): HomeLayoutDefinition => homeLayouts[id];

export const usesHomeAppRail = (settings: { homeAppLayout: HomeAppArrangement; homeLayout: HomeLayoutId }) => {
  const { appArrangement } = getHomeLayout(settings.homeLayout);
  return appArrangement === "scroll" || (appArrangement === "preference" && settings.homeAppLayout === "scroll");
};
