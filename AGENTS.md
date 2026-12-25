# Project rules

- The product is the single file `index.html`: an unofficial Blue Lock Project: World Champion 5v5/10v10 online team builder (ratings first, then everything else; the training squad builder was removed at the owner's request). There is no build step and no dependencies. External resources come only from approved CDNs with pinned versions (today only Google Fonts). Card data comes from a bluelockdb export the user loads from their own device (owner-approved, 2026-12-12); it is kept only in that browser. Never commit bluelockdb data to the repo, and the page never fetches it. Add any other outside data source only with the owner's approval.
- Keep the calculation code in `<script id="engine">` pure (no DOM, storage or network), so `tests/engine.test.mjs` can load it. Page code goes in a second script.
- Game values must come from a checkable source, listed in the page's "How it decides" section. Otherwise make it an input and say it's an estimate.
- The site stays out of search engines: keep `<meta name="robots" content="noindex, nofollow, noarchive">` in the page.
- Storage keys start with `blueLockBuilder.` (old turn-helper data under `blueLockTurnHelper.` is left alone). Never delete or overwrite saved data without an explicit user action.
- Before finishing, run `node --test` and a browser check: no console errors, the page renders, no horizontal scroll at 390px, and (once anything is saved) save, load and reload work. Report the actual results.
- Work on a feature branch, then open a pull request and merge it to main once its checks pass (the owner asked for auto-merge on 2026-12-12). Pushing to main directly still needs the owner's go-ahead.
