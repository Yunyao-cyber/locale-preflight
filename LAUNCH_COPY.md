# Locale Preflight launch copy

## GitHub metadata

Description:

> Local-first JSON localization QA. Catch missing keys, broken placeholders, empty translations, and UI-length risks before release.

Topics:

`localization`, `l10n`, `i18n`, `json`, `developer-tools`, `web-app`, `quality-assurance`, `github-pages`

## GitHub release note

**Locale Preflight v0.1.0**

The first release is a browser-only localization checker for JSON locale files.

It compares a source locale with a target locale and reports:

- Missing and extra keys
- Empty translations
- Brace, double-brace, printf, positional, and named placeholder mismatches
- Values that appear untranslated
- Suspiciously long strings that may break interface layouts

The tool works with flat or nested JSON, gives every file a release-readiness score, and exports Markdown or JSON reports.

There is no account, backend, or upload endpoint. Locale files stay in the browser tab.

Try the instant demo: https://yunyao-cyber.github.io/locale-preflight/?demo=1#checker

## Show HN

Title:

> Show HN: Locale Preflight – Catch broken translations before they ship

Body:

> I built a small local-first tool for a recurring release problem: the source locale gains a new string, but one translated locale does not. Sometimes the key is missing. Sometimes `{name}` becomes `%s`. Sometimes a translated button label is twice as long as the original.
>
> Locale Preflight compares two JSON locale files in the browser and reports those issues with a release-readiness score. It supports flat and nested JSON, checks common placeholder formats, and produces Markdown or JSON reports.
>
> There is no upload endpoint or account. The files stay in the browser.
>
> This is an intentionally narrow MVP. It does not translate content or claim to replace visual QA. I am trying to find out whether independent developers and small product teams want this as a GitHub check next.
>
> Feedback on missing checks or false positives would be especially useful.

## Product Hunt

Tagline:

> Catch broken translations before they ship.

Description:

> Locale Preflight is a local-first localization QA tool for JSON locale files. Compare source and target translations, detect missing keys and broken placeholders, spot empty or unchanged values, and export a release-ready report. No signup, upload, or backend.

First comment:

> I built Locale Preflight after repeatedly seeing localization bugs that looked fine to a translator but broke the interface: mismatched placeholders, missing keys, and labels that expanded into the next component. This first version focuses on fast checks in the browser. If your team maintains locale files, I would love feedback on the checks that would make this useful inside your release workflow.

## Reddit guidance

Before posting, participate in the relevant community and check its self-promotion rules. Do not mass-post the same copy.

Suggested title for developer communities:

> I made a local-first checker for broken JSON translations

Suggested first paragraph:

> I kept running into localization bugs that normal translation review missed: keys missing from one locale, `{name}` becoming `%s`, and translated labels growing long enough to break a button. I built a small browser tool that compares two JSON locale files and flags those problems. It runs locally, so there is no upload endpoint. I am looking for blunt feedback on false positives and the checks that should come next.

## Chinese indie developer communities

Short version:

> 做了个很小的开发者工具：把源语言和目标语言的 JSON 丢进去，检查漏翻 key、空翻译、占位符不一致、英文未替换、文本过长。所有处理都在浏览器本地完成，不上传文件。现在只支持 JSON，想先验证这种发布前检查是否真的有人需要：https://yunyao-cyber.github.io/locale-preflight/

Question version:

> 你们发多语言版本时，会单独检查 locale 文件吗？我做了一个本地检查器，能发现缺 key、`{name}` 变成 `%s`、空翻译和明显的文本膨胀。想听听大家现在靠脚本、CI 还是人工截图处理这些问题。

## First-20 user search criteria

Look for public projects or posts that mention:

- `i18n pull request`
- `missing translation key`
- `locale JSON validation`
- `translation placeholder mismatch`
- `localization QA`
- `GitHub Action i18n`
- `React i18n missing keys`
- `Next.js locale files`

Qualify when:

- The project has at least two locale files
- The team accepts community contributions
- Releases appear to happen more than once a month
- The product has an interface, not documentation-only translations
- A public issue tracker is available for feedback

Do not collect private contact information or mass-message maintainers.

## Launch risks

- Do not imply the tool has YAML, XML, GitHub App, or automatic-fix support.
- Do not imply files are uploaded for analysis.
- Do not call unchanged strings errors; they are warnings.
- Do not claim existing customer adoption or benchmark results.
- Do not automate repository comments without maintainer consent.

## Behavioral metrics to watch

1. Successful sample checks
2. Real checks after replacing sample data
3. Markdown or JSON report exports
4. GitHub stars from relevant developer traffic
5. GitHub issues or messages describing repeated use or willingness to pay for CI
