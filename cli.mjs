#!/usr/bin/env node

import { promises as fs } from "node:fs";
import {
  analyzeLocales,
  buildMarkdownReport
} from "./scanner.js";

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith("--")) continue;
    const key = argument.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      result[key] = true;
    } else {
      result[key] = next;
      index += 1;
    }
  }
  return result;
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
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`Usage:
  node cli.mjs --source locales/en.json --target locales/fr.json

Options:
  --source <path>           Source locale JSON file
  --target <path>           Target locale JSON file
  --fail-on-warnings <bool> Exit non-zero for warnings (default: true)
  --report <path>           Optional Markdown report path`);
    return 0;
  }

  if (!args.source || !args.target) {
    console.error("L10n Guard: --source and --target are required.");
    return 2;
  }

  const [sourceText, targetText] = await Promise.all([
    fs.readFile(args.source, "utf8"),
    fs.readFile(args.target, "utf8")
  ]);
  const result = analyzeLocales(sourceText, targetText);
  const generatedAt = new Date().toISOString();
  const report = buildMarkdownReport({
    sourceName: args.source,
    targetName: args.target,
    result,
    generatedAt
  });

  console.log(report);

  if (args.report) {
    await fs.writeFile(args.report, `${report}\n`);
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  }

  for (const issue of result.issues) {
    const message = escapeWorkflowCommand(
      `[${issue.type}] ${issue.key} — ${issue.detail}`
    );
    const annotation = issue.severity === "error" ? "error" : "warning";
    console.log(`::${annotation} title=L10n Guard::${message}`);
  }

  const failOnWarnings = String(args["fail-on-warnings"] ?? "true") !== "false";
  const errors = result.issues.filter((issue) => issue.severity === "error");
  const warnings = result.issues.filter((issue) => issue.severity === "warning");
  if (errors.length > 0 || (failOnWarnings && warnings.length > 0)) {
    return 1;
  }
  return 0;
}

main()
  .then((exitCode) => {
    process.exitCode = exitCode;
  })
  .catch((error) => {
    console.error(`L10n Guard: ${error.message}`);
    process.exitCode = 2;
  });
