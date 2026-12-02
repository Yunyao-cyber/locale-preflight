import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeLocales,
  buildMarkdownReport,
  detectLocaleFromFilename,
  extractPlaceholders,
  extractMarkup,
  flattenObject,
  hasBalancedMarkup,
  parseLocale
} from "../scanner.js";

const source = {
  app: {
    title: "Welcome",
    greeting: "Hello, {name}",
    count: "You have {count} items",
    empty: "No results",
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

test("distinguishes literal dotted keys from nested paths", () => {
  assert.deepEqual(
    flattenObject({ auth: { "login.title": "Sign in" } }),
    { "auth.login\\.title": "Sign in" }
  );
  assert.deepEqual(
    flattenObject({ auth: { login: { title: "Sign in" } } }),
    { "auth.login.title": "Sign in" }
  );

  const result = analyzeLocales(
    { auth: { "login.title": "Sign in" } },
    { auth: { login: { title: "Se connecter" } } }
  );
  assert.equal(result.score, 89);
  assert.equal(result.counts.missing, 1);
  assert.equal(result.counts.other, 1);
  assert.notEqual(result.grade, "Ready to ship");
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

test("treats ICU plural branch text as content, not placeholders", () => {
  assert.deepEqual(
    extractPlaceholders("{count, plural, =1 {minute} other {minutes}}"),
    ["{count}"]
  );
  assert.deepEqual(
    extractPlaceholders("{count, plural, one {day} other {days}}"),
    ["{count}"]
  );
});

test("extracts placeholders nested inside ICU branches", () => {
  assert.deepEqual(
    extractPlaceholders(
      "{count, plural, =1 {Moved 1 case to {folder}} other {Moved # cases to {folder}}}{dest, select, sameName {} crossProject { in {projectName}} other {}}"
    ),
    ["{count}", "{dest}", "{folder}", "{projectName}"]
  );
});

test("respects ICU apostrophe quoting", () => {
  assert.deepEqual(
    extractPlaceholders("Use '{name}' literally, then {realName}."),
    ["{realName}"]
  );
  assert.deepEqual(
    extractPlaceholders("L'utilisateur {name} et It''s ready."),
    ["{name}"]
  );
  assert.deepEqual(
    extractPlaceholders(
      "{count, plural, one {'# item for {name}'} other {# items for {name}}}"
    ),
    ["{count}", "{name}"]
  );

  const result = analyzeLocales(
    { help: "Show '{name}' and then {realName}." },
    { help: "Afficher {name} puis {realName}." }
  );
  assert.equal(
    result.issues.filter((issue) => issue.type === "placeholder_mismatch").length,
    1
  );
});

test("detects key, placeholder, empty, extra, and identical issues", () => {
  const result = analyzeLocales(source, target);
  assert.ok(result.score < 100);
  assert.equal(result.counts.missing, 1);
  assert.equal(result.counts.placeholders, 1);
  assert.equal(result.counts.empty, 1);
  assert.equal(result.counts.other, 1);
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

test("does not flag a target as empty when the source is intentionally empty", () => {
  const result = analyzeLocales(
    { separator: "", title: "Title" },
    { separator: "", title: "Titre" }
  );
  assert.equal(result.issues.length, 0);
});

test("only flags high-confidence untranslated phrases", () => {
  const result = analyzeLocales(
    {
      phrase: "Save changes",
      singleWord: "Status",
      placeholderOnly: "{author} — {date}",
      acronym: "PORTFOLIOST / OBSERVABILITY",
      productVersion: "StepFi v1.0.0"
    },
    {
      phrase: "Save changes",
      singleWord: "Status",
      placeholderOnly: "{author} — {date}",
      acronym: "PORTFOLIOST / OBSERVABILITY",
      productVersion: "StepFi v1.0.0"
    }
  );
  const untranslated = result.issues.filter(
    (issue) => issue.type === "identical_value"
  );
  assert.equal(untranslated.length, 1);
  assert.equal(untranslated[0].key, "phrase");
});

test("ignores technical literals and proper-name lists as untranslated", () => {
  const result = analyzeLocales(
    {
      apiKey: "API key",
      node: "Node.js",
      ios: "iOS",
      android: "Android",
      protocol: "HTTP",
      google: "Google AI Studio",
      gameTitle: "Game Master",
      examples: "Acolyte, criminal, ranger…",
      actualCopy: "Save changes"
    },
    {
      apiKey: "API key",
      node: "Node.js",
      ios: "iOS",
      android: "Android",
      protocol: "HTTP",
      google: "Google AI Studio",
      gameTitle: "Game Master",
      examples: "Acolyte, criminal, ranger…",
      actualCopy: "Save changes"
    }
  );

  const untranslated = result.issues.filter(
    (issue) => issue.type === "identical_value"
  );
  assert.equal(untranslated.length, 1);
  assert.equal(untranslated[0].key, "actualCopy");
});

test("only reports strong length risk from short UI-sized source strings", () => {
  const result = analyzeLocales(
    {
      short: "Open file",
      modest: "Save changes",
      exactlyThirty: "1234567890",
      longBody: "This is a longer paragraph that can wrap normally.",
      risky: "Reset timer"
    },
    {
      short: "Abrir",
      modest: "Guardar cambios",
      exactlyThirty: "1234567890123",
      longBody:
        "Este es un párrafo considerablemente más largo que puede ocupar varias líneas sin romper un control compacto.",
      risky: "Reiniciar el temporizador"
    }
  );

  const longValues = result.issues.filter(
    (issue) => issue.type === "long_value"
  );
  assert.equal(longValues.length, 1);
  assert.equal(longValues[0].key, "risky");
  assert.equal(longValues[0].lengthIncreasePercent, 127.3);
  assert.equal(longValues[0].riskLevel, "high");
});

test("detects locale codes from common locale filenames", () => {
  assert.equal(detectLocaleFromFilename("locales/fr-FR.json"), "fr-FR");
  assert.equal(detectLocaleFromFilename("messages/pt_BR.json"), "pt-BR");
  assert.equal(detectLocaleFromFilename("cn.json"), "zh");
  assert.equal(
    detectLocaleFromFilename("apps/client/public/locales/zh-CN/translation.json"),
    "zh-CN"
  );
  assert.equal(detectLocaleFromFilename("messages/ja/translation.json"), "ja");
  assert.equal(detectLocaleFromFilename("locales/messages.de-DE.json"), "de-DE");
  assert.equal(detectLocaleFromFilename("target.json"), null);
});

test("uses target-language plural categories for plural keys", () => {
  const source = {
    item_one: "{{count}} item",
    item_other: "{{count}} items"
  };
  const chinese = { item_other: "{{count}} 个项目" };
  const chineseResult = analyzeLocales(source, chinese, { targetLocale: "zh" });
  assert.equal(chineseResult.counts.missing, 0);
  assert.equal(chineseResult.counts.placeholders, 0);

  const arabic = {
    item_zero: "لا عناصر",
    item_one: "عنصر واحد",
    item_two: "عنصران",
    item_few: "{{count}} عناصر",
    item_many: "{{count}} عنصرًا",
    item_other: "{{count}} عنصر"
  };
  const arabicResult = analyzeLocales(source, arabic, { targetLocale: "ar" });
  assert.equal(arabicResult.counts.missing, 0);
  assert.equal(arabicResult.counts.placeholders, 0);

  const incompleteArabic = {
    item_one: "عنصر واحد",
    item_other: "{{count}} عنصر"
  };
  const partialResult = analyzeLocales(source, incompleteArabic, {
    targetLocale: "ar"
  });
  const groupedWarnings = partialResult.issues.filter(
    (issue) => issue.type === "missing_plural" && issue.severity === "warning"
  );
  assert.equal(groupedWarnings.length, 1);
  assert.equal(groupedWarnings[0].occurrences, 4);
  assert.equal(groupedWarnings[0].affectedKeys.length, 4);
  assert.equal(partialResult.counts.missing, 4);
  assert.equal(
    partialResult.issues.filter(
      (issue) => issue.type === "missing_plural" && issue.severity === "error"
    ).length,
    0
  );

  const withoutFallback = analyzeLocales(
    source,
    { item_one: "عنصر واحد" },
    { targetLocale: "ar" }
  );
  assert.equal(
    withoutFallback.issues.filter(
      (issue) =>
        issue.type === "missing_plural" &&
        issue.key.endsWith("_other") &&
        issue.severity === "error"
    ).length,
    1
  );
});

test("does not treat enum suffixes as plural categories", () => {
  const result = analyzeLocales(
    {
      cancelReason_other: "Other",
      plain_other: "Fallback text"
    },
    {
      cancelReason_other: "Інше",
      plain_other: "Резервний текст"
    },
    { targetLocale: "uk" }
  );
  assert.equal(result.counts.missing, 0);
  assert.equal(
    result.issues.filter((issue) => issue.type === "missing_plural").length,
    0
  );
});

test("detects missing and changed HTML markup", () => {
  assert.deepEqual(
    extractMarkup('Read <strong class="label">{{title}}</strong><br />'),
    ["</strong>", "<br/>", "<strong>"]
  );
  const result = analyzeLocales(
    { help: "Read <strong>{{title}}</strong>" },
    { help: "Lire {{title}}" }
  );
  assert.equal(result.counts.placeholders, 0);
  assert.equal(result.counts.other, 1);
  assert.equal(result.issues[0].type, "tag_mismatch");
  assert.equal(result.issues[0].severity, "warning");
  assert.notEqual(result.grade, "Ready to ship");
});

test("treats balanced emphasis changes as warnings and broken markup as errors", () => {
  assert.equal(hasBalancedMarkup("<p>Read <strong>{{title}}</strong><br /></p>"), true);
  assert.equal(hasBalancedMarkup("<p>Read <strong>{{title}}</p>"), false);

  const balanced = analyzeLocales(
    { help: "Read <strong>{{title}}</strong>" },
    { help: "Lire {{title}}" }
  );
  assert.equal(balanced.issues[0].severity, "warning");

  const broken = analyzeLocales(
    { help: "Read <strong>{{title}}</strong>" },
    { help: "Lire <strong>{{title}}" }
  );
  assert.equal(broken.issues[0].type, "tag_mismatch");
  assert.equal(broken.issues[0].severity, "error");
  assert.match(broken.issues[0].detail, /unmatched HTML markup/);
});

test("markdown report includes privacy statement and issue keys", () => {
  const result = analyzeLocales(source, target);
  const report = buildMarkdownReport({
    sourceName: "en.json",
    targetName: "fr.json",
    result,
    generatedAt: "2026-11-30T00:00:00.000Z"
  });
  assert.match(report, /Locale Preflight report/);
  assert.match(report, /app\.greeting/);
  assert.match(report, /No locale files were uploaded/);
});
