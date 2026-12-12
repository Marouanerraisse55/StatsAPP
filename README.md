# AUI Volleyball LiveStats

**Open it online:** https://tahirelgamrani.github.io/StatsAPP/ (GitHub Pages; matches are saved in the browser you use).

A personal, **local-only** volleyball stats console modeled on the NCAA LiveStats workflow, with the official NCAA box score. It is separate from the main AUI Athletics app. Nothing is hosted online: it runs on your laptop, and matches are saved in your browser.

## Run it (laptop)

```bash
npm install          # first time only (Node 20.19.4+ / 22 LTS)
npm run web          # opens http://localhost:8081 in your browser
```

Press **Ctrl + C** in Terminal to stop it. Use the same browser each time: your matches are stored there.

## How a match works

The console follows the NCAA LiveStats for Volleyball screen, in white and green:
menu bar (FILE · GAME · REPORTS · SETTINGS · HELP · Quick Print), game message and score status, pre-game countdown / set scores, scoreboard with SET n and END SET, CARDS · TIMEOUT · CHALLENGE, the court with BHE and POINT on each side, REPLAY, STEP BACK and the ACTION LOG.

1. **My team**: roster, scoreboard code and color (preloaded with AUI Women's Volleyball).
2. **New match**: home/visitor, opponent name, code, color and roster (one player per line, e.g. `12 Jane Doe MB`, or "Numbers only"), date, site, best of 5 or 3.
3. **Pre-game countdown**: set the time with the arrows, then **START** or **DISMISS**. Then press **Line Up**.
4. **Set lineup**: tap the jersey numbers on each team's side. They fill the six court boxes in order (top-left first); the small Roman numeral shows the court position (I serves). After six, the **LIBEROS** boxes appear (up to 2). Tap a box to take a player out, **RESET** clears a team, choose who serves first, then **CONFIRM**.
5. **Rally entry**: the bar next to STEP BACK tells you what comes next:

| Prompt | What you do | Keys |
|---|---|---|
| SERVE | In play / Ace / Error (server is taken from position I) | `Space` `A` `E` |
| RECEPTION | Tap (or type the number of) the passer, check the **serve zone** (1–6, pre-selected from where she stands), then rate the pass: 3 perfect · 2 good · 1 poor · 0 error (a 0 turns the serve into an ace and charges the passer a reception error) | jersey no., then `3` `2` `1` `0` |
| SET | Tap the setter, or No set (attack on the second contact) | no., `N` |
| ATTACK | Tap the attacker, check **attack from** zone 4 / 3 / 2 / back (pre-selected from where she stands), then Kill / Error / In play / Kill + block error; Free ball | no., `K` `E` `0`, `F`, `Tab` = other team |
| DIG | Tap the digger (then the set and the attack again), or No dig | no., `N` |
| BLOCKED? | After an attack error: tap 1–3 blockers (1 = block solo, 2–3 = block assists), or No block | no., `Enter`, `N` |
| ACE | After an ace: tap the passer charged with the reception error, or Team | no., `T` |

   - **Assists are automatic**: on a kill, the assist goes to the setter; with no set, to the player who passed or dug the ball (NCAA rule). The setter never gets an assist for her own kill.
   - **BHE** (either side): then tap the player. **POINT**: awards a point to that side.
   - **Substitution / libero**: tap a number on the bench, then the player on court it replaces. The libero only replaces a back-row player and comes out automatically when she would rotate to the front row.
   - **CARDS**: yellow or red, team or player (red = point to the opponent). **TIMEOUT** and **CHALLENGE** ask which team.
   - **REPLAY**: the rally is replayed and its stats are discarded. **STEP BACK** (`U`, `Backspace`, `Ctrl/Cmd+Z`) undoes the last action; any line of the ACTION LOG can be removed with ×.
   - When a set is won, **END SET** turns green: it opens the lineup for the next set.
6. **Two printable reports** (REPORTS menu, or the box score screen):
   - **Our team report**: individual statistics (NCAA box score), pass ratings, where we attack from (zones 4 / 3 / 2 / back), where our serves land and who served, our reception.
   - **Opponent scouting report**: key points, where they attack from and their attackers by zone, where they serve the most on our court and each server's favorite zone, and **who to serve**: their passers under our serve, weakest first (most reception errors and poor passes), with the top targets marked. Their box score is on page 2.
7. **Full box score / Quick Print**: the official NCAA Volleyball Detailed Box Score for both teams (ATTACK K E TA PCT · SET A · SERVE SA SE ATT · PASS RE RA · DEF DIG · BLOCK BS BA BE · GEN BHE PTS), team attacks per set, **pass rating per player (3 / 2 / 1 / 0 / ATT / AVG)**, total team blocks, side-out and point-scoring %, the short box score, the NCAA **statistics accuracy check** and the play-by-play. PDF and CSV export.

Stat rules follow the 2026 NCAA Volleyball Statisticians' Manual: PCT = (K − E) / TA; PTS = K + SA + BS + ½BA; team blocks = BS + ½BA; every ace is paired with a reception error, every blocked attack error with block solo/assists, and every blocking error with a kill.

The console is a laptop layout (at least 1180 px wide); on smaller windows it scrolls sideways.

## Publish (GitHub Pages)

`.github/workflows/pages.yml` builds the app (`npm run build:pages`) and publishes it to the `gh-pages` branch on every push to `main`. One-time setup in the repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages` / root**.

## Checks

```bash
npm run typecheck
npm run lint
```
