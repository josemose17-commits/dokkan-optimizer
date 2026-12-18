# Blue Lock Builder

An unofficial, phone-first builder for Blue Lock Project: World Champion: the training squad that gives a character the highest stats, and the strongest 5v5 and 10v10 online teams from your cards. Open `index.html` in a browser. It has no build step or dependencies. It is kept out of search engines.

## How to use it

1. Load your bluelockdb exports (`.json`) under **Your cards**: the cards file and, optionally, the advisors file (together or one at a time, in any order). It is read on your device and saved in that browser only; nothing is uploaded, and no bluelockdb data is in this repository.
2. Pick the character you're training, the scenario and your friend's card level. Then pick a goal: **Most total stats**, **Team position** (double the stats for the position your best 5v5 or 10v10 line-up plays this character, or for FW, MF or DF), or **Custom** stat weights. The "What it's chasing" bar shows how much each stat counts.
3. **Best squad** shows the 4 support players, the friend to borrow, the advisor, the 4 support cards and the Ex card that score highest, with each card's top abilities and training cards, any Special Events the squad triggers, and missing cards worth getting. If no one can lend the friend card, it lists up to 4 backup friends (each a different character), with the points you'd lose and anything else in the squad to change. **Can't borrow** takes a character out of the friend picks until you choose **Show all again**.

4. **My cards** (third tab): tick the cards you own and set their levels; each card shows its match stats, positions, growth and abilities at that level. Changes save in this browser and both builders use them, so the file is only needed once, or for cards added to the game later. If you load a newer file, your changes here are kept, and a file with only a few cards (say, new releases) is added to what's saved.
5. **Online team** (second tab): pick 5v5 or 10v10. For 5v5 you can ask for 1 or 2 teams (2 teams share no card, and no character unless you allow it; it aims for the highest combined total). 5v5 picks its own shape from your cards (at least one FW and one DF), or you choose one; 10v10 picks a formation, or you choose one. Each player shows their level, position rating, the stats that count, their own skills and a backup. Lock a card to keep it in, or leave one out. The captain (leftmost slot, starts with the ball at kickoff and on restarts) is the best ball carrier who isn't a DF; you can pick one yourself. You can change what each position counts and how much skills count. Your saved bluelockdb teams are compared too.

## How it scores

Every training ability on every card is read at that card's level from the export: Training, Drill and Constant boosts, growth rate up, Special Lecture Bonus, Training Bonus, Lecture and Special Training rates, Extra Bonus, Skill Level Up, drill Limit Breaks and, in the PLAN: FLOW scenarios, FLOW points. Each ability counts as a share of the best card of its kind (that card = 10 points). Stat boosts are weighted by the character's growth rate for that stat times the goal's weight (Team position counts the role's stats double: FW Kick Power, MF Speed + Technical, DF Physical + Intelligence). How much each kind of ability counts against the others is an estimate, adjustable on the page. Squad slots and the no-repeat rule follow bluelockdb's Training Squad. The advisor comes from the advisors export and can't be the same person as a player.

Training cards: the Special Training cards each support player, friend, support card and Ex card brings are read from their descriptions in the export: the stats each raises, its size (such as "200% of a regular Training Card"), its unlock level and tier, guaranteed turn extensions and FLOW points. A card counts its size times how much of what you're chasing it trains, against the biggest training card in the file, times its weight (1, adjustable). Estimates: older "20x a Gold Training Card" cards count as 200%, Card Union cards half, once-a-run cards a third, and each guaranteed extra turn like half a regular training. Saved data from before this needs the file loaded once more.

Online team: a card's match stats are its base stats plus its level curve (your level from the file, else 50), as bluelockdb's card pages show them. Each role counts a stat mix built on bluelockdb's match mechanics (Kick Power for shots; Speed + Technical for shot blocks; Physical for loose balls; Speed, Physical or Technical for dribble duels), as a share of the best card in the file for that role at max level, times the position rating (S ×1.2, A ×1.1, B ×1, C ×0.8, none ×0.5). Each card's own match skills and active link skills add strength × trigger chance × a weight (0.025 own, 0.05 links, kept low because stats work in every play and skills trigger only now and then), scaled ×0.5–1.1 by the player's Intelligence against the team average. The mix, the weights and the Intelligence curve are estimates, adjustable on the page. 5v5 checks every line-up and shape; 10v10 uses repeated swap searches per formation. Cards whose stats in the export are on a far larger scale keep their shape at a typical total.

## Saved data

`blueLockBuilder.v1.data` (your cards, compacted) and `blueLockBuilder.v1.prefs` (your choices). "Remove my cards from this browser" (two taps) deletes the first.

## Checks

```sh
node --test
```

`tests/engine.test.mjs` uses a small made-up fixture shaped like an export. It checks that abilities are read into kinds, that the export is compacted with owned cards and levels, that squads fill every slot without repeating a character and favour the stat the character grows best, that levels, stat weights and the Team position goal change the result, that FLOW and Special Events count only in PLAN: FLOW, that training cards are read from their descriptions and count by level, tier and stats, that backup friends are other characters, and that the team builder keeps match data, rescales out-of-scale stats, fills 5v5 (in a shape it picks) and 10v10 with different characters in rated positions, counts link skills by mode, adds level curves to stats, keeps your on-page card changes when a newer file loads, counts own skills by Intelligence, keeps locked and left-out cards, finds backups, picks a non-DF ball carrier as captain (first in the line-up), follows an edited position stat mix, and builds two 5v5 teams with no shared card or character.

## History

This repository used to hold the Dokkan Build Finder (commit `a12cbdb`) and a PWC turn helper (commit `8b3392d`).
