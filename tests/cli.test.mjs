import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, "cli.mjs");
const FIXTURES = path.join(ROOT, "tests", "fixtures");

function run(target, extraArgs = []) {
  return spawnSync(
    process.execPath,
    [
      CLI,
      "--source",
      path.join(FIXTURES, "en.json"),
      "--target",
      path.join(FIXTURES, target),
      ...extraArgs
    ],
    { encoding: "utf8" }
  );
}

test("CLI accepts a clean locale pair", () => {
  const result = run("zh-CN-clean.json");
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Score: 100\/100/);
});

test("CLI fails on broken placeholders and empty values", () => {
  const result = run("zh-CN-broken.json");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Placeholder mismatch/);
  assert.match(result.stdout, /Empty translation/);
  assert.match(result.stdout, /::error/);
});

test("CLI can allow warnings without allowing errors", () => {
  const result = run("zh-CN-broken.json", ["--fail-on-warnings", "false"]);
  assert.equal(result.status, 1);
});

test("CLI reports warnings without blocking by default", () => {
  const result = run("zh-CN-warning.json");
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Value appears untranslated/);
  assert.match(result.stdout, /::warning/);
});

test("CLI checks multiple comma-separated target locales", () => {
  const result = spawnSync(
    process.execPath,
    [
      CLI,
      "--source",
      path.join(FIXTURES, "en.json"),
      "--target",
      [
        path.join(FIXTURES, "zh-CN-clean.json"),
        path.join(FIXTURES, "zh-CN-broken.json")
      ].join(",")
    ],
    { encoding: "utf8" }
  );
  assert.equal(result.status, 1);
  assert.match(result.stdout, /multi-locale report/);
  assert.match(result.stdout, /zh-CN-clean\.json/);
  assert.match(result.stdout, /zh-CN-broken\.json/);
});

test("CLI rejects unknown options and invalid warning flags", () => {
  const unknown = run("zh-CN-clean.json", ["--targets", "typo.json"]);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /Unknown option: --targets/);

  const invalidBoolean = run("zh-CN-clean.json", [
    "--fail-on-warnings",
    "yes"
  ]);
  assert.equal(invalidBoolean.status, 2);
  assert.match(invalidBoolean.stderr, /must be either true or false/);
});

test("CLI prints its package version", () => {
  const result = spawnSync(process.execPath, [CLI, "--version"], {
    encoding: "utf8"
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^\d+\.\d+\.\d+\s*$/);
});
