# Sim Lab · Smooth Inputs Trainer

Live: <https://jxf-simlab.app/>

> 中文说明见 [README.md](README.md). The app defaults to English; switch with the **EN / 中文** toggle in the top bar (remembered in your browser).

Like a rhythm game or an aim trainer, but for **brake / throttle / steering** smoothness.
There is no driving physics: a target curve as smooth as a top iRacing driver's telemetry scrolls across the screen and you follow it with your wheel and pedals to build muscle memory.

Pure static web page (HTML/CSS/JS) — no backend, no build step, nothing to install.

---

## 1. Running locally

**Option A: double-click** `index.html` and open it in **Chrome or Edge**.

**Option B: tiny local server (recommended, most reliable)**
```bash
cd smooth-trainer
python -m http.server 8000
```
Then open <http://localhost:8000> in Chrome / Edge.

> Chrome / Edge on Windows recommended. Firefox supports the Gamepad API too, but some wheels map axes differently.

---

## 2. Binding your wheel and pedals

1. On your first visit the **Bindings** window opens automatically (reopen it any time with **Bindings** in the top bar): a 5-step wheel guide on the left, **Use mouse/keyboard for now** on the right. If you start a drill that needs a channel that isn't bound yet, the window opens instead of the drill.
2. **Press any button on the wheel (or move a pedal) first.** For privacy reasons the browser doesn't expose a device until it has seen an input. When your device's name appears in the top bar, it's connected; for troubleshooting, expand "Troubleshooting: raw gamepad axes".
3. For each channel (brake / throttle / steering):
   - Click **Detect**, then press the pedal **all the way** (for steering, turn the wheel **fully to one side**). It finishes after 4 s (or click **Done**). The app picks the axis that moved the most and records the start as "released" and the max as "pressed".
   - Fine-tune if needed: release the pedal and click **Set released**, press fully and click **Set fully pressed**. Wheel: centre it and click **Set center**, then **Set full left / Set full right**.
   - **Invert**: tick it if the trace moves the wrong way.
   - **Deadzone**: add 2–5% if the released pedal drifts a little.
   - **Steering scale**: enter your wheel's total rotation (**Wheel range**, e.g. 900°) and **Target full lock** (e.g. 90°). Turning the wheel ±90° then counts as 100% on the chart. GT3 is typically ±90–120°; road cars in hairpins can use more.
4. Bindings are saved in the browser's `localStorage` and loaded automatically next time.

**No hardware? You can still try it** — mouse/keyboard is the default:
- Brake = mouse up/down (higher = more) or hold `S`/`↓`
- Throttle = hold `W`/`↑` (ramps up, falls back when released)
- Steering = mouse left/right, or `A`/`D`

---

## 3. Practice

Three progressive modes, each with exercises of increasing complexity (L1–L5):

| Mode | Contents |
|---|---|
| **A · Brake only** | Peak 90% + linear release, exponential trail release, threshold hold, light 30% brushes, varying release durations, two-stage release, random brake zones |
| **B · Brake + Steering (trail braking)** | Basic trail braking, hairpin long trail, fast sweeper light trail, late apex with steering add, random |
| **C · Full corner** | Lift → brake → trail in → maintenance throttle at apex → feed throttle while unwinding; hairpin exit, fast corners lift/brush, esses rhythm, random lap |

- The target (white line) scrolls right-to-left toward the white **NOW** line; the grey band around it is the **tolerance band**, and your input is the coloured trail behind. The timing tower on the left shows each channel's value, target and delta in large figures; when you leave the band, the delta also appears in yellow next to the marker. The strip at the top has one segment per rep (corner) and turns green or yellow as each rep finishes.
- **Start**: click **Start**, press `Space`/`Enter`, or just **press the brake past 60%** (or any wheel button).
- **Esc** pauses / resumes; while paused, `R` restarts and `Q` quits.
- **Difficulty** changes curve speed, tolerance band width and suggested look-ahead.
- **Look-ahead**: how far into the future you can see.
- **Blind**: hides the upcoming target; it only appears after passing the NOW line — tests whether you really memorised the shape and rhythm (advanced).
- "Random" exercises generate new corners each time (the results page shows the seed; Retry uses a new seed).

