const NAME = "sdu-adhan";
const STORE = "sounds";

const answerOf = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error ?? new Error("Adhan shelf")));
  });

const openShelf = () => {
  const request = window.indexedDB.open(NAME, 1);
  request.addEventListener("upgradeneeded", () => request.result.createObjectStore(STORE));
  return answerOf(request);
};

/** The recordings this TV keeps, so that the call does not wait for the network when the prayer begins. */
export const readAdhan = async (url: string): Promise<Blob | undefined> => {
  try {
    const shelf = await openShelf();
    try {
      const found = await answerOf(shelf.transaction(STORE).objectStore(STORE).get(url) as IDBRequest<unknown>);
      return found instanceof Blob ? found : undefined;
    } finally {
      shelf.close();
    }
  } catch {
    return undefined;
  }
};

/** Fetches what is missing and gives up what is no longer wanted; false when one could not be fetched. */
export const keepAdhans = async (urls: readonly string[]): Promise<boolean> => {
  try {
    const missing: string[] = [];
    for (const url of urls) {
      if (!(await readAdhan(url))) {
        missing.push(url);
      }
    }
    const fetched: [string, Blob][] = [];
    for (const url of missing) {
      const reply = await fetch(url);
      const blob = await reply.blob();
      if (!reply.ok || blob.size < 100_000) {
        throw new Error("Adhan " + reply.status);
      }
      fetched.push([url, new Blob([blob], { type: "audio/mpeg" })]);
    }
    const shelf = await openShelf();
    try {
      const store = shelf.transaction(STORE, "readwrite").objectStore(STORE);
      for (const [url, blob] of fetched) {
        await answerOf(store.put(blob, url));
      }
      const kept = await answerOf(store.getAllKeys());
      kept.filter((key) => typeof key === "string" && !urls.includes(key)).forEach((key) => store.delete(key));
    } finally {
      shelf.close();
    }
    return true;
  } catch (error) {
    console.warn("Adhan", error);
    return false;
  }
};
