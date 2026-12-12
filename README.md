# Blue Lock Turn Helper

An unofficial, phone-first helper for Blue Lock Project: World Champion training runs. Open `index.html` in a browser. It has no build step or dependencies.

## Status

Not ready yet. The page explains what it will do but gives no advice, because the training run's rules (turns, what each practice raises, stamina costs, fail rates, special training, match schedule) still have to be collected from a checkable source.

## Planned

1. Write down the training run's rules as data.
2. Load your cards from a bluelockdb collection code.
3. The turn screen: enter the turn, stamina and which cards sit on each practice; it picks a practice, rest or match, with a reason.
4. A run plan before you start: target stats and when to rest or save stamina.
5. Later: log runs and compare the advice with real results.

## Checks

```sh
node --test
```

`tests/engine.test.mjs` loads the calculation code from `<script id="engine">` and checks that it stays free of page, storage and network code.

## History

This repository used to hold the Dokkan Build Finder. It is still in the git history (last version at commit `a12cbdb`).
