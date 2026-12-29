import type { ReadonlyTizenFilesystem } from "./readonlyFilesystem";

const SERVICE = "http://127.0.0.1:47790/cameras/";
/** Written by the service in the folder only this app can read (service/cameras/index.ts). */
const KEY_FILE = "wgt-private/sdu-cameras-key.txt";

const readFile = (files: ReadonlyTizenFilesystem | undefined) =>
  new Promise<string>((resolve) => {
    if (!files) {
      resolve("");
      return;
    }
    try {
      files.resolve(
        KEY_FILE,
        (file) =>
          file.readAsText(
            (text) => resolve(text.trim()),
            () => resolve(""),
            "UTF-8",
          ),
        () => resolve(""),
        "r",
      );
    } catch {
      resolve("");
    }
  });

/** The page's line to SDU's own service on a Samsung, with the key only this app can read. */
export const createServiceLine = ({
  files,
  key: known,
}: {
  files: ReadonlyTizenFilesystem | undefined;
  /** For the preview on a PC. */
  key?: string;
}) => {
  let key = known ?? "";
  const address = (name: string, query: Record<string, number | string> = {}) =>
    SERVICE + name + "?" + new URLSearchParams({ ...query, key }).toString();
  /** False until the key has been read: what is asked before is not answered. */
  const isOpen = () => key !== "";
  /** The service started anew, and with it the key. */
  const forget = () => {
    key = known ?? "";
  };
  const open = async () => {
    key = key || (await readFile(files));
  };
  const send = async (name: string, body: object): Promise<unknown> => {
    await open();
    try {
      const reply = await fetch(address(name), { method: "POST", body: JSON.stringify(body) });
      if (reply.status === 403) {
        forget();
        return undefined;
      }
      return reply.ok ? ((await reply.json()) as unknown) : undefined;
    } catch {
      return undefined;
    }
  };
  return { address, forget, isOpen, open, send };
};
