# Blue Lock Builder

An unofficial, phone-first training squad builder for Blue Lock Project: World Champion. Open `index.html` in a browser. It has no build step or dependencies. It is kept out of search engines.

## How to use it

1. Load your bluelockdb export (`.json`) under **Your cards**. It is read on your device and saved in that browser only; nothing is uploaded, and no bluelockdb data is in this repository.
2. Pick the character you're training, the scenario and your friend's card level. Optionally say how much each stat matters.
3. **Best squad** shows the 4 support players, the friend to borrow, the 4 support cards and the Ex card that score highest, with each card's top abilities, any Special Events the squad triggers, and missing cards worth getting.

## How it scores

Every training ability on every card is read at that card's level from the export: Training, Drill and Constant boosts, growth rate up, Special Lecture Bonus, Training Bonus, Lecture and Special Training rates, Extra Bonus, Skill Level Up, drill Limit Breaks and, in the PLAN: FLOW scenarios, FLOW points. Each ability counts as a share of the best card of its kind (that card = 10 points). Stat boosts are weighted by the character's growth rate for that stat times your stat weights. How much each kind of ability counts against the others is an estimate, adjustable on the page. Squad slots and the no-repeat rule follow bluelockdb's Training Squad. Advisors aren't scored (the export has no advisor data).

## Saved data

`blueLockBuilder.v1.data` (your cards, compacted) and `blueLockBuilder.v1.prefs` (your choices). "Remove my cards from this browser" (two taps) deletes the first.

## Checks

```sh
node --test
```

`tests/engine.test.mjs` uses a small made-up fixture shaped like an export. It checks that abilities are read into kinds, that the export is compacted with owned cards and levels, that squads fill every slot without repeating a character and favour the stat the character grows best, that levels and stat weights change the result, and that FLOW and Special Events count only in PLAN: FLOW.

## History

This repository used to hold the Dokkan Build Finder (commit `a12cbdb`) and a PWC turn helper (commit `8b3392d`).
