const PLACEHOLDER_PATTERNS = [
  {
    label: "double-brace",
    pattern: /\{\{\s*([#/]?[A-Za-z0-9_.-]+)\s*\}\}/g,
    token: (match) => `{{${match[1]}}}`
  },
  {
    label: "brace",
    pattern: /(?<!\{)\{\s*([A-Za-z0-9_.-]+)\s*\}(?!\})/g,
    token: (match) => `{${match[1]}}`
  },
  {
    label: "printf-positional",
    pattern: /%(\d+\$)?[sdf]/g,
    token: (match) => `%${match[1] || ""}${match[0].slice(-1)}`
  },
  {
    label: "printf-named",
    pattern: /%\(([^)]+)\)[sdf]/g,
    token: (match) => `%(${match[1]})${match[0].slice(-1)}`
  }
];

const ISSUE_WEIGHTS = {
  missing_key: 10,
  missing_plural: 2,
  placeholder_mismatch: 10,
  tag_mismatch: 12,
  empty_value: 5,
  extra_key: 1,
  identical_value: 1,
  long_value: 1
};

const ISSUE_CAPS = {
  missing_key: 50,
  missing_plural: 20,
  placeholder_mismatch: 40,
  tag_mismatch: 30,
  empty_value: 20,
  extra_key: 10,
  identical_value: 10,
  long_value: 10
};

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const LENGTH_RISK_RATIO = 0.3;
const LENGTH_RISK_MIN_EXTRA_CHARS = 14;
const LENGTH_RISK_MAX_SOURCE_LENGTH = 24;
const TECHNICAL_LITERALS = new Set(
  [
    "API key",
    "Node.js",
    "iOS",
    "Android",
    "HTTP",
    "HTTPS",
    "URL",
    "URI",
    "JSON",
    "YAML",
    "XML",
    "SQL",
    "HTML",
    "CSS",
    "JavaScript",
    "TypeScript",
    "GitHub",
    "GitLab",
    "OAuth",
    "JWT",
    "SSH",
    "CLI",
    "SDK",
    "GraphQL",
    "REST",
    "Linux",
    "macOS",
    "Windows",
    "Docker",
    "Kubernetes",
    "npm",
    "pnpm",
    "Yarn",
    "WebSocket",
    "TCP",
    "UDP",
    "DNS",
    "CDN",
    "OpenAI",
    "ChatGPT",
    "Google AI Studio"
  ].map((value) => value.toLowerCase())
);

function escapePathSegment(segment) {
  return String(segment).replace(/\\/g, "\\\\").replace(/\./g, "\\.");
}

export function flattenObject(input, prefix = "", output = {}, depth = 0) {
  if (depth > 50) {
    throw new Error("Locale nesting is deeper than 50 levels.");
  }
  if (input === null || typeof input !== "object") {
    if (prefix) output[prefix] = input;
    return output;
  }

  if (Array.isArray(input)) {
    input.forEach((value, index) => {
      const key = `${prefix}[${index}]`;
      if (value !== null && typeof value === "object") {
        flattenObject(value, key, output, depth + 1);
      } else {
        output[key] = value;
      }
    });
    return output;
  }

  for (const [key, value] of Object.entries(input)) {
    const segment = escapePathSegment(key);
    const nextKey = prefix ? `${prefix}.${segment}` : segment;
    if (value !== null && typeof value === "object") {
      flattenObject(value, nextKey, output, depth + 1);
    } else {
      output[nextKey] = value;
    }
  }
  return output;
}

export function parseLocale(text, fallbackName = "locale") {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${fallbackName}: ${error.message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${fallbackName}: the root value must be a JSON object`);
  }
  return flattenObject(parsed);
}

export function detectLocaleFromFilename(filename) {
  const aliases = {
    cn: "zh",
    jp: "ja",
    kr: "ko",
    tw: "zh-TW"
  };
  const parts = String(filename).split(/[\\/]/).filter(Boolean);
  const candidates = [];

  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index].replace(/\.json$/i, "");
    candidates.push(part);
    if (index === parts.length - 1) {
      candidates.push(...part.split(".").reverse());
    }
  }

  const supportedLanguages = (() => {
    try {
      return new Set(Intl.supportedValuesOf("language"));
    } catch {
      return null;
    }
  })();

  for (const candidate of candidates) {
    if (!/^[a-z]{2,3}([-_][a-z0-9]{2,4})?$/i.test(candidate)) continue;
    const normalized = candidate.replace("_", "-");
    const language = normalized.split("-")[0].toLowerCase();
    if (supportedLanguages && !supportedLanguages.has(language)) continue;
    return aliases[language] || normalized;
  }
  return null;
}

function pluralKeyParts(key) {
  const match = key.match(PLURAL_SUFFIX);
  if (!match) return null;
  return {
    base: key.slice(0, -match[0].length),
    category: match[1]
  };
}

function pluralBasesIn(source) {
  const candidates = new Map();
  for (const key of Object.keys(source)) {
    const plural = pluralKeyParts(key);
    if (!plural) continue;
    const keys = candidates.get(plural.base) || [];
    keys.push(key);
    candidates.set(plural.base, keys);
  }

  return new Set(
    [...candidates.entries()]
      .filter(
        ([, keys]) =>
          keys.length >= 2 ||
          keys.some((key) => extractPlaceholders(source[key]).length > 0)
      )
      .map(([base]) => base)
  );
}

function pluralCategoriesForLocale(locale) {
  if (!locale) return null;
  try {
    return new Set(
      new Intl.PluralRules(locale).resolvedOptions().pluralCategories
    );
  } catch {
    return null;
  }
}

export function extractPlaceholders(value) {
  let source = maskIcuQuotedText(String(value ?? ""));
  const placeholders = new Set();

  for (const match of source.matchAll(PLACEHOLDER_PATTERNS[0].pattern)) {
    placeholders.add(PLACEHOLDER_PATTERNS[0].token(match));
  }

  // Remove double-brace placeholders before scanning single-brace ICU syntax.
  source = source.replace(PLACEHOLDER_PATTERNS[0].pattern, "");

  const { masked } = scanBraceMessage(source, placeholders);

  for (const { pattern, token } of PLACEHOLDER_PATTERNS.slice(2)) {
    for (const match of masked.matchAll(pattern)) {
      placeholders.add(token(match));
    }
  }

  return [...placeholders].sort();
}

function maskIcuQuotedText(value) {
  let masked = "";
  let index = 0;
  while (index < value.length) {
    if (value[index] !== "'") {
      masked += value[index];
      index += 1;
      continue;
    }

    if (value[index + 1] === "'") {
      masked += "''";
      index += 2;
      continue;
    }

    if (!/[{}#]/.test(value[index + 1] || "")) {
      masked += value[index];
      index += 1;
      continue;
    }

    let closing = index + 1;
    while (closing < value.length) {
      if (value[closing] !== "'") {
        closing += 1;
        continue;
      }
      if (value[closing + 1] === "'") {
        closing += 2;
        continue;
      }
      break;
    }

    const end = closing < value.length ? closing : value.length - 1;
    masked += " ".repeat(end - index + 1);
    index = end + 1;
  }
  return masked;
}

export function extractMarkup(value) {
  const tags = [];
  for (const match of String(value ?? "").matchAll(
    /<\/?([A-Za-z][A-Za-z0-9:_-]*)(?:\s[^<>]*?)?\/?>/g
  )) {
    const raw = match[0].replace(/\s+/g, " ").toLowerCase();
    const closing = raw.startsWith("</");
    const selfClosing = raw.endsWith("/>");
    const name = match[1].toLowerCase();
    tags.push(
      closing ? `</${name}>` : selfClosing ? `<${name}/>` : `<${name}>`
    );
  }
  return tags.sort();
}

const VOID_MARKUP_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr"
]);

export function hasBalancedMarkup(value) {
  const stack = [];
  for (const match of String(value ?? "").matchAll(
    /<\/?([A-Za-z][A-Za-z0-9:_-]*)(?:\s[^<>]*?)?\/?>/g
  )) {
    const raw = match[0].replace(/\s+/g, "").toLowerCase();
    const name = match[1].toLowerCase();
    const closing = raw.startsWith("</");
    const selfClosing = raw.endsWith("/>");
    if (VOID_MARKUP_TAGS.has(name)) {
      if (closing) return false;
      continue;
    }
    if (closing) {
      if (stack.pop() !== name) return false;
    } else if (!selfClosing) {
      stack.push(name);
    }
  }
  return stack.length === 0;
}

function findClosingBrace(text, start) {
  let depth = 1;
  for (let index = start + 1; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    if (text[index] === "}") depth -= 1;
    if (depth === 0) return index;
  }
  return -1;
}

function splitTopLevel(value) {
  const parts = [];
  let current = "";
  let depth = 0;
  for (const character of value) {
    if (character === "{") depth += 1;
    if (character === "}") depth -= 1;
    if (character === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  parts.push(current);
  return parts;
}

function scanBraceMessage(text, placeholders) {
  let masked = "";
  let index = 0;
  while (index < text.length) {
    if (text[index] !== "{") {
      masked += text[index];
      index += 1;
      continue;
    }

    const closing = findClosingBrace(text, index);
    if (closing < 0) {
      masked += text.slice(index);
      break;
    }

    const inner = text.slice(index + 1, closing);
    const parts = splitTopLevel(inner);
    const variable = parts[0].trim();
    if (!/^[A-Za-z0-9_.-]+$/.test(variable)) {
      masked += " ".repeat(closing - index + 1);
      index = closing + 1;
      continue;
    }

    placeholders.add(`{${variable}}`);
    const format = parts[1]?.trim();
    if (["plural", "select", "selectordinal"].includes(format)) {
      scanIcuBranches(parts.slice(2).join(","), placeholders);
    }

    masked += " ".repeat(closing - index + 1);
    index = closing + 1;
  }
  return { masked };
}

function scanIcuBranches(text, placeholders) {
  let index = 0;
  while (index < text.length) {
    if (text[index] !== "{") {
      index += 1;
      continue;
    }
    const closing = findClosingBrace(text, index);
    if (closing < 0) return;
    const branchBody = text.slice(index + 1, closing);
    scanBraceMessage(branchBody, placeholders);
    index = closing + 1;
  }
}

function sameSet(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function containsCjk(value) {
  return /[\u3400-\u9fff\uf900-\ufaff]/u.test(value);
}

function isTechnicalLiteral(value) {
  const normalized = String(value).replace(/\s+/g, " ").trim();
  if (!normalized) return false;
  if (TECHNICAL_LITERALS.has(normalized.toLowerCase())) return true;
  if (containsCjk(normalized)) return false;

  return (
    /^(?:https?:\/\/|mailto:)/i.test(normalized) ||
    /^(?:[A-Za-z]:[\\/]|\/|~\/)/.test(normalized) ||
    /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(normalized) ||
    /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$-]*)+(?:\/[\w.-]+)*$/.test(
      normalized
    ) ||
    /^(?:--?[a-z][\w-]*|#[\da-f]{3,8})$/i.test(normalized)
  );
}

function looksLikeProperNameOrList(value) {
  if (containsCjk(value)) return false;
  const words =
    value.match(/\p{L}[\p{L}\p{M}\u2019'’-]*/gu) || [];
  if (words.length >= 2) {
    const titleLike = words.filter((word) => /^\p{Lu}/u.test(word)).length;
    if (titleLike >= Math.ceil(words.length * 0.6)) return true;
  }
  return /[,，]/.test(value) && /(?:…|\.\.\.)$/.test(value);
}

function looksUntranslated(sourceValue, targetValue) {
  const source = String(sourceValue).trim();
  const target = String(targetValue).trim();
  if (!source || source !== target) return false;
  if (isTechnicalLiteral(source)) return false;
  const plain = source
    .replace(/<[^>]+>/g, " ")
    .replace(/\{\{[\s\S]*?\}\}|\{[^{}]*\}/g, " ")
    .replace(/%(?:\([^)]+\))?\d*\$?[sdif]/g, " ");
  const words = plain.match(/\p{L}[\p{L}\p{M}\u2019'’-]*/gu) || [];
  if (words.length < 2) return false;
  if (looksLikeProperNameOrList(plain)) return false;
  if (words.every((word) => word === word.toUpperCase())) return false;
  if (
    /\b(?:v(?:ersion)?\s*)?\d+(?:\.\d+){1,3}\b/i.test(plain) &&
    words.length <= 3
  ) {
    return false;
  }
  return true;
}

function suspiciousLength(sourceValue, targetValue) {
  const source = String(sourceValue).trim();
  const target = String(targetValue).trim();
  const extraCharacters = target.length - source.length;
  if (
    source.length < 8 ||
    source.length > LENGTH_RISK_MAX_SOURCE_LENGTH ||
    extraCharacters < LENGTH_RISK_MIN_EXTRA_CHARS ||
    target.length === 0
  ) {
    return null;
  }
  const increase = extraCharacters / source.length;
  if (increase <= LENGTH_RISK_RATIO) return null;
  return Math.round(increase * 1000) / 10;
}

function severityFor(type) {
  return [
    "missing_key",
    "placeholder_mismatch",
    "empty_value"
  ].includes(type)
    ? "error"
    : "warning";
}

function issueTitle(type) {
  return {
    missing_key: "Missing translation",
    missing_plural: "Missing plural form",
    extra_key: "Extra translation",
    empty_value: "Empty translation",
    placeholder_mismatch: "Placeholder mismatch",
    tag_mismatch: "HTML tag mismatch",
    identical_value: "Value appears untranslated",
    long_value: "High layout risk: translation is over 30% longer"
  }[type];
}

function issueDetail(issue) {
  const { type, source, target } = issue;
  if (type === "missing_key") return "The key exists in the source locale but not in the target locale.";
  if (type === "missing_plural") return "The target locale does not provide this plural category.";
  if (type === "extra_key") return "The key exists in the target locale but not in the source locale.";
  if (type === "empty_value") return "The target value is empty.";
  if (type === "placeholder_mismatch") {
    const left = issue.sourcePlaceholders?.join(", ") || "none";
    const right = issue.targetPlaceholders?.join(", ") || "none";
    return `Source uses ${left}; target uses ${right}.`;
  }
  if (type === "tag_mismatch") {
    const left = issue.sourceTags?.join(", ") || "none";
    const right = issue.targetTags?.join(", ") || "none";
    return `Source uses ${left}; target uses ${right}.`;
  }
  if (type === "identical_value") return `Source and target are both “${source}”.`;
  if (type === "long_value") {
    return `Target has ${target.length} characters versus ${source.length} in the source (+${issue.lengthIncreasePercent}%).`;
  }
  return "";
}

function groupOptionalPluralWarnings(issues) {
  const warnings = issues.filter(
    (issue) =>
      issue.type === "missing_plural" && issue.severity === "warning"
  );
  if (warnings.length <= 1) return issues;

  const affectedKeys = warnings.map((issue) => issue.key);
  const categories = [
    ...new Set(
      affectedKeys
        .map((key) => key.match(PLURAL_SUFFIX)?.[1])
        .filter(Boolean)
    )
  ];
  let inserted = false;

  return issues.flatMap((issue) => {
    if (issue.type !== "missing_plural" || issue.severity !== "warning") {
      return [issue];
    }
    if (inserted) return [];
    inserted = true;
    return [
      {
        type: "missing_plural",
        severity: "warning",
        key: `${warnings.length} plural keys`,
        title: "Missing optional plural forms",
        source: "",
        target: "",
        affectedKeys,
        categories,
        occurrences: warnings.length,
        detail:
          `${warnings.length} plural keys are missing optional categories ` +
          `(${categories.join(", ")}). Other forms may still fall back safely.`
      }
    ];
  });
}

export function analyzeLocales(sourceInput, targetInput, options = {}) {
  const source =
    typeof sourceInput === "string"
      ? parseLocale(sourceInput, "source")
      : flattenObject(sourceInput);
  const target =
    typeof targetInput === "string"
      ? parseLocale(targetInput, "target")
      : flattenObject(targetInput);
  const issues = [];
  const sourceKeys = Object.keys(source);
  const targetKeys = Object.keys(target);
  const targetSet = new Set(targetKeys);
  const sourceSet = new Set(sourceKeys);
  const targetPluralCategories = pluralCategoriesForLocale(options.targetLocale);
  const sourcePluralBases = pluralBasesIn(source);
  const reportedMissing = new Set();

  if (targetPluralCategories) {
    for (const base of sourcePluralBases) {
      for (const category of targetPluralCategories) {
        const key = `${base}_${category}`;
        if (targetSet.has(key)) continue;
        reportedMissing.add(key);
        issues.push({
          type: "missing_plural",
          severity: category === "other" ? "error" : "warning",
          key,
          title: issueTitle("missing_plural"),
          source: String(source[`${base}_other`] ?? source[`${base}_one`] ?? ""),
          target: "",
          detail:
            `${options.targetLocale} requires the “${category}” plural category.` +
            (category === "other"
              ? " The fallback plural form is missing."
              : " Other plural categories may still fall back safely.")
        });
      }
    }
  }

  for (const key of sourceKeys) {
    const pluralCandidate = pluralKeyParts(key);
    const plural =
      pluralCandidate && sourcePluralBases.has(pluralCandidate.base)
        ? pluralCandidate
        : null;
    if (
      plural &&
      targetPluralCategories &&
      !targetPluralCategories.has(plural.category)
    ) {
      continue;
    }
    if (!targetSet.has(key)) {
      if (reportedMissing.has(key)) continue;
      issues.push({
        type: "missing_key",
        severity: severityFor("missing_key"),
        key,
        title: issueTitle("missing_key"),
        source: String(source[key] ?? ""),
        target: ""
      });
      continue;
    }

    const sourceValue = String(source[key] ?? "");
    const targetValue = String(target[key] ?? "");
    if (!sourceValue.trim()) continue;
    if (!targetValue.trim()) {
      issues.push({
        type: "empty_value",
        severity: severityFor("empty_value"),
        key,
        title: issueTitle("empty_value"),
        source: sourceValue,
        target: targetValue
      });
      continue;
    }

    const pluralSourceValue =
      plural && source[`${plural.base}_other`] !== undefined
        ? String(source[`${plural.base}_other`])
        : sourceValue;
    const sourcePlaceholders = extractPlaceholders(pluralSourceValue);
    const targetPlaceholders = extractPlaceholders(targetValue);
    const placeholderMismatch = plural
      ? targetPlaceholders.some(
          (placeholder) => !sourcePlaceholders.includes(placeholder)
        )
      : !sameSet(sourcePlaceholders, targetPlaceholders);
    if (placeholderMismatch) {
      issues.push({
        type: "placeholder_mismatch",
        severity: severityFor("placeholder_mismatch"),
        key,
        title: issueTitle("placeholder_mismatch"),
        source: sourceValue,
        target: targetValue,
        sourcePlaceholders,
        targetPlaceholders
      });
    }

    const sourceTags = extractMarkup(pluralSourceValue);
    const targetTags = extractMarkup(targetValue);
    const sourceTagsBalanced = hasBalancedMarkup(pluralSourceValue);
    const targetTagsBalanced = hasBalancedMarkup(targetValue);
    const tagMismatch = plural
      ? targetTags.some((tag) => !sourceTags.includes(tag))
      : !sameSet(sourceTags, targetTags);
    if (tagMismatch || !sourceTagsBalanced || !targetTagsBalanced) {
      const integrityError = !sourceTagsBalanced || !targetTagsBalanced;
      issues.push({
        type: "tag_mismatch",
        severity: integrityError ? "error" : "warning",
        key,
        title: issueTitle("tag_mismatch"),
        source: sourceValue,
        target: targetValue,
        sourceTags,
        targetTags,
        detail: !sourceTagsBalanced
          ? "Source contains unmatched HTML markup."
          : !targetTagsBalanced
            ? "Target contains unmatched HTML markup."
            : "Target uses different but balanced HTML markup; review whether the content change was intentional."
      });
    }

    if (looksUntranslated(sourceValue, targetValue)) {
      issues.push({
        type: "identical_value",
        severity: severityFor("identical_value"),
        key,
        title: issueTitle("identical_value"),
        source: sourceValue,
        target: targetValue
      });
    }

    const lengthIncreasePercent = suspiciousLength(sourceValue, targetValue);
    if (lengthIncreasePercent !== null) {
      issues.push({
        type: "long_value",
        severity: severityFor("long_value"),
        key,
        title: issueTitle("long_value"),
        source: sourceValue,
        target: targetValue,
        lengthIncreasePercent,
        riskLevel: "high"
      });
    }
  }

  for (const key of targetKeys) {
    const pluralCandidate = pluralKeyParts(key);
    const plural =
      pluralCandidate && sourcePluralBases.has(pluralCandidate.base)
        ? pluralCandidate
        : null;
    if (
      plural &&
      targetPluralCategories &&
      !targetPluralCategories.has(plural.category)
    ) {
      issues.push({
        type: "extra_key",
        severity: severityFor("extra_key"),
        key,
        title: "Unsupported plural form",
        source: "",
        target: String(target[key] ?? ""),
        detail: `${options.targetLocale} does not use the “${plural.category}” plural category.`
      });
      continue;
    }
    if (!sourceSet.has(key)) {
      issues.push({
        type: "extra_key",
        severity: severityFor("extra_key"),
        key,
        title: issueTitle("extra_key"),
        source: "",
        target: String(target[key] ?? "")
      });
    }
  }

  const rawIssueCount = issues.length;
  const visibleIssues =
    options.compactPluralWarnings === false
      ? issues
      : groupOptionalPluralWarnings(issues);
  const counts = {
    missing: 0,
    placeholders: 0,
    empty: 0,
    other: 0
  };
  let score = 100;
  const deductions = {};

  for (const issue of visibleIssues) {
    const occurrences = issue.occurrences || 1;
    if (issue.type === "missing_key" || issue.type === "missing_plural")
      counts.missing += occurrences;
    else if (issue.type === "placeholder_mismatch")
      counts.placeholders += occurrences;
    else if (issue.type === "empty_value") counts.empty += occurrences;
    else counts.other += occurrences;

    deductions[issue.type] =
      (deductions[issue.type] || 0) + ISSUE_WEIGHTS[issue.type] * occurrences;
  }

  for (const [type, amount] of Object.entries(deductions)) {
    score -= Math.min(amount, ISSUE_CAPS[type]);
  }
  score = Math.max(0, Math.min(100, score));

  const hasErrors = visibleIssues.some((issue) => issue.severity === "error");
  const grade =
    hasErrors && score >= 75
      ? "Needs attention"
      : hasErrors
        ? "High release risk"
        : score >= 90
          ? "Ready to ship"
          : score >= 75
            ? "Review recommended"
            : score >= 50
              ? "Needs attention"
              : "High release risk";

  return {
    score,
    grade,
    scoreMessage:
      visibleIssues.length === 0
        ? "No supported localization issues were found. Run a final visual QA before release."
        : `${visibleIssues.length} issue${visibleIssues.length === 1 ? "" : "s"} found. Review errors before release.`,
    counts,
    issues: visibleIssues.map((issue) => ({
      ...issue,
      detail: issue.detail || issueDetail(issue)
    })),
    summary: {
      sourceKeys: sourceKeys.length,
      targetKeys: targetKeys.length,
      coverage:
        sourceKeys.length === 0
          ? 100
          : Math.round(((sourceKeys.length - counts.missing) / sourceKeys.length) * 1000) / 10,
      rawIssueCount
    }
  };
}

export function buildMarkdownReport({ sourceName, targetName, result, generatedAt }) {
  const lines = [
    "# Locale Preflight report",
    "",
    `Source: \`${sourceName}\``,
    `Target: \`${targetName}\``,
    `Generated: ${generatedAt}`,
    "",
    `## Score: ${result.score}/100 — ${result.grade}`,
    "",
    `- Missing keys: ${result.counts.missing}`,
    `- Placeholder mismatches: ${result.counts.placeholders}`,
    `- Empty translations: ${result.counts.empty}`,
    `- Other warnings: ${result.counts.other}`,
    `- Key coverage: ${result.summary.coverage}%`,
    "",
    "## Issues",
    ""
  ];

  if (result.issues.length === 0) {
    lines.push("No supported issues found.");
  } else {
    result.issues.forEach((issue, index) => {
      lines.push(
        `${index + 1}. **${issue.severity.toUpperCase()} · ${issue.title}**`,
        `   - Key: \`${issue.key}\``,
        `   - ${issue.detail}`
      );
    });
  }

  lines.push(
    "",
    "> Generated locally by Locale Preflight. No locale files were uploaded."
  );
  return lines.join("\n");
}

export const SAMPLE_LOCALES = {
  source: {
    app: {
      title: "Welcome to Acme",
      save: "Save changes",
      greeting: "Hello, {name}",
      itemCount: "You have {count} items",
      search: "Search",
      copied: "Copied",
      empty: "No results",
      description:
        "Your workspace is where your team plans, writes, reviews, and ships great work together.",
      openDocs: "Open documentation"
    },
    nav: {
      settings: "Settings",
      billing: "Billing"
    }
  },
  target: {
    app: {
      title: "欢迎使用 Acme",
      save: "保存修改",
      greeting: "你好，{user}",
      itemCount: "你有 {count} 个项目",
      search: "Search",
      copied: "Copied",
      empty: "",
      description: "工作空间",
      openDocs: "Consultez le centre d’aide complet avant de continuer"
    },
    nav: {
      billing: "账单",
      extra: "额外项目"
    }
  }
};
