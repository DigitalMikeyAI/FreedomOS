# Milestone 0.1 manual browser regression

Run the local development server with `npm.cmd start`, then complete these checks
in a desktop browser using only the keyboard where specified.

1. Open home, category, topic, article, and search routes. Confirm each view loads
   and browser Back/Forward restores the preceding view.
2. Open `#/article/%`, `#/category/%`, and `#/topic/%`. Confirm each displays the
   invalid-address view, the page is not left busy, and “Return to the library” works.
3. Open search results, press Tab until “Skip to content” is focused, then press
   Enter. Confirm focus moves to the main content and the search route/results do
   not change.
4. Repeat the skip-link check from an article view and confirm the article remains
   displayed.