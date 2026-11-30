#!/usr/bin/env node

import { promises as fs } from "node:fs";
import {
  analyzeLocales,
  buildMarkdownReport,
  detectLocaleFromFilename
} from "./scanner.js";

const VALUE_OPTIONS = new Set([
  "source",
  "target",
  "fail-on-warnings",
  "report"
]);
const FLAG_OPTIONS = new Map([
  ["h", "help"],
  ["help", "help"],
  ["v", "version"],
  ["version", "version"]
]);

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith("-")) {
      return { error: `Unexpected positional argument: ${argument}` };
    }
    const rawKey = argument.startsWith("--")
      ? argument.slice(2)
      : argument.slice(1);
    const key = FLAG_OPTIONS.get(rawKey) || rawKey;
    if (FLAG_OPTIONS.has(rawKey)) {
      result[key] = true;
      continue;
    }
    if (!VALUE_OPTIONS.has(key)) {
      return { error: `Unknown option: ${argument}` };
    }
    const next = argv[index + 1];
    if (!next || next.startsWith("-")) {
      return { error: `Option ${argument} requires a value.` };
    }
    result[key] = next;
    index += 1;
  }
  return { args: result };
}

async function packageVersion() {
  const packageText = await fs.readFile(
    new URL("./package.json", import.meta.url),
    "utf8"
  );
  return JSON.parse(packageText).version;
}

function escapeWorkflowCommand(value) {
  return String(value)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A")
    .replaceAll(":", "%3A")
    .replaceAll(",", "%2C");
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.error) {
    console.error(`Locale Preflight: ${parsed.error}`);
    return 2;
  }
  const args = parsed.args;
  if (args.help) {
    console.log(`Usage:
  node cli.mjs --source locales/en.json --target locales/fr.json

Options:
  -h, --help                Show this help
  -v, --version             Print the package version
  --source <path>           Source locale JSON file
  --target <paths>          Target JSON paths, comma-separated
  --fail-on-warnings <bool> Exit non-zero for warnings (default: false)
  --report <path>           Optional Markdown report path`);
    return 0;
  }

  if (args.version) {
    console.log(await packageVersion());
    return 0;
  }

  if (
    args["fail-on-warnings"] !== undefined &&
    !["true", "false"].includes(args["fail-on-warnings"])
  ) {
    console.error(
      "Locale Preflight: --fail-on-warnings must be either true or false."
    );
    return 2;
  }

  if (!args.source || !args.target) {
    console.error("Locale Preflight: --source and --target are required.");
    return 2;
  }

  const sourceText = await fs.readFile(args.source, "utf8");
  const targetPaths = String(args.target)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (targetPaths.length === 0) {
    console.error("Locale Preflight: --target must include at least one path.");
    return 2;
  }

  const generatedAt = new Date().toISOString();
  const results = [];
  for (const targetPath of targetPaths) {
    const targetText = await fs.readFile(targetPath, "utf8");
    results.push({
      targetPath,
      result: analyzeLocales(sourceText, targetText, {
        targetLocale: detectLocaleFromFilename(targetPath)
      })
    });
  }
  const report =
    results.length === 1
      ? buildMarkdownReport({
          sourceName: args.source,
          targetName: results[0].targetPath,
          result: results[0].result,
          generatedAt
        })
      : buildMultiTargetReport({
          sourceName: args.source,
          results,
          generatedAt
        });

  console.log(report);

  if (args.report) {
    await fs.writeFile(args.report, `${report}\n`);
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  }

  for (const { targetPath, result } of results) {
    for (const issue of result.issues) {
      const message = escapeWorkflowCommand(
        `[${targetPath}] [${issue.type}] ${issue.key} — ${issue.detail}`
      );
      const annotation = issue.severity === "error" ? "error" : "warning";
      console.log(`::${annotation} title=Locale Preflight::${message}`);
    }
  }

  const failOnWarnings = String(args["fail-on-warnings"] ?? "false") === "true";
  const errors = results.flatMap(({ result }) =>
    result.issues.filter((issue) => issue.severity === "error")
  );
  const warnings = results.flatMap(({ result }) =>
    result.issues.filter((issue) => issue.severity === "warning")
  );
  if (errors.length > 0 || (failOnWarnings && warnings.length > 0)) {
    return 1;
  }
  return 0;
}

function buildMultiTargetReport({ sourceName, results, generatedAt }) {
  const totalIssues = results.reduce(
    (total, item) => total + item.result.issues.length,
    0
  );
  const errors = results.reduce(
    (total, item) =>
      total +
      item.result.issues.filter((issue) => issue.severity === "error").length,
    0
  );
  const lines = [
    "# Locale Preflight multi-locale report",
    "",
    `Source: \`${sourceName}\``,
    `Targets: ${results.length}`,
    `Generated: ${generatedAt}`,
    "",
    `## Overall`,
    "",
    `- ${totalIssues} total issues`,
    `- ${errors} blocking errors`,
    ""
  ];

  for (const item of results) {
    const section = buildMarkdownReport({
      sourceName,
      targetName: item.targetPath,
      result: item.result,
      generatedAt
    });
    lines.push(
      "---",
      "",
      `## ${item.targetPath}`,
      "",
      section.replace(/^# Locale Preflight report\n\n/, "")
    );
  }

  lines.push(
    "> Generated locally by Locale Preflight. No locale files were uploaded."
  );
  return lines.join("\n");
}

main()
  .then((exitCode) => {
    process.exitCode = exitCode;
  })
  .catch((error) => {
    console.error(`Locale Preflight: ${error.message}`);
    process.exitCode = 2;
  });
