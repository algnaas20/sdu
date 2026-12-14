const assert = require("node:assert/strict");
const test = require("node:test");
const { spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { crc32 } = require("node:zlib");

const { loadTypeScript } = require("./helpers/load_typescript.cjs");

// The in-place install job of launcher/src/platform/tizen/saduUpdate.ts, run for real under sh against a scratch
// app folder. TV-only commands (chsmack, app_launcher, ps, df) are stubbed.
const { installBody } = loadTypeScript("launcher/src/platform/tizen/saduUpdate.ts");

const SH = [process.env.SDU_TEST_SH, "sh", "C:/Program Files/Git/usr/bin/sh.exe"].find(
  (candidate) =>
    candidate && spawnSync(candidate, ["-c", "unzip -v >/dev/null && sha256sum --version >/dev/null"]).status === 0,
);
const skip = SH ? false : "needs sh, unzip and sha256sum (Git for Windows or a Unix shell)";

// A minimal zip (stored, no compression), so the test needs no zip library.
const zip = (files) => {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const nameBytes = Buffer.from(name);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(0x0314, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    entry.writeUInt32LE(offset, 42);
    parts.push(local, nameBytes, data);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const size = central.reduce((total, part) => total + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
};

const sha = (text) => createHash("sha256").update(text).digest("hex");

const release = (files, extra = {}) =>
  zip({
    ...files,
    "sdu-files.sha256": Object.entries(files)
      .map(([name, text]) => sha(text) + "  " + name + "\n")
      .join(""),
    ...extra,
  });

const OLD = { "config.xml": "<widget/>", "index.html": "old", "js/app.js": "old js" };
const NEW = { "config.xml": "<widget/>", "index.html": "new", "js/app.js": "new js" };

const STUBS = {
  chsmack: '[ "$1" = -a ] && exit 0; for f; do printf \'%s access="User::Pkg::DclHome001::RO"\\n\' "$f"; done',
  app_launcher:
    'echo "$*" >> "$LOG"; [ "$1" = -s ] && [ "$2" = DclHome001.Home ] && [ -n "$CONFIRM" ] && printf %s "$CONFIRM" > "$UPD/alive"; exit 0',
  ps: "echo DclHome001.Watcher",
  df: "printf 'Filesystem 1K-blocks Used Available\\nx 1 1 99999999 1%% /\\n'",
  sleep: "exit 0",
  sync: "exit 0",
};

const run = (pkg, confirm) => {
  const root = mkdtempSync(join(tmpdir(), "sdu-install-"));
  try {
    const bin = join(root, "bin");
    const upd = join(root, "update");
    const wgt = join(root, "app", "res", "wgt");
    for (const dir of [bin, upd, join(wgt, "js")]) {
      mkdirSync(dir, { recursive: true });
    }
    for (const [name, text] of Object.entries(OLD)) {
      writeFileSync(join(wgt, name), text);
    }
    writeFileSync(join(wgt, "author-signature.xml"), "sig");
    for (const [name, body] of Object.entries(STUBS)) {
      writeFileSync(join(bin, name), "#!/bin/sh\n" + body + "\n", { mode: 0o755 });
    }
    writeFileSync(join(upd, "sdu-1.2.3.wgt"), pkg);
    const script = [
      'export PATH="$BIN:/usr/bin:/bin:$PATH"',
      'cd "$UPD"; D=.; V=1.2.3',
      "st() { printf '%s %s' \"$1\" \"$2\" > \"$D/status\"; }",
      installBody("$ROOT/app"),
    ].join("\n");
    const env = { ...process.env, BIN: bin, UPD: upd, ROOT: root, LOG: join(root, "launch.log"), CONFIRM: confirm };
    const result = spawnSync(SH, ["-c", script], { env, encoding: "utf8" });
    assert.equal(result.error, undefined);
    const read = (name) => (existsSync(join(wgt, name)) ? readFileSync(join(wgt, name), "utf8") : null);
    return {
      status: readFileSync(join(upd, "status"), "utf8"),
      index: read("index.html"),
      js: read("js/app.js"),
      signature: read("author-signature.xml"),
      manifest: read("sdu-files.sha256"),
      packageKept: existsSync(join(upd, "sdu-1.2.3.wgt")),
      previous: existsSync(join(root, "app", "res", ".sdu-prev", "index.html")),
      scratch: existsSync(join(root, "app", "res", ".sdu-new")),
      launches: existsSync(join(root, "launch.log")) ? readFileSync(join(root, "launch.log"), "utf8") : "",
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

test("a good release swaps in and is kept once the new Home confirms", { skip }, () => {
  const result = run(release(NEW), "1.2.3");
  assert.equal(result.status, "installed ");
  assert.deepEqual([result.index, result.js, result.signature, result.manifest], ["new", "new js", "sig", null]);
  assert.equal(result.previous, true);
  assert.equal(result.scratch, false);
  assert.equal(result.packageKept, false);
  assert.match(result.launches, /-s DclHome001\.Home/);
});

test("no word from the new Home puts the old files back", { skip }, () => {
  const result = run(release(NEW), "");
  assert.equal(result.status, "failed rollback");
  assert.deepEqual([result.index, result.js, result.signature], ["old", "old js", "sig"]);
  assert.equal(result.packageKept, true);
  assert.equal(result.scratch, false);
});

test("a tampered file, an unlisted file or a path outside the app is refused before anything changes", { skip }, () => {
  const bad = [
    zip({
      ...NEW,
      "sdu-files.sha256":
        sha("other") + "  index.html\n" + sha("<widget/>") + "  config.xml\n" + sha("new js") + "  js/app.js\n",
    }),
    release(NEW, { "extra.js": "x" }),
    // One file listed twice and another left out: the count matches, the names do not.
    zip({
      ...NEW,
      "extra.js": "x",
      "sdu-files.sha256":
        sha("new") + "  index.html\n" + sha("new") + "  index.html\n" + sha("<widget/>") + "  config.xml\n" + sha("new js") + "  js/app.js\n",
    }),
    release({ ...NEW, "../escape.txt": "x" }),
    zip(NEW),
  ];
  for (const pkg of bad) {
    const result = run(pkg, "1.2.3");
    assert.equal(result.status, "failed check");
    assert.deepEqual([result.index, result.js], ["old", "old js"]);
    assert.equal(result.scratch, false);
    assert.equal(result.launches, "");
  }
});

test("a release that changes config.xml needs the PC and leaves the app alone", { skip }, () => {
  const result = run(release({ ...NEW, "config.xml": "<widget privilege='x'/>" }), "1.2.3");
  assert.equal(result.status, "failed pc");
  assert.equal(result.index, "old");
  assert.equal(result.launches, "");
});
