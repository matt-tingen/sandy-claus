# Sandy Claus

A game for the winter + beach game jam. Santa relaxes on the beach, but wishlists keep arriving, so the elves packed him a Porta-Desk. The order loop is like Cook, Serve, Delicious. Judging each kid as naughty or nice is like Papers, Please.

## Rules

- There are 24 shifts, Dec 1 to Dec 24. Santa is on vacation, so he only checks in for one hour, 10 to 11 AM (60 seconds). There is no hard time limit: a shift ends when its pile of letters is done.
- Dec 1 is the tutorial. Its clock slows down as it nears 11 AM and never gets there, so the player cannot be late.
- A new game starts with a handwritten letter from **Mrs. Claus** on the beach: the elves need Santa, one hour a day. When the game ends, she writes again: a thank-you for a win, or a kind note for a loss (Spirit ran out, or Santa quit).
  - Her letters are on her own letterhead (her name between holly sprigs, the Claus Cottage address, a red and green rule). Each one comes in an airmail envelope that slides in address up, with a stamp and a North Pole postmark. Tap or click and it turns over, the sealed flap opens, and the letter slides out folded in thirds, a little askew, while the envelope drops away. The letter squares up, then its top and bottom panels snap open. Each step has its own sound. The open letter then slides up, and the button shows below it.
- Everything during a shift happens on Santa's **Porta-Desk**, seen from above: varnished planks in staggered boards (growth rings, cathedral grain, pores and the odd knot) in a wooden rim with brass corners and a brass nameplate, under the soft, swaying shadow of a palm. Every control is a real thing on the desk:
  - a tear-off calendar for the date, and a sand timer for the shift: the sand runs out at 11 AM; past 11 Santa shakes the empty timer in bursts;
  - the Spirit and Stress meters are glass thermometers on enamel plates;
  - a label-maker strip counts the letters (LETTER 3 OF 12), and the next letters lie in a wooden in-tray;
  - the Elf Report is typed on a clipboard;
  - the options are wooden rubber stamps, the current step is on a strip of masking tape, and buttons are index cards pinned to the desk.
- Each shift starts with the **memo from the Head Elf**, typed on a typewriter on letterhead and clipped (each letter strikes a little off its line, with uneven ink), with a sticky note on how to play on the first days. New things are typed in red. The rules are the Head Elf's too: a spiral notebook page.
- Each shift has a fixed pile of letters. You answer them one at a time, in order.
- Two meters carry over from one shift to the next. The player sees only the thermometers, never the numbers below:
  - **Christmas Spirit** starts at 80, max 100. The right toy for a nice kid adds 1. Right coal adds nothing. Coal for a nice kid costs 20. A wrong order (toy, color or add-on) costs 10, also for a naughty kid. An age-rated toy for a kid who is too young costs no Spirit. At 0, Christmas is ruined and you lose.
  - **Santa's Stress** starts at 0, and Santa quits at 50. Each minute past 11 AM adds 2. A toy for a naughty kid adds 5. An age-rated toy for a kid who is too young adds 5. Penalties add up (a wrong toy for a naughty kid costs 10 Spirit and adds 5 Stress). Finishing by 11 AM takes off 5, plus 1 per minute left. Before 11 AM, while Spirit is 100, each minute takes off 1. One game minute is one real second.
- Past 11 AM the sand timer is empty and Santa shakes it, the Stress label flashes, and Santa grumbles about the beach time he is missing ("This is cutting into my spikeball time."). Each line comes with a recorded grumble.
- Each letter comes with an **Elf Report**: the kid's real name, real age, and ✓/✗ behavior entries.
- Letters look handwritten on real paper. The inbox is a pile of the next letters; an answered letter slides off the pile.
  - The handwriting matches the kid's real age (from the Elf Report), also on forged letters. Younger kids write bigger and less evenly, and make more spelling mistakes. With pen or crayon a mistake is scratched out and the word is written again after it; with pencil it is erased and written over. Toy, color and add-on words and the signature are never misspelled.
  - Ink (pen, pencil, crayon) and paper (notebook, spiral, index card, sticky note, stationery, scrap, construction paper) lean a little with age. Letters can be folded or crumpled (younger kids crumple more), and any corner can be dog-eared. Dog-ears never cover the writing.
  - Toy, color and add-on words are in their own ink: a color in its own color, toys in purple, add-ons in orange.
