import { expect, test } from "vitest";

import {
  assetUrl,
  confirmCommand,
  detached,
  fetchScript,
  inline,
  installScript,
  parseStatus,
  statusCommand,
} from "./saduUpdate";

const SHA = "0123456789abcdef".repeat(4);

test("builds the download from the SDU repository and refuses anything but a version and a sha256", () => {
  expect(assetUrl("1.2.3")).toBe("https://github.com/algnaas20/sdu/releases/download/v1.2.3/sdu-1.2.3.wgt");
  for (const version of ["1.2", "1.2.3; reboot", "01.2.3", "1.2.3-rc1", "$(id)", ""]) {
    expect(() => fetchScript(version, SHA)).toThrow();
    expect(() => installScript(version)).toThrow();
    expect(() => confirmCommand(version)).toThrow();
  }
  for (const sha of ["abc", SHA.toUpperCase(), SHA + "0", "x".repeat(64), SHA.slice(1) + "'"]) {
    expect(() => fetchScript("1.2.3", sha)).toThrow();
  }
  expect(() => fetchScript("1.2.3", "")).not.toThrow();
});

test("downloads over https only, within a size cap, and keeps the package only when its sha256 matches", () => {
  const script = fetchScript("1.2.3", SHA);
  expect(script).toContain("--proto =https --proto-redir =https");
  expect(script).toContain("--max-filesize 62914560");
  expect(script).toContain("nice -n 19");
  expect(script).toContain("S=" + SHA);
  const verify = script.indexOf("sha256sum");
  expect(verify).toBeGreaterThan(script.indexOf("--max-filesize 62914560"));
  expect(verify).toBeLessThan(script.indexOf('mv "$D/sdu-$V.part" "$D/sdu-$V.wgt"'));
  expect(script.indexOf("st ready")).toBeGreaterThan(verify);
  // Without a digest from GitHub the release's .sha256 file is read first.
  expect(fetchScript("1.2.3", "")).toContain("sdu-1.2.3.wgt.sha256");
});

test("installs in place without pkgcmd or a certificate, checks before it swaps and waits for the new Home", () => {
  const script = installScript("1.2.3");
  expect(script).not.toMatch(/pkgcmd|dotnet|SaduSign|cert/);
  const at = (text: string) => {
    const index = script.indexOf(text);
    expect(index, text).toBeGreaterThan(-1);
    return index;
  };
  const names = at("unzip -Z1");
  const unpack = at('nice -n 19 unzip -q -o "$D/sdu-$V.wgt" -d "$N"');
  const verify = at('sha256sum -c --status "$M"');
  const config = at("fail pc");
  const label = at("chsmack -a");
  const swap = at('mv "$W" "$P" || fail swap');
  const confirm = at('"$(cat "$D/alive" 2>/dev/null)" != "$V"');
  expect(names).toBeLessThan(unpack);
  expect(unpack).toBeLessThan(verify);
  expect(verify).toBeLessThan(config);
  expect(config).toBeLessThan(label);
  expect(label).toBeLessThan(swap);
  expect(swap).toBeLessThan(confirm);
  expect(at("st failed rollback")).toBeGreaterThan(confirm);
  expect(script).toContain("/opt/usr/apps/DclHome001/res");
  expect(script).toContain('mkdir "$D/lock" 2>/dev/null || exit 0');
  expect(script.startsWith("umask 077\n")).toBe(true);
  expect(fetchScript("1.2.3", SHA).startsWith("umask 077\n")).toBe(true);
});

test("the start confirmation is written only into the checked root folder", () => {
  const lines = confirmCommand("1.2.3").split("\n");
  expect(lines[0]).toBe("umask 077");
  expect(lines[1]).toBe("[ ! -L /opt/usr/share/sadu-home/update ] || exit 0");
  expect(lines[2]).toBe('cd /opt/usr/share/sadu-home/update 2>/dev/null && [ "$(stat -c %u:%a .)" = 0:755 ] || exit 0');
  expect(lines.pop()).toBe('printf %s 1.2.3 > "$D/alive.tmp" && mv "$D/alive.tmp" "$D/alive"');
});

test("runs detached and carries the script base64-encoded", () => {
  const command = detached("echo 'hi'");
  // A link in place of the folder is refused before chmod could follow it.
  expect(command).toMatch(
    /^\[ ! -L \/opt\/usr\/share\/sadu-home\/update \] && mkdir -p \S+ && chmod 755 \S+ && nohup \/bin\/sh -c /,
  );
  expect(command.endsWith("</dev/null >/dev/null 2>&1 &")).toBe(true);
  const encoded = /printf %s '([^']+)'/.exec(command)?.[1];
  expect(atob(encoded || "")).toBe("echo 'hi'");
});

test("reads the status file and ignores anything else", () => {
  expect(parseStatus("state=ready\nversion=1.2.3\nstage=\npid=5\nboot=x\n")).toEqual({
    state: "ready",
    version: "1.2.3",
    stage: "",
  });
  expect(parseStatus("state=failed\nversion=1.2.3\nstage=rollback")).toMatchObject({
    state: "failed",
    stage: "rollback",
  });
  expect(parseStatus("state=downloading\nversion=1.2.3\nstage=fetch\nlive=1")).toMatchObject({
    state: "downloading",
  });
  expect(parseStatus("")).toBeNull();
  expect(parseStatus("state=odd\nversion=1.2.3")).toBeNull();
  expect(parseStatus("state=ready\nversion=1.2")).toBeNull();
});

test("a job a power cut or reboot ended reads as failed, and its lock is freed", () => {
  // The status file still says downloading/installing, but no live job wrote it in this boot.
  for (const [state, stage] of [
    ["downloading", "stopped"],
    ["installing", "interrupted"],
  ]) {
    expect(parseStatus("state=" + state + "\nversion=1.2.3\nstage=fetch\npid=99\nboot=old")).toEqual({
      state: "failed",
      version: "1.2.3",
      stage,
    });
  }
  expect(statusCommand).toContain("/proc/$P");
  expect(statusCommand).toContain("/proc/sys/kernel/random/boot_id");
  // Only without a live job, and only a lock older than a minute, so a job that just took it keeps it.
  expect(statusCommand).toMatch(/else find \S+ -maxdepth 1 -name lock -type d -mmin \+1 -exec rmdir \{\} \+ /);
  expect(inline(statusCommand)).toMatch(/^\/bin\/sh -c /);
});

test("a job runs only inside a root-owned 755 folder and records its pid and boot", () => {
  for (const script of [fetchScript("1.2.3", SHA), installScript("1.2.3")]) {
    const lines = script.split("\n");
    expect(lines[1]).toBe("[ ! -L /opt/usr/share/sadu-home/update ] || exit 0");
    expect(lines[2]).toBe(
      'cd /opt/usr/share/sadu-home/update 2>/dev/null && [ "$(stat -c %u:%a .)" = 0:755 ] || exit 0',
    );
    expect(lines[3]).toBe("D=.");
    expect(script).toContain("pid=%s\\nboot=%s");
    expect(script).toContain("-mmin +40");
  }
});

// tests/sadu_update_install.test.cjs runs the install job itself under sh against a scratch app folder.
