# Locale Preflight

[![Live product](https://img.shields.io/badge/live-locale--preflight-9bd85b)](https://yunyao-cyber.github.io/locale-preflight/)
[![Latest release](https://img.shields.io/github/v/release/Yunyao-cyber/locale-preflight)](https://github.com/Yunyao-cyber/locale-preflight/releases)
[![License: MIT](https://img.shields.io/github/license/Yunyao-cyber/locale-preflight)](https://github.com/Yunyao-cyber/locale-preflight/blob/main/LICENSE)

Catch broken translations before they ship.

Locale Preflight is a local-first web tool that compares source and target JSON locale files. It reports missing keys, extra keys, empty translations, placeholder mismatches, unchanged values, and suspicious length differences.

The MVP runs entirely in the browser. Locale files are never uploaded.

![Locale Preflight](assets/social-preview.png)

[Open the instant demo](https://yunyao-cyber.github.io/locale-preflight/?demo=1#checker)

Want pull-request checks?
[Request CI beta](https://github.com/Yunyao-cyber/locale-preflight/issues/new?template=ci_interest.yml).

## 中文快速开始

打开[中文检查器](https://yunyao-cyber.github.io/locale-preflight/zh.html?demo=1#checker)：

1. 在左侧加载或粘贴源语言 JSON，例如 `en.json`。
2. 在右侧加载或粘贴目标语言 JSON，例如 `zh-CN.json`。
3. 选择目标语言；不确定时可使用“自动识别语言”。
4. 点击“开始检查”，查看缺失翻译、占位符、空值、复数和 HTML 标签问题。
5. 文件和检查结果只保留在当前浏览器页面中。

## Features

- Flat and nested JSON support
- Literal dotted keys are escaped (`\\.`) in reports so they cannot collide
  with nested object paths
- Missing and extra key detection
- Brace, double-brace, printf, positional, and named placeholder checks
- HTML tag and rich-text markup checks; structural breakage is an error and
  balanced emphasis changes are warnings
- Locale-aware plural category checks using `Intl.PluralRules`
- Missing fallback plural forms are errors; other absent categories are warnings
- Locale detection from either filenames or parent locale directories
- Empty translation detection
- High-confidence untranslated-phrase warnings; single tokens, placeholder-only
  values, and uppercase codes are ignored
- UI-length risk warnings
- Health score and issue filtering
- Markdown and JSON report export
- Example dataset

## When to use Locale Preflight

Use it when you need a fast, local check between two JSON locale files and do
not want to install a localization platform or upload interface strings.

It is a good fit for:

- A pre-release sanity check
- Reviewing a translation contribution
- Auditing a client repository before a release
- Adding a lightweight pull-request check to a small project

For established enterprise localization programs, a mature TMS or a
source-aware linter may be the better primary tool. Locale Preflight is intentionally
narrow.

## Why not just ask an LLM?

An LLM can translate a sentence, but deterministic checks are better for
questions such as:

- Is every source key present in this file?
- Did the placeholder name change?
- Is the target value empty?
- Does this JSON file still parse?

These checks are repeatable, fast, and suitable for CI. Locale Preflight does not
guess a translation for a missing value.

## Use in GitHub Actions

```yaml
name: Locale checks

on:
  pull_request:

permissions:
  contents: read

jobs:
  locales:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: Yunyao-cyber/locale-preflight@v0.4.13
        with:
          source: locales/en.json
          target: locales/fr.json,locales/de.json,locales/ja.json
          fail-on-warnings: "false"
```

The action writes a readable report to the workflow summary and adds inline
workflow annotations for detected issues.

## CLI

```bash
node cli.mjs --source locales/en.json --target locales/fr.json,locales/de.json
```

Run the release directly from GitHub without installing it from npm:

```bash
npx --yes github:Yunyao-cyber/locale-preflight#v0.4.13 \
  --source locales/en.json \
  --target locales/fr.json,locales/de.json
```

Warnings are reported but do not block by default. Use
`--fail-on-warnings true` when a team also wants length, identical-value, or
balanced markup warnings to fail CI. Missing keys, placeholder mismatches,
empty translations, and malformed HTML markup always fail.

## Run locally

```bash
npm start
```

Open `http://127.0.0.1:8080`.

## Test

```bash
npm test
```

## Scope

The first release supports JSON locale files only. It does not translate content, upload files, modify source code, or connect to GitHub.

## Privacy

All checks run in the browser. There is no application server, account, analytics script, or upload endpoint.

## License

MIT
