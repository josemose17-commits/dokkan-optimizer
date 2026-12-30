# Blue Lock Builder

An unofficial, phone-first team builder for Blue Lock Project: World Champion: the strongest 5v5 and 10v10 online teams from your cards. Open `index.html` in a browser. It has no build step or dependencies. It is kept out of search engines.

## How to use it

1. Load your bluelockdb cards file (`.json`) under **Your cards**. It is read on your device and saved in that browser only; nothing is uploaded, and no bluelockdb data is in this repository.
2. **Teams:** pick 5v5 or 10v10. For 5v5 you can ask for 1 or 2 teams (2 teams share no card, and no character unless you allow it). 5v5 picks its own shape from your cards (at least one FW, one MF and one DF, as the game requires), or you choose one; 10v10 picks a formation, or you choose one. Each player shows their rating there, what adds their points and a backup. Lock a card to keep it in, leave one out, or pick the captain yourself. Your saved bluelockdb teams are compared too.
3. **My cards:** tick the characters you own, and set any card's 5v5 tier or position. Changes save in this browser, so the file is only needed once, or for cards added to the game later. If you load a newer file, your changes here are kept, and a file with only a few cards (say, new releases) is added to what's saved. Levels are for your own record; they don't change the teams.
4. **Export what I own** (under Your cards) saves a `.json` file with what you own and your levels, in the same shape as a bluelockdb export's `owned` part plus a readable list. Loading it later (after the cards file, on any device) puts them back. Support cards and advisors you had saved are kept and exported, though the teams don't use them.
5. **Save this page with my cards** (under Your cards) saves one `.html` with the page, your cards and your settings in it. It opens without this site or the internet, and each copy keeps its own changes in the browser; save a new copy to keep them for good. The copy holds your card data, so never commit one here.

## How it scores

**5v5 plays every card in its listed position:** FW, MF or DF as on Game8's chart of recommended characters for each position in 5v5 (read from a screenshot on 2026-12-19 and all 47 of its 4- and 5-star pictures paired one to one with the game's card IDs by character, type and art). A card is only moved if the cards or locks leave no other way. The owner plays card 10007008 at FW, where the chart says DF. Cards the chart doesn't cover can play any rated position until you set them in My cards.

**5v5 then needs one of each type:** every team has one Speed, Technical, Physical, Kick Power and Intelligence player, even if others are rated higher. If the cards or locks can't do it, the page shows the closest team and says which type is missing. 10v10 doesn't use this.

**Then ratings:** the line-up with the highest total rating wins.

- **5v5:** each card's tier on a 5v5 tier list the owner supplied (a screenshot from 2026-12-25 whose source isn't named, matched to the game's card IDs by title, type and art): SSS 4, SS 3, S+ 2, S 1, not listed 0. The advisors on that list are left out, as they don't play. A tier counts in the roles the card is rated for, or the one Game8 or you put it in. Any card's tier can be changed in My cards.
- **10v10:** each card's rating at that exact position: S 7, A 6, B 5, C 3, none 0 (in proportion to bluelockdb's multipliers S ×1.2, A ×1.1, B ×1, C ×0.8, none ×0.5).

**Everything else decides between line-ups with the same team rating**, in points:

- **5v5 position points** (5v5 only): 10 in the listed position, or in any rated position for a card the chart doesn't cover yet; 4 for a card the chart leaves out (an estimate).
- **Skills:** each own and active link skill adds strength × trigger chance, sorted by its description into Shooting, Attacking, Passing, Defending, Second ball or General (the areas of bluelockdb's match-mechanics guide; the group matches one of bluelockdb's own effect tags for 209 of 212 link skills) and weighted by how much that kind counts at the position (the game's Help: forwards attack more, defenders defend more, midfielders both), against the most any of your cards' own skills score (up to 5 points each).
- **Captain:** a Physical, Technical or Speed type (the owner's rule): of those, the player who isn't a DF with the strongest Shooting and Attacking skills (up to 3 points).

**Team strategy:** every line-up gets a recommended strategy (both 5v5 teams, 10v10 and your saved teams). It doesn't change who plays, and how well each one fits is an estimate.

- **5v5** has three, as BoostRoom's team-building guide lists them: Shoot Aggressively From Range (Kick Power), Dribble Breakthrough (Speed, Physical) or Pass Priority (Technical, Intelligence). Half of the fit is the players' stats, half their Shooting, Attacking and Passing skills.
- **10v10** has its own five, from the game's Select Strategy screen: distance shots, passing, long passes to the front line, Central Attacks and Side Attacks. The fit averages the stats, the skills and the positions each one relies on, against an average team.

The weights above are estimates, adjustable on the page. 5v5 checks every line-up and shape. 10v10 starts from the highest-rated line-up for each formation (an exact assignment) and improves the points with repeated swap searches.

## Saved data

`blueLockBuilder.v1.data` (your cards, compacted) and `blueLockBuilder.v1.prefs` (your choices). "Remove my cards from this browser" (two taps) deletes the first.

## Checks

```sh
node --test
```

`tests/engine.test.mjs` uses a small made-up fixture shaped like an export. It checks that the export is compacted with owned cards and levels, that what you own exports and loads back, that your on-page changes survive a newer file, that skills are sorted by what they do (the opponent's side included), and that the team builder puts ratings first whatever the weights, rates 5v5 by the tier list (your own setting first) and 10v10 by the position played, follows Game8's 5v5 position (your own setting first), counts own and link skills by kind and position, ignores card stats, fills both modes with different characters, keeps locked and left-out cards, finds backups, picks the captain, picks the team strategy (three in 5v5, five in 10v10) from stats, skills and positions without changing the line-up, and builds two 5v5 teams with no shared card or character.

## History

This repository used to hold the Dokkan Build Finder (commit `a12cbdb`) and a PWC turn helper (commit `8b3392d`). Until pull request 55 the page also had a training squad builder (commit `f65be29`).
