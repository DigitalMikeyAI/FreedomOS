# Milestone 0.2B manual browser regression

Run the local development server with `npm.cmd start`, then complete these checks
in a desktop browser using only the keyboard where specified.

1. Open the home page and confirm the public empty-library state contains no seed
   titles, category counts, topic links, or draft summaries.
2. Search for `soil`, open each seed article URL directly, and confirm no article
   body or excerpt appears publicly. Confirm unknown IDs remain “not found.”
3. On a loopback origin, activate “Open editorial preview” deliberately. Confirm
   the red/yellow unpublished/unverified banner appears and remains present on
   home, category, topic, search, and direct article routes.
4. In preview, confirm all three seed drafts, related links, draft status, and
   pending-source warnings remain functional. Use Back/Forward between views.
5. Exit preview and confirm the same route returns to public mode without draft
   content. Reload and confirm preview was not persisted.
6. Open `#/article/%`, `#/category/%E0%A4%A`, and `#/topic/%ZZ`. Confirm each displays the
   invalid-address view, the page is not left busy, and “Return to the library” works.
7. Open search results, press Tab until “Skip to content” is focused, then press
   Enter. Confirm focus moves to the main content and the search route/results do
   not change.
8. Repeat the skip-link check from a preview article view and confirm the article remains
   displayed.