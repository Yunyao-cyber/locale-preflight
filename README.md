# L10n Guard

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
