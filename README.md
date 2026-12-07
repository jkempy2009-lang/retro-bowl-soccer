# Retro Prem

A retro pixel-art football (soccer) management game set in the 2026-27 Premier League. You manage the club off the pitch and play your team's attacks on it. It's plain HTML5 with no build step and no image or audio files.

## Play

Open `index.html` in a browser, or serve the folder with any static host (GitHub Pages works).

## How it works

- **Season:** 20 clubs play a double round robin of 38 rounds. There are no play-offs or finals: the table after round 38 is final. The top four qualify for the Champions League, fifth for the Europa League and the bottom three go down.
- **Matches:** your attacks are playable and the opponent's attacks are simulated, shown as a ticker. You can **sim an attack**, **sim the rest of the match**, **sim the whole match**, **sim 5 rounds** or **sim to season end**.
- **Controls:**
  - Drag from your player to a spot to pass there. Short passes go along the ground; long ones are lofted to land on the spot.
  - Drag into the goal mouth to shoot.
  - Hold anywhere else, or use WASD or the arrow keys, to run. Space kicks towards the mouse.
  - Better-rated players are faster and more accurate. Better defences press and tackle harder, and their keepers save more.
- **Star players:** earn Coaching Credits (CC) from wins, home crowds, press conferences and season bonuses. Spend them on players from the transfer list, which refreshes every round and includes ★ marquee players. You can sell players for CC.
- **Contracts (no wages):** there is no wage budget, so the only squad limit is 20 players. Every player has a contract of 1–4 years. In a player's final year they show as EXPIRING, and you can renew them for CC: half their transfer price, for 3 more years, or 2 if they're 31 or older. The season-end screen gives you a last chance to renew. Anyone left unrenewed leaves on a free transfer.
- **Facilities (levels 1–10):** upgrading from level L to L+1 costs 6×L CC, so 270 CC takes one facility from 1 to 10. The Facilities screen shows the current and next-level effect.
  - Training: a level-up every 12 XP at level 1, down to every 3 XP at level 10, plus up to +6 extra growth each summer.
  - Medical: injury risk falls from 100% to 10% of the base rate, and players heal 1–4 games per round.
  - Stadium: +1 CC per home match for every 2 levels (+5 at level 10).
  - Scouting: the transfer list grows from 6 to 14 players. The chance of a star rises from 18% to 70%, star ratings go up to 97, and youth players come up rated as high as 80.
- **Squad life:**
  - Players gain XP and level up towards their potential.
  - Players get injured, age, and retire.
  - The academy sends up youth players each summer.
  - Morale and fans react to results and press-conference answers, and morale affects team strength.
- **All-time stats:** the Club tab lists your all-time top scorers and most appearances for the whole save. That includes players who have since been sold, left on a free or retired, each with a status. Saves from before this feature are filled in from the current squad's records.
- **Line-ups:** 12 positions: GK, CB, LB, RB, DM, CM, AM, LM, RM, LW, RW and ST. The LINEUP tab offers 7 formations, each with its own attack/defence trade-off: 4-3-3, 4-4-2, 4-2-3-1, 4-5-1, 3-5-2, 3-4-3 and 5-3-2. You pick every slot yourself, or turn auto-pick on. Players lose rating out of position: -2 in a related role, -4 elsewhere in their area of the pitch, -9 outside it and -25 for a keeper swap. Injured starters are covered automatically, and your attacks in matches use your actual front players and their lanes.
- **Spending CC:**
  - Per player, under MANAGE: private coaching (+1 OVR), elite mentor (+3 potential), rushing back from injury, retraining to a new position, renewing and selling.
  - CLUB SHOP: team bonding (+morale), fan festival (+fans), squad training camp (+XP), set-piece coach (+1 attack next match), opposition analysis (-1 opponent attack), re-scouting the transfer list, star hunt (a guaranteed star) and wonderkid search (a top prospect).
  - Facilities: 14 in total, each up to level 10 and grouped into Player Development, Matchday Performance, Recruitment and Club & Fans. The seven added last are Fitness Centre (faster players), Shooting Academy (better finishing), Goalkeeping School (concede less), Recruitment Office (cheaper signings, better sale prices), Commercial Department (CC every match), Supporters' Club (fans) and Media Centre (press conferences). The squad limit is 24.
  - Specialist upgrades: 21 one-off projects, such as a Cryotherapy Unit, Safe-Standing End, Set-Piece Analyst or Club TV Channel. Each unlocks when its facility reaches level 4, 5 or 8, and each adds a unique perk.
- **Elite facilities:** every facility goes up to level 20. Levels 11–20 are elite tiers that keep improving each effect, with diminishing returns and caps, and cost more. There are 49 specialist upgrades: 28 elite projects unlock at levels 12 and 18, such as the AI Match Engine, Stadium Naming Rights and the Global Streaming Deal.
- **Manager (MANAGER tab):** six coaching skills from level 0 to 10: Tactics, Motivation, Negotiation, Youth Development, Man-Management and Set-Piece Coaching. Your manager rating goes from ROOKIE to LEGENDARY.
- **Player traits (MANAGE):** each player can learn up to 3 of 10 traits: Speedster, Clinical Finisher, Playmaker, Rock, Engine, Leader, Iron Man, Versatile, Shot-Stopper (goalkeepers only) and Set-Piece Specialist. Traits affect slot ratings, team strength, simulated chances and the playable attacks, and each extra trait costs 50% more.
- **Retirement:** nobody retires before 35. From 35, the chance depends on form: how far a player has fallen from his career-best rating, how much he played last season and whether he's still good enough for the top level. Elite players who are still starting can play on into their late 30s, especially with Sports Science investment, while fading bench players retire quickly. Each veteran's MANAGE window shows his retirement risk for the coming summer.
- **Board:** each season has an objective based on squad strength. Miss it badly and you're sacked.

## Team strength

`js/data.js` gives each club an attack and a defence rating on the same scale as player ratings. The ratings blend squad quality with form from the start of 2026-27, so you can tweak them there. Your own club's strength is calculated from its best XI (4-3-3), so signings change it directly.

Match results come from a Poisson goals model. `node test/sim.js 300` simulates seasons with every club run by the computer and prints average points, title and relegation odds, goals per game and home win rate. Currently the champion averages about 83 pts and 18th place about 36, with 2.9 goals per game and 45% home wins.

## Notes

The 20 clubs are the real 2026-27 Premier League line-up. Player names are randomly generated and fictional. Retro Prem is an unofficial fan project: it isn't affiliated with the Premier League or any club.
