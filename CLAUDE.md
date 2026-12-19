# FreedomOS

An AI-assisted land planner and self-reliance guide. A person describes their land, goals and time; the app builds a first-year plan, teaches each step from checked sources, and tracks the seasons. The Freedom Library is where its knowledge comes from.

Plain HTML, CSS and JavaScript (ES modules). No frameworks, no build step, no dependencies. Keep it that way unless the owner says otherwise.

## Who you are working with
The owner (Mikey) is new to coding. Explain every step in plain words, as if to a smart ten-year-old. Define any technical word in one line the first time you use it. Say what you are about to change and why before you change it. Give exact commands to paste into Windows PowerShell. Use `npm.cmd`, not `npm` (PowerShell blocks npm.ps1). Never paste the `PS C:\...>` prompt into a command.

## Commands
- Run all tests: `npm.cmd test` (must end with `# fail 0`)
- Open the site: VS Code Live Server (port 5500) or `npm.cmd start`
- Check what blocks an article from publishing: `node tools/check-article.js <slug>` (read-only)

## Where things are
- `src/library/` the trust rules: schema, evidence, editorial, integrity (fingerprints), authorization, catalog, reader-projection, preview
- `src/content/` articles, `sources.js` (source records and checks), `editorial-records.js` (reviews and publish decisions, empty on purpose)
- `src/ui/` render.js and styles.css; `src/app.js` and `src/main.js` wire it together
- `test/` and `test-support/` tests and fixtures; `docs/` the policy docs (read `docs/knowledge-integrity.md` before touching src/library)
- `docs/prototype/land-planner-prototype.html` the clickable planner prototype: questionnaire, plan rules, frost calendar, design

## Rules that must not be broken
1. Trustworthy before intelligent. The app must stay useful with no AI at all.
2. Never invent sources, source checks, reviews, approvals or publish decisions. A source counts as verified only after a person read it and a passing check was recorded. Placeholders never count as evidence.
3. The public only ever sees what `authorizePublication()` allows (through `reader-projection.js`). Do not add a second path that shows articles or source details.
4. The article fingerprint covers the article and its exact source records. Changing content changes the fingerprint and voids old approvals. That is intended.
5. Never weaken, skip or delete a test to make it pass. Find out why it fails.
6. Safety topics (digging and utilities, soil contamination, water, animals, food) need real sources. Do not write health or safety advice from memory.
7. Plan rules are plain if/then logic: traceable, tested, no hidden AI. The AI mentor comes later and may only answer from approved lessons.

## Workflow
- One task per session. Start big tasks by explaining the plan and waiting for the owner's OK (plan mode).
- Work on a branch: `git switch -c short-name`. Small commits with messages like `feat: ...` or `fix: ...`.
- Before any commit: run the tests and show the owner `git status` and a plain summary of what changed. Push only when asked.
- Anything inside `src/library/` needs an explained plan and approval first.
- `main_backup.js` is a stray file. Ignore it and never commit it.
- Windows line-ending warnings (LF/CRLF) are harmless.

## Product direction
Questionnaire, then a year-one plan, then a season tracker, then the grounded AI mentor. The library feeds all of it. Lessons appear in a plan as published only when they passed review; otherwise label them "in review" or "planned". First next step: port the prototype into `src/` (questionnaire, plan rules in `src/plan/`, tests for the rules) and restyle the whole app to match its look.

## Design direction (the app must not look like a government page)
- Feel: a bold field guide. Dark topographic hero with animated contour lines, then bright, season-coded planning pages.
- Colors: forest `#0F2A1B` (hero), sage page `#EEF3E4`, leaf `#2A7A4B`, lime `#C6EA6B` (highlight), sun `#FFB22E` (primary button). Seasons: spring `#9ED36A`, summer `#FFC53D`, fall `#EC7A42`, winter `#86B0D6`. Frost status: frozen `#86B0D6`, risk `#F2CE63`, free `#79C27E`.
- Type: Bricolage Grotesque (headings, heavy), Figtree (body), DM Mono (small labels in capitals).
- Always keep: light and dark themes through color tokens, phone-first layout, 44px tap targets, visible keyboard focus, respect for reduced motion, no emoji as icons.
- Reuse the tokens and components in the prototype file rather than inventing new ones.
