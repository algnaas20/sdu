const DAY_MS = 86_400_000;
const FROM_MS = 22 * 3_600_000;

/** Whether the quiet hours are on, ten in the evening until the dawn prayer, and when that changes. */
export const calmAt = (now: number, midnightOf: (at: number) => number, fajrOf: (at: number) => number) => {
  const dawn = fajrOf(now);
  if (now < dawn) {
    return { calm: true, until: dawn };
  }
  const evening = midnightOf(now) + FROM_MS;
  return now < evening ? { calm: false, until: evening } : { calm: true, until: fajrOf(now + DAY_MS) };
};