- The order is **Toy → Color → Add-on**. The last pick sends the gift.
  - Each pick is a rubber stamp on the letter (the toy in red ink, the color in its own paint, the add-on in blue, coal in black), with a heavy stamp sound. Stamps go in the blank space below the writing when there is room, and leave with the letter.
  - Picking a toy means the kid is nice.
  - **🪨 coal** sits in the toy grid as one more option. Pick it for a naughty kid. It is sent at once.
  - Kids are naughty by count, by a lie (from Dec 7), by animal ✗ that count double (from Dec 16), by a forged age (from Dec 18), or by a second letter (Dec 24). On average a third of the kids are naughty; each letter that is not set by the new rule is naughty by chance, so a pile can have more or fewer.
- Each day builds a deck of its letters, then shuffles it, so no letter is more likely at any place in the pile. The rule that is new today is tested by at least two letters, and each new toy is asked for at least once. Each new age-rated toy is asked for by at least one kid under its age and one at or over it. Other kids who ask for an age-rated toy are under its age about half the time. The other letters are random, so older rules come up often but not always. No two kids in a pile share a name, except for a second letter.
- Two letters in a row never use the same wording (opening or closing).
- Buttons keep fixed places as the catalog grows, for muscle memory: the toy grid is always 5 × 2 with coal in the last place, and the add-on row always has ribbon, bell, power pack, none in that order. Places for options that are not there yet (or do not fit the toy) stay empty.
- Picks are final. There is no undo.
- After each shift, Santa fills in his **time card** by hand: gifts, coal, mistakes and the log-off time, and a rubber stamp says how it went (SHIFT OVER, OUT OF SPIRIT, SANTA QUIT, CHRISTMAS SAVED). **Review mistakes** steps through each wrong letter: the letter with its stamps and the report, and a correction slip with what was sent, the right call, and why. The next shift starts only from its card, never from a stray click.
- After the last shift (or a loss) and Mrs. Claus's letter, a results card sums up the run for screenshots: a Santa nickname, 0–3 stars, shifts done, letters, mistakes, accuracy, average and fastest letter time, overtime, and shifts done by 11 AM.
- Progress is saved in the browser (`localStorage`). After a reload, the title offers **Continue** or **New game**. A shift in progress comes back paused, at the same letter and time.
- Sound and music are made in the browser with Web Audio. The music is "Jingle Bells" (public domain) as a calypso on steel drums; it speeds up while Santa works past 11 AM. Sound effects play for stamps, gifts, coal, mistakes, the 11 AM chime, Santa's grumbles, and the end of each shift. **Sound** and **Music** switches are on the title screen and the pause card; the choice is saved. Browsers start audio only after the first click, tap or key.
- On the win screen (the results after Dec 24 is done), the music stops. Gentle waves loop instead, and Santa sighs a relieved "Ahhh". These two, Santa's grumbles, the three stamp hits (from two stamp recordings, never the same hit twice in a row, each a little different in pitch, loudness, grit, start and length), and the envelope and paper sounds of Mrs. Claus's letters are CC0 recordings from Freesound (`src/sounds/SOURCES.txt`); they follow the **Sound** switch.
- **Rules** on the pause card shows the rules in force and the toy catalog: age rating and add-ons for each toy.

Rules are cumulative: once in force, a rule stays for the rest of the game. A new rule gets a short pile, and a busy day with a bigger pile and nothing new comes after a few days of new things.

