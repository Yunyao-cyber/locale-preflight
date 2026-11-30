import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeLocales,
  buildMarkdownReport,
  extractPlaceholders,
  flattenObject,
  parseLocale
} from "../scanner.js";

const source = {
  app: {
    title: "Welcome",
    greeting: "Hello, {name}",
    count: "You have {count} items",
    empty: "",
    copied: "Copied",
    missingKey: "This key never reached the target"
  }
};

const target = {
  app: {
    title: "Bienvenue",
    greeting: "Bonjour, {user}",
    count: "Vous avez {count} éléments",
    empty: "",
    copied: "Copied",
    extra: "Extra"
  }
};

test("flattens nested objects and arrays", () => {
  const result = flattenObject({ a: { b: "value" }, list: ["one", "two"] });
  assert.deepEqual(result, {
    "a.b": "value",
    "list[0]": "one",
    "list[1]": "two"
  });
});

test("rejects invalid JSON root", () => {
  assert.throws(() => parseLocale("[]", "target"), /root value must be a JSON object/);
  assert.throws(() => parseLocale("{", "source"), /source:/);
});

test("rejects excessively deep nesting", () => {
  let nested = "value";
  for (let index = 0; index < 55; index += 1) {
    nested = { child: nested };
  }
  assert.throws(() => flattenObject(nested), /deeper than 50 levels/);
});

test("extracts supported placeholder formats", () => {
  assert.deepEqual(
    extractPlaceholders("Hi {{ name }}, %s, %d, %1$s, %(user)s, {count}"),
    ["%(user)s", "%1$s", "%d", "%s", "{count}", "{{name}}"]
  );
});

test("detects key, placeholder, empty, extra, and identical issues", () => {
  const result = analyzeLocales(source, target);
  assert.ok(result.score < 100);
  assert.equal(result.counts.missing, 1);
  assert.equal(result.counts.placeholders, 1);
  assert.equal(result.counts.empty, 1);
  assert.equal(result.counts.other, 2);
  assert.equal(result.summary.sourceKeys, 6);
  assert.equal(result.summary.targetKeys, 6);
  assert.notEqual(result.grade, "Ready to ship");
});

test("clean locale files receive a perfect score", () => {
  const result = analyzeLocales(
    { hello: "Hello" },
    { hello: "Bonjour" }
  );
  assert.equal(result.score, 100);
  assert.equal(result.issues.length, 0);
});

test("markdown report includes privacy statement and issue keys", () => {
  const result = analyzeLocales(source, target);
  const report = buildMarkdownReport({
    sourceName: "en.json",
    targetName: "fr.json",
    result,
    generatedAt: "2026-11-30T00:00:00.000Z"
  });
  assert.match(report, /L10n Guard report/);
  assert.match(report, /app\.greeting/);
  assert.match(report, /No locale files were uploaded/);
});
