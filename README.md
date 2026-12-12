# Blue Lock Builder

An unofficial, phone-first builder for Blue Lock Project: World Champion: the training squad that gives a character the highest stats, and the strongest 5v5 and 10v10 online teams from your cards. Open `index.html` in a browser. It has no build step or dependencies. It is kept out of search engines.

## How to use it

1. Load your bluelockdb exports (`.json`) under **Your cards**: the cards file and, optionally, the advisors file (together or one at a time, in any order). It is read on your device and saved in that browser only; nothing is uploaded, and no bluelockdb data is in this repository.
2. Pick the character you're training, the scenario and your friend's card level. Then pick a goal: **Most total stats**, **Team position** (double the stats for the position your best 5v5 or 10v10 line-up plays this character, or for FW, MF or DF), or **Custom** stat weights. The "What it's chasing" bar shows how much each stat counts.
3. **Best squad** shows the 4 support players, the friend to borrow, the advisor, the 4 support cards and the Ex card that score highest, with each card's top abilities, any Special Events the squad triggers, and missing cards worth getting.

4. **Online team** (second tab): pick 5v5 or 10v10 (and a formation, or "Best formation"). It shows the line-up, each player's role stats and position rating, the link skills that switch on, and how your saved bluelockdb teams compare.

## How it scores

Every training ability on every card is read at that card's level from the export: Training, Drill and Constant boosts, growth rate up, Special Lecture Bonus, Training Bonus, Lecture and Special Training rates, Extra Bonus, Skill Level Up, drill Limit Breaks and, in the PLAN: FLOW scenarios, FLOW points. Each ability counts as a share of the best card of its kind (that card = 10 points). Stat boosts are weighted by the character's growth rate for that stat times the goal's weight (Team position counts the role's stats double: FW Kick Power, MF Speed + Technical, DF Physical + Intelligence). How much each kind of ability counts against the others is an estimate, adjustable on the page. Squad slots and the no-repeat rule follow bluelockdb's Training Squad. The advisor comes from the advisors export and can't be the same person as a player.

Online team: FW uses Kick Power, MF Speed + Technical, DF Physical + Intelligence (as a share of the best card in the file), times the position rating (S ×1.2, A ×1.1, B ×1, C ×0.8, none ×0.5), plus each active link match skill (strength × trigger chance × the link weight, default 0.2). Slots, formations and these values follow bluelockdb's Team Builder. 5v5 checks every line-up; 10v10 uses repeated swap searches per formation. Card levels aren't applied to match stats; cards whose stats in the export are on a far larger scale keep their shape at a typical total.

## Saved data

`blueLockBuilder.v1.data` (your cards, compacted) and `blueLockBuilder.v1.prefs` (your choices). "Remove my cards from this browser" (two taps) deletes the first.

## Checks

```sh
node --test
```

`tests/engine.test.mjs` uses a small made-up fixture shaped like an export. It checks that abilities are read into kinds, that the export is compacted with owned cards and levels, that squads fill every slot without repeating a character and favour the stat the character grows best, that levels, stat weights and the Team position goal change the result, that FLOW and Special Events count only in PLAN: FLOW, and that the team builder keeps match data, rescales out-of-scale stats, fills 5v5 and 10v10 with different characters in rated positions and counts link skills by mode.

## History

This repository used to hold the Dokkan Build Finder (commit `a12cbdb`) and a PWC turn helper (commit `8b3392d`).
