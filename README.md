# L10n Guard

[![Live product](https://img.shields.io/badge/live-l10n--guard-9bd85b)](https://yunyao-cyber.github.io/l10n-guard/)
[![Latest release](https://img.shields.io/github/v/release/Yunyao-cyber/l10n-guard)](https://github.com/Yunyao-cyber/l10n-guard/releases)
[![License: MIT](https://img.shields.io/github/license/Yunyao-cyber/l10n-guard)](https://github.com/Yunyao-cyber/l10n-guard/blob/main/LICENSE)

Catch broken translations before they ship.

L10n Guard is a local-first web tool that compares source and target JSON locale files. It reports missing keys, extra keys, empty translations, placeholder mismatches, unchanged values, and suspicious length differences.

The MVP runs entirely in the browser. Locale files are never uploaded.

![L10n Guard report](screenshots/desktop-result.png)

## Features

- Flat and nested JSON support
- Missing and extra key detection
- Brace, double-brace, printf, positional, and named placeholder checks
- Empty translation detection
- Untranslated-value warnings
- UI-length risk warnings
- Health score and issue filtering
- Markdown and JSON report export
- Example dataset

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
      - uses: Yunyao-cyber/l10n-guard@v0.3.0
        with:
          source: locales/en.json
          target: locales/fr.json,locales/de.json,locales/ja.json
          fail-on-warnings: "true"
```

The action writes a readable report to the workflow summary and adds inline
workflow annotations for detected issues.

## CLI

```bash
node cli.mjs --source locales/en.json --target locales/fr.json,locales/de.json
```

Use `--fail-on-warnings false` to fail only on missing keys, placeholder
mismatches, and empty translations.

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
