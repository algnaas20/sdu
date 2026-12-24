const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");

const launcher = path.resolve(__dirname, "../launcher");
const css = path.join(launcher, "css");
const page = readFileSync(path.join(launcher, "index.html"), "utf8");
const sources = readdirSync(path.join(launcher, "src"), { recursive: true })
  .filter((file) => /\.(css|tsx?)$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => path.join(launcher, "src", file));
const sheets = readdirSync(css).map((file) => path.join(css, file));
const read = (file) => readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

test("the launcher page links one theme sheet and it applies without a theme attribute", () => {
  assert.deepEqual(
    readdirSync(css).filter((file) => file.startsWith("theme")),
    ["theme.css"],
  );
  assert.match(page, /href="css\/theme\.css"/);
  assert.match(page, /<body>/);
  assert.match(read(path.join(css, "theme.css")), /^\s*body \{/);
});

test("no style or script depends on the stored theme", () => {
  for (const file of [...sheets, ...sources]) assert.doesNotMatch(read(file), /data-theme/, file);
});

// Home's "back to top" offset has never had a value; the button keeps its automatic place.
const NEVER_SET = ["--apps-end-offset"];

test("every custom property read without a fallback has a declaration", () => {
  const text = [...sheets, ...sources].map(read).join("\n");
  const declared = new Set([...text.matchAll(/(--[\w-]+)["']?\s*:/g)].map(([, name]) => name));
  const required = new Set([...text.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name));
  assert.deepEqual(
    [...required].filter((name) => !declared.has(name)),
    NEVER_SET,
  );
});
