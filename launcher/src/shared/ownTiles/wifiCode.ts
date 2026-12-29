/** What a phone's camera reads as "join this network" (the format every phone knows). */
export const wifiCode = (name: string, password: string) => {
  const kept = (text: string) => text.replace(/[\\;,":]/g, "\\$&");
  return password
    ? "WIFI:T:WPA;S:" + kept(name) + ";P:" + kept(password) + ";;"
    : "WIFI:T:nopass;S:" + kept(name) + ";;";
};
