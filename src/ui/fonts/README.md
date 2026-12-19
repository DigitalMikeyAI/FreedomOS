# Fonts

Self-hosted so the app makes no requests to outside font services.

| Font | File(s) | License |
| --- | --- | --- |
| Bricolage Grotesque (variable: weight 200-800, optical size) | `bricolage-grotesque-latin-opsz-normal.woff2` | `OFL-BricolageGrotesque.txt` |
| Figtree (variable: weight 300-900) | `figtree-latin-wght-normal.woff2` | `OFL-Figtree.txt` |
| DM Mono 400 and 500 | `dm-mono-latin-400-normal.woff2`, `dm-mono-latin-500-normal.woff2` | `OFL-DMMono.txt` |

All three use the SIL Open Font License 1.1, which allows bundling the fonts with
software as long as the copyright notice and license go with them. None of them
declares a Reserved Font Name.

Source: the Fontsource packages on npm (`@fontsource-variable/bricolage-grotesque`
5.3.2, `@fontsource-variable/figtree` 5.3.1, `@fontsource/dm-mono` 5.3.1),
Latin subset only. Downloaded 2026-12-19. They are loaded by the `@font-face`
rules at the top of `src/ui/styles.css`.
