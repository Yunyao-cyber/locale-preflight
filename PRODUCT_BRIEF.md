# Locale Preflight — MVP Product Brief

## One-line promise

Catch broken translations before they ship.

## Product

Locale Preflight is a local-first web tool that compares a source locale file with a translated locale file and reports issues that commonly ship as localization bugs.

The MVP is a static website. Locale files stay in the browser and are never uploaded.

## Target user

- Indie SaaS and app developers with two or more interface languages
- Small product teams without a dedicated localization manager
- Open-source maintainers accepting translation contributions
- Teams already using JSON locale files in React, Next.js, Vue, Flutter web, or similar stacks

## Problem

Translation files often break in ways a normal translator or generic AI translation cannot catch:

- A target locale is missing a recently added key
- A target locale contains obsolete extra keys
- `{name}` becomes `%s`, so interpolation fails
- A translation is empty
- A value was copied but not translated
- A translated label becomes too long for a button

## MVP scope

Accept two JSON files:

1. Source locale
2. Target locale

Support both flat and nested JSON. Flatten nested keys with dot notation.

Run these checks:

- Missing keys in target
- Extra keys in target
- Empty target values
- Placeholder sets that differ between source and target
- Identical source and target values
- Suspiciously long target values

Output:

- Health score from 0 to 100
- Counts for each issue category
- Filterable issue list
- Copyable Markdown report
- Downloadable JSON report
- Example dataset for instant evaluation

Do not include in the first release:

- Translation generation
- User accounts
- File uploads to a server
- Payment
- GitHub OAuth
- Dashboards
- YAML, XML, `.strings`, or Android XML parsing
- Automatic source-code scanning

## Placeholder rules

Extract and compare:

- `{name}`
- `{{name}}`
- `%s`, `%d`, `%f`
- `%1$s` style positional placeholders
- `%(name)s`

Escape sequences such as `{{escaped}}` should be treated conservatively. False positives are preferred over destructive automatic fixes.

## Scoring

Start at 100 and subtract:

- Missing key: 5 points per issue, capped at 50
- Placeholder mismatch: 5 points per issue, capped at 40
- Empty value: 3 points per issue, capped at 20
- Extra key: 1 point per issue, capped at 10
- Identical value: 1 point per issue, capped at 10
- Suspicious length: 1 point per issue, capped at 10

Clamp the final score to 0–100.

## Design direction

- Developer-tool aesthetic, not a generic AI SaaS page
- Editorial, precise, trustworthy
- Strong first-screen promise and immediate working demo
- Local-only privacy message visible above the fold
- No fake logos, testimonials, customer counts, or benchmark claims
- Mobile responsive
- Accessible labels and keyboard-friendly controls

## Launch

- Public GitHub repository
- GitHub Pages URL
- MIT license
- README with product purpose, local setup, test command, and privacy statement
- Launch copy for GitHub, Product Hunt, Reddit, and Chinese indie developer communities
- Public feedback path through GitHub Issues

## Acceptance criteria

- User can load two JSON files or paste JSON text
- User can run a check without a server
- Example data demonstrates every supported issue category
- Nested JSON keys are flattened correctly
- Placeholder mismatches are detected without executing user content
- Report can be copied and downloaded
- All automated tests pass
- Production build loads from a static file server
- The deployed page renders without console errors
- No user content is sent over the network

## 7-day validation threshold

- At least 10 real scans by people other than the builder
- At least 3 explicit repeat-use signals
- At least 1 explicit willingness-to-pay signal for GitHub Action or PR checks
- Any automatic fixes must not proceed without human confirmation

If the threshold is not met, do not build GitHub OAuth or billing. Either narrow the tool to a free developer utility or stop.
