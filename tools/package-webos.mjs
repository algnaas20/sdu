// Makes the file an LG TV installs (.ipk) out of `dist/launcher-webos`. Same shape as LG's own `ares-package`
// (@webos-tools/cli 3.2.6, lib/package.js): an `ar` archive of debian-binary, control.tar.gz and data.tar.gz.
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = fileURLToPath(new URL("../", import.meta.url));
const built = path.join(root, "dist/launcher-webos");
const own = path.join(root, "webos");

// The page needs none of these on an LG: Samsung's manifest and background service, and what only names the package there.
const LEFT_OUT = new Set([
  "AGENTS.md",
  "CHANGELOG.md",
  "config.xml",
  "icon.png",
  "node_modules",
  "release.json",
  "service",
  "version.txt",
]);
const SAMSUNG_SCRIPT = /^[ \t]*<script src="\$WEBAPIS\/webapis\/webapis\.js"><\/script>\r?\n/m;
const BLOCK = 512;
const DIRECTORY = 0o755;
const FILE = 0o644;

const version = (await readFile(path.join(root, "launcher/src/shared/sduVersion.ts"), "utf8")).match(
  /SDU_VERSION = "([0-9.]+)"/,
)[1];
const appinfo = { ...JSON.parse(await readFile(path.join(own, "appinfo.json"), "utf8")), version };
if (!/^[a-z0-9.+-]+$/.test(appinfo.id) || !/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error("LG refuses this id or version: " + appinfo.id + " " + version);
}

const files = new Map();
const collect = async (directory, target, skip = new Set()) => {
  for (const item of (await readdir(directory, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (skip.has(item.name)) continue;
    const from = path.join(directory, item.name);
    const to = target + item.name;
    if (item.isDirectory()) await collect(from, to + "/");
    else files.set(to, await readFile(from));
  }
};
const app = "usr/palm/applications/" + appinfo.id + "/";
await collect(built, app, LEFT_OUT);
await collect(own, app, new Set(["appinfo.json"]));
const page = files.get(app + "index.html").toString("utf8");
if (!SAMSUNG_SCRIPT.test(page)) {
  throw new Error("index.html no longer loads Samsung's script the way this file takes it out.");
}
files.set(app + "index.html", Buffer.from(page.replace(SAMSUNG_SCRIPT, "")));
files.set(app + "appinfo.json", Buffer.from(JSON.stringify(appinfo, null, 2) + "\n"));
files.set(
  "usr/palm/packages/" + appinfo.id + "/packageinfo.json",
  Buffer.from(JSON.stringify({ id: appinfo.id, version, app: appinfo.id }, null, 2) + "\n"),
);
for (const name of [appinfo.main, appinfo.icon, appinfo.largeIcon, appinfo.splashBackground]) {
  if (name && !files.has(app + name)) throw new Error("appinfo.json names a file that is not there: " + name);
}

const header = (name, size, mode, type) => {
  const block = Buffer.alloc(BLOCK);
  if (!/^[\x20-\x7e]+$/.test(name)) throw new Error("LG takes only Latin file names: " + name);
  let prefix = "";
  let rest = name;
  if (rest.length > 100) {
    const cut = name.lastIndexOf("/", 155);
    prefix = name.slice(0, cut);
    rest = name.slice(cut + 1);
    if (rest.length > 100) throw new Error("Too long a path for a tar: " + name);
  }
  const octal = (value, offset, length) => block.write(value.toString(8).padStart(length - 1, "0") + "\0", offset);
  block.write(rest, 0);
  octal(mode, 100, 8);
  octal(0, 108, 8);
  octal(0, 116, 8);
  octal(size, 124, 12);
  octal(0, 136, 12);
  block.fill(" ", 148, 156);
  block.write(type, 156);
  block.write("ustar\0" + "00", 257);
  block.write(prefix, 345);
  block.write(
    block
      .reduce((sum, byte) => sum + byte, 0)
      .toString(8)
      .padStart(6, "0") + "\0 ",
    148,
  );
  return block;
};
const tarball = (entries) => {
  const parts = [];
  const made = new Set();
  for (const [name, content] of entries) {
    const steps = name.split("/").slice(0, -1);
    steps.forEach((_, index) => {
      const directory = steps.slice(0, index + 1).join("/") + "/";
      if (!made.has(directory)) {
        made.add(directory);
        parts.push(header(directory, 0, DIRECTORY, "5"));
      }
    });
    parts.push(
      header(name, content.length, FILE, "0"),
      content,
      Buffer.alloc((BLOCK - (content.length % BLOCK)) % BLOCK),
    );
  }
  parts.push(Buffer.alloc(BLOCK * 2));
  return gzipSync(Buffer.concat(parts), { level: 9 });
};
const installed = [...files.values()].reduce((sum, content) => sum + content.length, 0);
const control = Buffer.from(
  [
    "Package: " + appinfo.id,
    "Version: " + version,
    "Section: misc",
    "Priority: optional",
    "Architecture: all",
    "Installed-Size: " + installed,
    "Maintainer: N/A <nobody@example.com>",
    "Description: This is a webOS application.",
    "webOS-Package-Format-Version: 2",
    "webOS-Packager-Version: x.y.x",
    "",
  ].join("\n"),
);
const member = (name, content) =>
  Buffer.concat([
    Buffer.from(
      name.padEnd(16) +
        "0".padEnd(12) +
        "0".padEnd(6) +
        "0".padEnd(6) +
        "100644".padEnd(8) +
        String(content.length).padEnd(10) +
        "`\n",
    ),
    content,
    Buffer.from(content.length % 2 ? "\n" : ""),
  ]);
const ipk = Buffer.concat([
  Buffer.from("!<arch>\n"),
  member("debian-binary", Buffer.from("2.0\n")),
  member("control.tar.gz", tarball([["control", control]])),
  member("data.tar.gz", tarball(files)),
]);

const output = path.join(root, "dist/webos");
await mkdir(output, { recursive: true });
const name = "sdu-lg-" + version + ".ipk";
await writeFile(path.join(output, name), ipk);
await writeFile(
  path.join(output, name + ".sha256"),
  createHash("sha256").update(ipk).digest("hex") + "  " + name + "\n",
);
console.log(`Built dist/webos/${name}: ${files.size} files, ${ipk.length} bytes.`);
