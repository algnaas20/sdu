const PREFIX = "sadu-camera-";

export const cameraKey = (channel: number) => PREFIX + channel;

/** The camera behind a control of Home; undefined for every other card. */
export const cameraOfKey = (key: string | undefined) => {
  const channel = key?.startsWith(PREFIX) ? Number(key.slice(PREFIX.length)) : 0;
  return Number.isInteger(channel) && channel > 0 ? channel : undefined;
};
