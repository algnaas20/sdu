import type { PhonePair } from "./cameras";

/**
 * What stands in the code on a Hikvision's sticker, line by line: whose it is, its number, the word that opens it, its
 * model. The app reads the number and the word out of it; with an empty line for the word it asks for it.
 */
export const phoneCode = ({ code = "", model }: PhonePair, serial: string) =>
  ["www.hik-connect.com", serial, code, model].join("\n");
