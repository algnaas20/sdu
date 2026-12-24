const assert = require("node:assert/strict");
const test = require("node:test");
const { spawnSync } = require("node:child_process");
const { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

const { loadTypeScript } = require("./helpers/load_typescript.cjs");

// The keyboard repair of launcher/src/platform/tizen/saduKeyboard.ts, run for real under sh against scratch files.
const { keyboardRepairScript } = loadTypeScript("launcher/src/platform/tizen/saduKeyboard.ts");
const SH = [process.env.SDU_TEST_SH, "sh", "C:/Program Files/Git/usr/bin/sh.exe"].find(
  (candidate) => candidate && spawnSync(candidate, ["-c", "base64 --version >/dev/null"]).status === 0,
);
const skip = SH ? false : "needs sh and base64 (Git for Windows or a Unix shell)";
const KEYBOARD = "com.samsung.tv.sboard-app";
const SQL = `BEGIN IMMEDIATE; UPDATE package_app_info SET app_disable='true' WHERE app_id IN ('com.samsung.tv.adagent-service','${KEYBOARD}','org.tizen.art-app'); COMMIT;`;
const APPLY = `#!/bin/sh
set -eu
if printf '%s\\n' "$running_apps" | awk -v app='${KEYBOARD}' '$1==app {found=1} END {exit !found}'; then
  pkgcmd -D -t app -n ${KEYBOARD} --global
fi
printf %s '${Buffer.from(SQL).toString("base64")}' | base64 -d > /opt/usr/share/sadu-home/step.sql
app_launcher -k ${KEYBOARD} >/dev/null 2>&1 || true
app_launcher -k org.tizen.art-app >/dev/null 2>&1 || true
`;

const run = ({ disabled, named = KEYBOARD, broken, locked }) => {
  const root = mkdtempSync(join(tmpdir(), "sdu-keyboard-"));
  const unix = root.replace(/\\/g, "/");
  const bin = join(root, "bin");
  mkdirSync(bin);
  const stub = (name, body) => {
    writeFileSync(join(bin, name), "#!/bin/sh\n" + body + "\n");
    chmodSync(join(bin, name), 0o755);
  };
  writeFileSync(join(root, "state"), String(disabled));
  stub("vconftool", `echo "db/isf/input_keyboard_uuid, value = ${named} (String)"`);
  stub("sqlite3", `case "$*" in *UPDATE*) echo false > "${unix}/state";; *) cat "${unix}/state";; esac`);
  if (locked) {
    stub("sqlite3", `case "$*" in *UPDATE*) exit 5;; *) cat "${unix}/state";; esac`);
  }
  if (broken) {
    stub(broken, "exit 1");
  }
  stub("pkgcmd", `echo "pkgcmd $*" >> "${unix}/log"`);
  stub("systemctl", `echo "systemctl $*" >> "${unix}/log"`);
  writeFileSync(join(root, "apply-step.sh"), APPLY);
  writeFileSync(join(root, "apply-other.sh"), "#!/bin/sh\necho other\n");
  const script = keyboardRepairScript({ database: unix + "/db", done: unix + "/done", home: unix, recheck: 0 });
  const result = spawnSync(SH, ["-c", `PATH="$(cd '${unix}/bin' && pwd):$PATH"\n` + script], { encoding: "utf8" });
  const read = (name) => (existsSync(join(root, name)) ? readFileSync(join(root, name), "utf8") : "");
  const out = {
    error: result.stderr,
    script: read("apply-step.sh"),
    other: read("apply-other.sh"),
    state: read("state").trim(),
    log: read("log"),
    done: existsSync(join(root, "done")),
  };
  rmSync(root, { recursive: true, force: true });
  return out;
};

test("the keyboard comes back and the boot script no longer turns it off", { skip }, () => {
  const out = run({ disabled: true });
  assert.equal(out.error, "");
  assert.equal(out.state, "false");
  assert.match(out.log, /pkgcmd -A -t app -n com\.samsung\.tv\.sboard-app --global\nsystemctl restart scim\.service/);
  assert.ok(!out.script.includes(KEYBOARD));
  const sql = Buffer.from(/printf %s '([^']+)'/.exec(out.script)[1], "base64").toString();
  assert.equal(sql, SQL.replace(KEYBOARD, "sadu.none"));
  assert.ok(out.script.includes("app_launcher -k org.tizen.art-app"));
  assert.equal(out.script.split("\n").length, APPLY.split("\n").length);
  assert.equal(out.other, "#!/bin/sh\necho other\n");
  assert.equal(out.done, true);
});

test("a TV whose keyboard works is left alone, and another maker's keyboard too", { skip }, () => {
  const fine = run({ disabled: false });
  assert.equal(fine.log, "");
  assert.equal(fine.done, true);
  const other = run({ disabled: true, named: "ise-default" });
  assert.equal(other.log, "");
  assert.equal(other.script, APPLY);
  assert.equal(other.state, "true");
});

test("a tool that fails costs no boot script, and a locked database no restart at every return Home", { skip }, () => {
  for (const broken of ["sed", "base64", "wc"]) {
    assert.equal(run({ disabled: true, broken }).script, APPLY, broken);
  }
  const locked = run({ disabled: true, locked: true });
  assert.ok(!locked.log.includes("systemctl"));
  assert.equal(locked.done, true);
});
