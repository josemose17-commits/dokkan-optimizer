# Blue Lock Builder

An unofficial, phone-first training builder and team builder for Blue Lock Project: World Champion. Open `index.html` in a browser. It has no build step or dependencies.

## Status

Being rebuilt. The turn-by-turn helper was removed at the owner's request (it is in the git history at commit `8b3392d`). Coming next:

1. **Training builder:** the support cards and friend borrow that give a character the highest stats, from the cards you own.
2. **Team builder:** your strongest team for online competitions from your box.

## Checks

```sh
node --test
```

`tests/engine.test.mjs` loads the calculation code from `<script id="engine">` and checks that it stays free of page, storage and network code.

## History

This repository used to hold the Dokkan Build Finder (last version at commit `a12cbdb`) and then a PWC turn helper (commit `8b3392d`).
