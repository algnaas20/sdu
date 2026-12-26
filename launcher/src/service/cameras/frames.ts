const START = Buffer.from([0, 0, 0, 1]);
/** Larger than any picture of an 8-megapixel camera; what is longer is broken. */
const MOST = 4 * 1024 * 1024;

export interface Picture {
  readonly data: Buffer;
  readonly key: boolean;
  readonly timeUs: number;
}

/** The parameter sets of an SDP "a=fmtp" line, each behind a start code. */
export const setupOf = (hevc: boolean, fmtp: string) => {
  const names = hevc ? ["sprop-vps", "sprop-sps", "sprop-pps"] : ["sprop-parameter-sets"];
  return Buffer.concat(
    names.reduce<Buffer[]>((all, name) => {
      const value = new RegExp(name + "=([^;\\s]+)", "i").exec(fmtp)?.[1] || "";
      value.split(",").forEach((one) => {
        const set = Buffer.from(one, "base64");
        if (set.length) {
          all.push(START, set);
        }
      });
      return all;
    }, []),
  );
};

/**
 * Puts the pieces a recorder sends (RTP) together to whole pictures, each piece behind a start code: H.264 (RFC 6184) and
 * H.265 (RFC 7798). The same work as android/.../CamFrames.java.
 */
export const createFrames = (hevc: boolean, setup: Buffer, take: (picture: Picture) => void) => {
  let parts: Buffer[] = [];
  let size = 0;
  let time = -1;
  let firstTime = -1;
  let turns = 0;
  let sequence = -1;
  let key = false;
  let ownSetup = false;
  let broken = false;
  let started = false;

  const add = (data: Buffer) => {
    if (size + data.length > MOST) {
      broken = true;
      return;
    }
    parts.push(data);
    size += data.length;
  };
  const begin = (type: number) => {
    key = key || (hevc ? type >= 16 && type <= 21 : type === 5);
    ownSetup = ownSetup || (hevc ? type === 33 : type === 7);
    add(START);
  };
  const unit = (data: Buffer, type: number) => {
    begin(type);
    add(data);
  };
  const finish = () => {
    if (!size) {
      return;
    }
    if (!broken && (started || (key && (ownSetup || setup.length > 0)))) {
      const full = turns * 4294967296 + time;
      firstTime = firstTime < 0 ? full : firstTime;
      take({
        data: Buffer.concat(key && !ownSetup ? [setup, ...parts] : parts),
        key,
        timeUs: Math.round(((full - firstTime) * 100) / 9),
      });
      started = true;
    } else {
      // Wait for the next picture that stands on its own.
      started = false;
    }
    broken = false;
    key = false;
    ownSetup = false;
    parts = [];
    size = 0;
  };
  const together = (data: Buffer, from: number, typeOf: (first: number) => number) => {
    let at = from;
    while (at + 2 < data.length) {
      const length = data.readUInt16BE(at);
      at += 2;
      if (!length || at + length > data.length) {
        broken = true;
        return;
      }
      unit(data.slice(at, at + length), typeOf(data[at]));
      at += length;
    }
  };
  const hevcType = (first: number) => (first >> 1) & 63;
  const avcType = (first: number) => first & 31;

  /** One RTP packet. */
  return (packet: Buffer) => {
    if (packet.length < 13 || (packet[0] & 0xc0) !== 0x80) {
      return;
    }
    let head = 12 + (packet[0] & 15) * 4;
    const end = packet[0] & 0x20 ? packet.length - packet[packet.length - 1] : packet.length;
    if (packet[0] & 0x10 && head + 4 <= end) {
      head += 4 + 4 * packet.readUInt16BE(head + 2);
    }
    if (head + 2 >= end) {
      return;
    }
    const number = packet.readUInt16BE(2);
    broken = broken || (sequence >= 0 && number !== ((sequence + 1) & 0xffff));
    sequence = number;
    const now = packet.readUInt32BE(4);
    if (time >= 0 && now !== time) {
      finish();
    }
    turns += time >= 0 && now < time && time - now > 0x80000000 ? 1 : 0;
    time = now;
    const data = packet.slice(head, end);
    const type = hevc ? hevcType(data[0]) : avcType(data[0]);
    if (type === (hevc ? 48 : 24)) {
      together(data, hevc ? 2 : 1, hevc ? hevcType : avcType);
    } else if (type === (hevc ? 49 : 28)) {
      const at = hevc ? 2 : 1;
      const inner = data[at] & (hevc ? 63 : 31);
      if (data[at] & 0x80) {
        unit(Buffer.from(hevc ? [(data[0] & 0x81) | (inner << 1), data[1]] : [(data[0] & 0xe0) | inner]), inner);
      }
      add(data.slice(at + 1));
    } else {
      unit(data, type);
    }
    if (packet[1] & 0x80) {
      finish();
    }
  };
};
