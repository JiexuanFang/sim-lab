# Sim Lab — Design system ("Timing Screen")

Chosen direction (Dec 2026): **A · Timing Screen**, the language of F1 timing towers and classification
screens, plus two borrowings from the review: readouts sized to be read from the rig (from "Rig View"), and a rep
overlay chart (from "Workbench"). Tokens live in [`tokens.css`](tokens.css); `style.css` and `js/render.js` must read
colours and sizes from there, not hard-code them.

## 1. Identity
- A smooth-input trainer: follow a target trace with brake, throttle and steering, and get scored on **smoothness first**.
- Primary user: a sim racer at their rig, 70–100 cm from the screen, hands and feet busy. Secondary: a friend who opens
  the link on a phone first (from the brochure QR code).
- Core loop: pick drill → run (~20 s) → read the score → retry. Everything serves that loop.
- A drill is made of **reps** (3–6 corners or brake zones). Reps are shown like timing **sectors**.

## 2. Principles
1. **Data first.** The chart and the numbers are the interface; chrome is 1px rules, never boxes or cards.
2. **Colour only for meaning.** The UI is black/white/grey. Colour is either a *channel* or a *result*, nothing else.
3. **Readable from the rig.** Live values are at least 48px; the out-of-band delta is drawn next to the marker, where the eye already is.
4. **No chrome while driving.** The practice screen hides the site nav; Esc pauses.
5. **Retry is the main action.** It is the only filled button on the results screen (Enter). From Ready, the brake pedal starts the run.
6. **Everything bilingual.** EN default, 中文 equal quality (self-hosted CJK subset, no tracking on CJK).

## 3. Layout
- Status bar (`.sbar`, 52px) on every screen: brand mark, then segments separated by 1px rules: `KEY value`.
- Practice: status bar → sector strip (6px, one segment per rep) → full-bleed lanes with a 150px **timing tower** on the left.
- Results: hero (grade + score + PB + tip + action strip, 420px) | classification table → chart header → replay.
- Home: Continue / Next strip → session settings → drill table grouped by mode (rows, not cards).
- History: progress by drill (best, last, trend) → recent runs.
- 8px base grid; page gutters 28px desktop, 16px mobile. Radius is 0 everywhere.

## 4. Type
| Role | Family | Size / weight |
|---|---|---|
| Status-bar keys, table heads | Barlow Condensed, uppercase, +0.08em (CJK: 0) | 12px / 600 (min 12px) |
| Body, descriptions | Barlow (CJK: SimLab CJK = Noto Sans SC subset) | 15px / 400 |
| Values in bars and tables | Barlow Condensed, tabular figures | 26px / 600 (tables 24px) |
| Live tower value | Barlow Condensed | 48–64px / 700 |
| Score / grade | Barlow Condensed | 68px / 150px, 700 |
Uppercase is only for keys and table headings, never for sentences or buttons.

## 5. Colour roles (see tokens.css for values and contrast)
- Ground `--c-ground` black; surfaces `--c-surface(-2)`; rules `--c-rule(-strong)`; ink `--c-text`, `--c-text-2`, `--c-muted`.
- Channels: `--c-brake` red, `--c-throttle` green, `--c-steer` blue — traces, channel names, meters only.
- Results: `--c-best` purple fill (best rep / personal best), `--c-good` green (≥85% in band), `--c-lost` yellow (below 85%, out-of-band marker, bad reversal).
- `--c-brand` red is the 5px brand bar only.
- Chart: white target line + faint white band; the user trace is the channel colour. Legends must match what is drawn.

## 6. Components
- **StatusBar** segments: `DRILL`, `REP n/N`, `TIME m:ss.s / total`, `IN BAND %`, difficulty + tolerance + look-ahead, Pause (Esc).
- **SectorStrip**: future reps dark, the current rep fills white, finished reps green (≥85% in band) or yellow.
- **TimingTower** (canvas): channel name, value (≥48px), `Target x`, delta (green inside band, yellow outside).
- **LaneChart**: grid at 0/25/50/75/100 (steering L100–R100), hollow square = target, filled square = you.
- **ClassificationTable**: channel, score, smooth, accuracy, in band, R1…Rn (% of each rep inside the band; purple = best rep), reversals, jerk ×, RMS.
- **RepOverlay**: one panel per channel, all reps aligned at rep start; steering uses |lock| so left and right corners overlay.
- **ActionStrip**: joined buttons, primary first (white fill), each with its key hint (`Enter`, `Esc`).
- **DrillRow**: ID · name + one-line description · shape preview · level · channel letters · runs · best.
- **Bindings dialog**: two paths side by side (wheel steps | no wheel → mouse/keyboard), rows separated by rules, raw axes in a collapsed "Troubleshooting" section.
- **Mobile landing** (≤760px): pitch, looping demo replay, three facts, "open on your computer" + copy/share link, "browse drills".

## 7. States
ready (drill card over the dimmed chart) · countdown (big number) · running · paused (card with Resume/Restart/Quit) · results ·
personal best (purple "Personal best +x vs y") · first score · no device (status shows "press a wheel button") · unbound lane (dialog explains which lane).

## 8. Accessibility
- All text ≥ 4.5:1 (checked with `st-test/contrast_audit.js`); canvas tick labels use `--ch-tick` (5.9:1); minimum text size 12px.
- Colour is never the only signal: rep cells show the number, deltas show the sign, PB is spelled out.
- Visible focus ring (`--c-focus`), every control is a real button; drill rows are focusable and start with Enter/Space.
- Keyboard: Enter = start/retry, Esc = pause/back, R/Q in pause. Pedal start from Ready.

## 9. Responsive
- Desktop/rig first (1280–3440px). ≥760px: full app. ≤760px: the landing page by default (`?app=1` skips it), top bar wraps
  into two rows with full-width tabs, tables hide secondary columns, the bindings dialog becomes full-screen. No horizontal page scroll at 390px.

## 10. Don'ts
Cards and card grids · coloured left borders · rounded corners · gradients, glows, shadows · emoji as icons · pill badges ·
split-colour headings · amber-for-everything · uppercase sentences · monospace as decoration.

## 11. QA loop
Every change (test scripts live outside this repo, in the maintainer's `st-test/`): `node st-test/smoke_v4.js` (EN + `LANG_UI=zh`), `node st-test/score_test2.js` (scores must not move),
`node st-test/timing_shots.js` (1440 + 390, EN/ZH) and `node st-test/contrast_audit.js`; look at every screenshot against this file.