## 4. Scoring

Total = **Smoothness 55% + Accuracy 45%** (smoothness is the point).

- **Accuracy**: RMS error + percentage of time inside the tolerance band.
- **Smoothness**:
  - **Bad reversals**: while the target moves monotonically (e.g. steadily releasing the brake), your input changes direction (release, re-apply). Each target turning point allows one matching turn; the rest are extra corrections, marked with yellow rings on the replay chart.
  - **Jerk ratio**: RMS of the second derivative of your input ("foot/hand acceleration") vs. the target's. 1 = as smooth as the target.
  - Smoothness is gated by accuracy: not moving at all has no jitter, but won't score well.
- Grades: S ≥ 92 · A ≥ 85 · B ≥ 75 · C ≥ 62 · D ≥ 50 · F.
- The results page reads like a timing-screen classification: score, smoothness and accuracy per channel, plus the share of each rep (R1, R2 …) inside the band (purple = best rep, green ≥ 85%, yellow < 85%). The replay below zooms into each rep, or switch to **Overlay reps** to stack every rep from its start and compare consistency. Press Enter to retry.
- Best score per exercise × difficulty and the last 200 runs are stored in your browser (**History**: best, last and trend per drill, plus recent runs). The top of the Practice tab offers **Continue / Next**; press Enter to start.
- On a phone the site opens on a short landing page with a demo replay and an "open on your computer" link; **Browse drills here** enters the app (`?app=1` skips the landing page).

---

## 5. Hosting

It's all static files, so any static host works. Friends open the link → bind their own devices → practise. **No accounts, no server.**
The Gamepad API needs **HTTPS** (or localhost). Current deployment: AWS S3 + CloudFront (see `/workspace/smooth-trainer-deploy/` on the build box).
Leaderboards / accounts / cross-device sync would need a small backend later; for now everything stays in each browser's localStorage.

---

## 6. Known issues / tips

- **Press a button first**: Chrome/Edge return an empty `navigator.getGamepads()` until the device sends an input.
- **Some axes read 0 until first moved**: a released pedal may show 0 instead of ±1 until you move it. Press each pedal once before calibrating.
- **Combined pedals**: some Logitech pedals (G27/G29 older drivers) put throttle and brake on one axis in "combined pedals" mode — turn that off in G HUB / the driver.
- **Axis mapping differs by brand** (Fanatec / Moza / Simucube / Logitech / Thrustmaster; standalone pedals are usually a separate USB device), so use Detect instead of fixed axis numbers. Re-detect if the device ID changes (e.g. different USB port).
- Browser gamepad polling follows the display refresh rate (usually 60–144 Hz): plenty for smoothness practice, but not 1000 Hz telemetry.
- No force feedback (browsers can't drive FFB), so the wheel centre feels lighter than in-game.
- The `?fast=3` URL parameter speeds up time (automated testing only).

## File layout

```
index.html        page
tokens.css        design tokens (colour, type, spacing, chart); rules in DESIGN.md
style.css         styles (Timing Screen, 390px phones – 3440x1440)
fonts/            self-hosted fonts: Barlow / Barlow Condensed + Chinese subset (built by fonts/build_cjk.py)
js/util.js        helpers, localStorage, RNG
js/i18n.js        language dictionary (en + zh) and EN/中文 toggle
js/input.js       gamepad binding / auto-detect / calibration / mouse+keyboard fallback
js/curves.js      target curve engine (keyframes + cosine/exponential easing + Gaussian smoothing)
js/exercises.js   exercise library and random corner generators
js/scoring.js     scoring (RMS, time in band, bad reversals, jerk)
js/render.js      canvas drawing (practice view + timing tower, replay chart, rep overlay, previews)
js/app.js         UI logic and practice state machine
```
