import * as crypto from "crypto";

const md5 = (text: string) => crypto.createHash("md5").update(text, "utf8").digest("hex");

/** How a recorder checks a password without it being sent (RFC 2617, MD5): for its pictures (RTSP) and its pages (HTTP). */
export interface Digest {
  answer(method: string, uri: string, user: string, password: string): string;
  readonly realm: string;
}

/** From the words of "WWW-Authenticate"; undefined when it wants the password in the open, which it never gets. */
export const readDigest = (header: string | undefined): Digest | undefined => {
  if (!header || !/^\s*digest/i.test(header)) {
    return undefined;
  }
  const parts: Record<string, string> = {};
  const pattern = /(\w+)=(?:"([^"]*)"|([^,\s]*))/g;
  for (let part = pattern.exec(header); part; part = pattern.exec(header)) {
    parts[part[1].toLowerCase()] = part[2] === undefined ? part[3] : part[2];
  }
  const { nonce, opaque, realm = "" } = parts;
  if (!nonce) {
    return undefined;
  }
  const qop = (parts.qop || "").split(",").some((one) => one.trim() === "auth");
  let count = 0;
  return {
    realm,
    answer(method, uri, user, password) {
      const who = md5(user + ":" + realm + ":" + password);
      const what = md5(method + ":" + uri);
      let says = `Digest username="${user}", realm="${realm}", nonce="${nonce}", uri="${uri}"`;
      if (qop) {
        const times = ("0000000" + (++count).toString(16)).slice(-8);
        const own = crypto.randomBytes(8).toString("hex");
        says += `, qop=auth, nc=${times}, cnonce="${own}", response="${md5([who, nonce, times, own, "auth", what].join(":"))}"`;
      } else {
        says += `, response="${md5(who + ":" + nonce + ":" + what)}"`;
      }
      return opaque ? says + `, opaque="${opaque}"` : says;
    },
  };
};

export const isStale = (header: string | undefined) => /stale="?true/i.test(header || "");