| Shift | New this shift |
|---|---|
| Dec 1 | Tutorial, with the slow clock. Nice if ✓ ≥ ✗. Toys: bear, train. |
| Dec 2 | The clock runs normally. |
| Dec 3 | New toy: robot. |
| Dec 4 | Busy day. |
| Dec 5–6 | Colors. |
| Dec 7–8 | A claim in the letter that the report contradicts means naughty. |
| Dec 9 | Busy day. |
| Dec 10 | Age-rated toys (a kid who is too young gets the junior toy, same color). New toy: drone (10+). |
| Dec 11 | New toy: sled. |
| Dec 12 | New toy: game console (8+). |
| Dec 13 | Busy day. |
| Dec 14 | Add-ons (each toy only takes the add-ons that fit it, so no power pack on plush). |
| Dec 15 | New toys: unicorn, penguin. |
| Dec 16 | ✗ entries that involve an animal count double. |
| Dec 17 | Busy day. |
| Dec 18 | Forged letters (the age on the letter is higher than on the report) mean naughty. Kids never change their name. |
| Dec 19 | New toy: hoverboard (8+, younger kids get a sled). |
| Dec 20–23 | Busy days; the piles grow to 15 letters. |
| Dec 24 | Second letters: a nice kid writes again later in the pile, for a different toy. The second letter gets coal. 18 letters. |

Toys never change during a shift. The morning memo lists each new toy with its age rating. On the first add-on day it also shows which add-ons fit which toys.

**New Game+** unlocks after a win (the unlock is saved in the browser). It shows on the title screen and on the win screen. In New Game+:
- every rule and toy is in force from Dec 1;
- the Dec 1 clock runs normally;
- toy, color and add-on words are in plain ink and lowercase, like the rest of the letter;
- piles are 1.5 times as big (9 letters on Dec 1, 27 on Dec 24).

## Controls

The hotkey for each option is its first letter. In each button label, the hotkey letter is bold and underlined. You can tap or click a button instead of pressing its key.

Prompts follow the input method: touch, or mouse and keyboard. With touch, everything says "tap". With mouse and keyboard, menus say "click" and the game says "press" (hotkeys). The last input decides; before any input, a coarse pointer (phone, tablet) means touch.

| Step | Keys |
|---|---|
| Toy | **B**ear, **T**rain, **R**obot, **S**led, **U**nicorn, **D**rone, **H**overboard, **G**ame console, **P**enguin, **C**oal |
| Color | **R**ed, **G**reen, **B**lue |
| Add-on | **R**ibbon, **B**ell, **P**ower pack, **N**one |
| Rulebook | **?** pauses and opens it. On the pause card, **?** or the **Rules** button opens it; **?** or Esc closes it. |
| Pause | **Space** or **Esc**, or the **Pause** button. Space or Esc also resumes. The pause screen hides the letter and report. The game also pauses when the tab is hidden. **Restart game** on the pause card asks for confirmation. |

Menus (title, Mrs. Claus's letters, memo, summary, review, results, pause card buttons) have no keyboard shortcuts: use the mouse or touch.

## Development

```sh
npm install
npm run dev
```

URL parameters for testing:
- `?day=N` starts on shift N (1–24), without Mrs. Claus's first letter.
- `?speed=N` makes the shift clock N times faster.
- `?win` makes a new game go straight to the win screen (all shifts done by 11 AM, no mistakes).

Code:
- `src/content.ts`: catalog, report text and the setup for each shift.
- `src/shift.ts`: the rules, judging, letter generation and the order form. It has no dependencies.
- `src/beach.ts`: the title screen art (Santa on the beach).
- `src/letter.ts`: draws each letter (handwriting, paper, ink, mistakes, folds) once and caches it. `src/fonts/` has the handwriting fonts and their licenses: Little Kids Handwriting (young kids), Gloria Hallelujah (middle), Schoolbell (older), Satisfy (Mrs. Claus and Santa), and the typewriter font Special Elite (the Head Elf; Apache 2.0).
  - Credit, as its license asks: "The font used is Little Kids Handwriting. All rights are reserved by Cloudy's Fonts. Avalaible at dafont.com".
- `src/desk.ts`: the Porta-Desk and the things on it (wood, rim, clipboard, in-tray, sand timer, calendar, thermometers, label tape, stamps, cards, notes), cached where they do not change.
- `src/main.ts`: layout, the desk UI and input.

The art uses canvas shapes. System emoji are used only for toys and add-ons. The title screen shows Santa on the beach with the Porta-Desk on his lap. During a shift, the view is the Porta-Desk only, filling the window. On the beach, buttons are wooden signs; on the desk, they are pinned index cards. When paused, the letter and report are put away and a sheet with the pause options lies on the desk. The results card is a typed sheet on the beach. The layout follows the screen shape: on a tall screen, the documents and stamps get the extra height.
