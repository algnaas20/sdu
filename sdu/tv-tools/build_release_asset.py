"""Build the package a GitHub Release of SDU carries, for the TVs that update themselves.

Run after `npm run build`:

    python sdu/tv-tools/build_release_asset.py

It zips dist/launcher (without AGENTS.md and the test cache in node_modules) and the watcher built in
dist/watcher (as sadu-watcher/SaduMotionIdle.dll; the new launcher puts it in place on TVs that already run
the watcher, launcher/src/platform/tizen/saduWatcherUpdate.ts) into
dist/release/sdu-<version>.wgt, writes sdu-<version>.wgt.sha256 next to it, and prints both.
<version> is SDU_VERSION from launcher/src/shared/sduVersion.ts. Attach both files to the release
tagged v<version>.

The package is not signed. The TV checks its sha256, unpacks it and replaces the app's files in place
(launcher/src/platform/tizen/saduUpdate.ts), so no certificate is needed and nobody's certificate,
email or TV id is ever published. Inside the zip, sdu-files.sha256 lists the sha256 of every file;
the TV checks each file against it before it swaps the new files in. A package that holds signature
files is refused, so a signed build cannot be published by mistake.
"""

import hashlib
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUILT = ROOT / "dist" / "launcher"
OUT = ROOT / "dist" / "release"
VERSION_FILE = ROOT / "launcher" / "src" / "shared" / "sduVersion.ts"
VERSION = re.compile(r'SDU_VERSION = "((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))"')
SIGNATURE = re.compile(r"(^|/)(author-signature|signature\d+)\.xml$")
# The same rule the TV applies to every name before it unpacks (saduUpdate.ts).
NAME = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9._/-]*$")
MANIFEST = "sdu-files.sha256"
WATCHER = ROOT / "dist" / "watcher" / "SaduMotionIdle.dll"
WATCHER_NAME = "sadu-watcher/SaduMotionIdle.dll"
SKIPPED_TOP = {"AGENTS.md", "CHANGELOG.md", "node_modules"}
# The weather photo background has no switch in SDU's settings: its 2.5 MB of photos stay out of the package.
SKIPPED_PATHS = ("assets/weather/",)
# A fixed time keeps the package the same byte for byte when the build is the same.
STAMP = (2020, 1, 1, 0, 0, 0)


def entry(name, data):
    info = zipfile.ZipInfo(name, STAMP)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o644 << 16
    return info, data


def main():
    match = VERSION.search(VERSION_FILE.read_text(encoding="utf-8"))
    if not match:
        sys.exit("SDU_VERSION not found in " + str(VERSION_FILE))
    version = match.group(1)
    if not (BUILT / "config.xml").is_file():
        sys.exit("No build in " + str(BUILT) + ": run npm run build first.")
    files = sorted(
        (
            path
            for path in BUILT.rglob("*")
            if path.is_file()
            and path.relative_to(BUILT).parts[0] not in SKIPPED_TOP
            and not path.relative_to(BUILT).as_posix().startswith(SKIPPED_PATHS)
        ),
        key=lambda path: path.relative_to(BUILT).as_posix(),
    )
    if not WATCHER.is_file():
        sys.exit("No watcher in " + str(WATCHER) + ": run dotnet build sdu/watcher/SaduMotionIdle.csproj -c Release -o dist/watcher first.")
    names = [path.relative_to(BUILT).as_posix() for path in files]
    if WATCHER_NAME in names:
        sys.exit("The launcher build must not hold " + WATCHER_NAME)
    names.append(WATCHER_NAME)
    files.append(WATCHER)
    signed = [name for name in names if SIGNATURE.search(name)]
    if signed:
        sys.exit("Refusing a signed build: " + ", ".join(signed))
    bad = [name for name in names if not NAME.match(name) or ".." in name.split("/") or name == MANIFEST]
    if bad:
        sys.exit("Refusing file names the TV would not unpack: " + ", ".join(bad))
    entries = [entry(name, path.read_bytes()) for name, path in zip(names, files)]
    manifest = "".join(hashlib.sha256(data).hexdigest() + "  " + info.filename + "\n" for info, data in entries)
    entries.append(entry(MANIFEST, manifest.encode("ascii")))
    OUT.mkdir(parents=True, exist_ok=True)
    package = OUT / ("sdu-" + version + ".wgt")
    partial = package.with_suffix(".part")
    with zipfile.ZipFile(partial, "w", zipfile.ZIP_DEFLATED) as archive:
        for info, data in entries:
            archive.writestr(info, data)
    partial.replace(package)
    digest = hashlib.sha256(package.read_bytes()).hexdigest()
    checksum = package.with_name(package.name + ".sha256")
    checksum.write_text(digest + "  " + package.name + "\n", encoding="ascii", newline="\n")
    print(package.relative_to(ROOT).as_posix())
    print(checksum.relative_to(ROOT).as_posix())
    print("files " + str(len(names)))
    print("sha256 " + digest)
    print("Attach both files to the GitHub Release tagged v" + version + ".")


if __name__ == "__main__":
    main()
