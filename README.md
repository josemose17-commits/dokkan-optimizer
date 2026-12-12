# Blue Lock Turn Helper

An unofficial, phone-first helper for Blue Lock Project: World Champion training runs. Open `index.html` in a browser. It has no build step or dependencies.

## How to use it

Each turn of a training run, tap each drill in the game and type the gains it shows into that drill's boxes (the highlighted boxes are the stats that drill raises; tick "Show all 6 stats" if a drill shows others). Set your condition and the turn. It tells you which drill to pick, or to take a Break, or the Special Lecture, with a one-line reason. Save the turn and it moves to the next one.

It aims for the most total stats by the end of the run, every stat counted the same. A Break is suggested when raising condition is worth more over the following turns than the best drill now. How much condition changes gains, how long it lasts and how far a Break raises it are estimates you can change under Settings.

Not counted yet: matches, events, skills, FLOW points and support-card bonds.

Sources (listed on the page): Gamezebo's beginner guide (condition, Break, Special Lectures) and Boostroom's PWC training guide (the six stats and which stats each drill raises).

## Saved data

The run is stored in the browser under `blueLockTurnHelper.v1.run` and settings under `blueLockTurnHelper.v1.settings`. Only "New run" (tapped twice) clears a run.

## Checks

```sh
node --test
```

`tests/engine.test.mjs` loads the calculation code from `<script id="engine">` and checks that it stays free of page, storage and network code, adds up drills, picks the biggest, takes Special Lectures and suggests a Break only when it pays.

## History

This repository used to hold the Dokkan Build Finder. It is still in the git history (last version at commit `a12cbdb`).
