const APP_CARD_SIZES = {
  tiny: { home: 8, apps: 9 },
  verySmall: { home: 7, apps: 8 },
  small: { home: 6, apps: 7 },
  medium: { home: 5, apps: 6 },
  large: { home: 4, apps: 5 },
  veryLarge: { home: 3, apps: 4 },
} as const;

const sizes = Object.values(APP_CARD_SIZES);

// The saved preference identifies a size by its Home column count.
export const getAppGridColumns = (homeColumns: number, page: "home" | "apps") => {
  const size = sizes.find((size) => size.home === homeColumns) ?? APP_CARD_SIZES.veryLarge;
  return size[page];
};
