# EP-133 Trainer

A browser app for practising timing and chord progressions on a Teenage
Engineering EP-133 K.O. II, over Web MIDI (Chrome or Brave on desktop). Connect
the EP-133 by USB-C, pick a tab, and play along — the app judges your timing
or your chords and gives feedback in real time.

The app is a single page with six tabs: **Setup**, **Metronome**, **Timing**,
**Chords**, **Chord trainer**, and **History**.

## Getting started

```sh
npm install
npm run dev      # http://localhost:5173
```

Web MIDI only works on `https://` or `localhost`. Open the **Setup** tab,
connect the EP-133 over USB-C, click **Connect MIDI**, and allow access. In
Brave, MIDI may also need to be allowed at `brave://settings/content/midiDevices`.

> This folder has a project-level `.npmrc` that points to the public npm registry.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally (needed to try the installable/offline behaviour) |
| `npm run check` | Svelte + TypeScript type-check |
| `npm test` | Unit tests (Vitest) |

## Tabs

### Setup

MIDI connection and pad mapping.

- Input and output port picker. It reconnects when devices are plugged in or unplugged, remembers the last-used port, and picks an EP-133 automatically.
- Live MIDI monitor (notes, CC, transport, song position; clock hidden by default).
- 16-channel activity lights, list of held notes, and a **Release all notes** button for stuck notes.
- On-screen pad grid for groups A–D, laid out like the EP-133 keypad, with velocity-shaded pads.
- **Learn mapping**: click a pad, press the matching EP-133 pad, and the assignment is saved in this browser (localStorage key `ep133.noteMap`) and restored on the next visit. When you save a custom mapping the app asks the browser for persistent storage; the browser may decline.
- **Export / Import** the mapping as `ep133-pad-mapping.json`, as a backup in case site data is cleared or to move it to another browser. localStorage is per origin, so a different port or host starts with the default mapping.

### Metronome

A sample-accurate click, with optional MIDI clock out to the EP-133.

- A 25 ms timer schedules clicks 120 ms ahead on the Web Audio clock, so timer jitter never reaches the audio.
- Tempo 30–300 BPM, 2/4–7/4, quarter/eighth/triplet/sixteenth subdivisions, count-in of 0–2 bars, and an accented downbeat. Changes apply live.
- Click sounds: **Woodblock**, **Hat tick**, **Beep**. Each has an attack under 2 ms.
- **MIDI clock out** (optional): sends 24 PPQN clock to the selected output during the count-in, then Start on bar 1 and Stop when you stop. On the EP-133, set `SHIFT + ERASE › MIDI › CLOCK` to `ON` so it follows.
- Beat display synced to when the click is *heard*, not when it is scheduled. It uses `AudioContext.getOutputTimestamp()`.
- **Latency calibration (optional)**: browser-reported audio latency is already compensated, so the offset defaults to 0 ms. Calibrate only for setups with unreported delay (Bluetooth, HDMI or TV speakers, some interfaces). You tap along to 16 clicks at 90 BPM, and the median offset (outliers removed) can be applied. Results under 30 ms are flagged as normal human timing and are best not applied, so the trainer can still show your tendency.

Space bar starts and stops the metronome on this tab.

### Timing

Timing exercises against pulses or drum patterns, scored per hit.

- **Pulse exercises**: quarter notes, eighth notes, offbeat eighths, triplets and sixteenth notes. The target can be any pad or one specific pad.
- **Drum patterns** (4/4): kick and snare, rock beat, four on the floor, boom bap, funk sixteenths. Each lane (kick, snare, hat…) has its own pad, chosen from a list or with **Learn** (press the pad). A grid shows the pattern, the playhead and your last result per step. Patterns click on the beats only.
- **Custom patterns**: build your own (name, subdivision, lanes, step grid) — see [CUSTOM_EXERCISES.md](CUSTOM_EXERCISES.md). Saved patterns show up alongside the built-in ones.
- Length 4, 8 or 16 bars. Tempo is shared with the metronome; meter (pulse only), click sound and count-in (at least 1 bar) come from the Metronome tab.
- **Gap mode**: the click plays for some bars and drops out for others (3+1, 2+2, 1+1, 4+4). Silent bars hide the beat display, are hatched in the chart, and get their own score and tendency ("With click" vs "Without click").
- **Clock source**:
  - *App metronome*: the default. Hits are corrected by the latency offset.
  - *Follow EP-133*: set the EP-133 to send clock (`MIDI › CLOCK` to `OUT` or `ON`), press Start in the app, then play on the EP-133. The first bar after its Start message is a count-in. Beat times are predicted from the incoming 24-PPQN clock with a least-squares fit over the last two beats, which smooths USB jitter and follows tempo changes. No app click and no latency offset: clock and pad hits arrive over the same connection. A new Start restarts the exercise; Stop ends it early.
- Each hit is matched to the nearest target **on the same pad** within ±60 ms (or half the gap to that pad's next target, if smaller) and graded **Perfect** (±15 ms), **Good** (±35 ms) or **OK** (±60 ms). Unmatched targets are **Misses**; hits away from any target are **Extra**; hits on another pad are **Wrong pad**.
- Live feedback per hit, and a chart of the offset per target that fills in as you play.
- Review: score (extra and wrong-pad hits count as zero-point attempts), counts, **tendency** (average offset: rushing or dragging), **consistency** (standard deviation), a per-lane and with/without-click breakdown, an offset histogram and a score per bar.

Space bar starts and stops the exercise on this tab.

### Chords

Live chord detection and naming, as a standalone tool and as the input the Chord trainer judges against.

- Put the EP-133 in **KEYS** mode and hold several pads. The app reads the notes the EP-133 sends on any channel, so any scale, root note or octave works.
- **The EP-133 only sends MIDI from KEYS mode for a sound with its own MIDI channel.** Set it up once per pad (the Chords tab shows these steps until the first chord arrives):
  1. Connect the EP-133 with USB-C to your computer (or with TRS MIDI Type A to external gear).
  2. Select the pad you want to play in KEYS mode (e.g. on group D).
  3. Hold `SHIFT` and press `SOUND` to open sound edit, then go to the MIDI page with `+` / `−`.
  4. Turn `KNOB X` to choose the MIDI channel (1–16).
  5. Turn `KNOB Y` to set the root note (e.g. C4).
- **Grouping**: notes that start within the chord window (default 60 ms, adjustable from 20 to 200 ms) form one chord. A chord is committed once no new note arrives for that long, capped at four windows for slow rolls. Notes still held are included, and quick stabs released inside the window are still captured.
- **Naming** with [tonal](https://github.com/tonaljs/tonal). The lowest note is the bass, so inversions and slash chords are shown, e.g. `C/E` (C major, 1st inversion). Each note gets a chord-tone label (R, 3, b3, 5, b7…), and common alternative names are listed (e.g. `C6/A` for Am7). Two notes are named as an interval.
- On-screen keyboard (C2–B5, wider when needed) with labelled chord tones, a history of the last 16 chords, and a choice of sharps or flats.
- Other modules can listen to committed chords with `chords.subscribe(reading => …)`; the Chord trainer uses this.

### Chord trainer

Chord-spelling drills, progressions, and ear training, all played in KEYS mode.

- **Chord spelling**: the app names a chord (choose from major, minor, diminished, augmented, sus2/sus4, 7, maj7, m7, half-diminished, dim7; 10, 20 or 50 chords). Play it in KEYS mode in any octave and voicing.
- **Progressions in a key**: I–V–vi–IV, vi–IV–I–V, I–vi–IV–V, ii–V–I, I–IV–V–I, Canon, 12-bar blues (major), and i–VI–III–VII, Andalusian, ii°–V–i, i–iv–V–i (minor, using the harmonic-minor V). Choose any key, triads or sevenths, and 1, 2 or 4 rounds. A strip shows Roman numerals and chord names, with the current chord highlighted.
- **Custom progressions**: build your own from scale degrees (I–VII) in major or minor — see [CUSTOM_EXERCISES.md](CUSTOM_EXERCISES.md). Saved progressions show up in the Progression list for their key mode.
- **Progression (timed)**: chord changes are paced by the metronome instead of by the player. A new chord is due every 1 or 2 bars; tempo, meter and count-in come from the Metronome tab. Scored on correctness *and* timing: a chord only counts once it's the right one, graded **Perfect** (±30 ms), **Good** (±80 ms) or **OK** (±150 ms) by how close to that downbeat it landed — wider windows than the Timing tab's, since several notes struck together spread out more than one drum hit. A chord still wrong (or never played) when the next one is due is a **Miss**. The strip colours each chord by its grade as the round plays. A chord held unchanged across a bar boundary (instead of restruck) won't register for the new bar, since there's no new note to judge against.
- **Ear training**: the app plays a chord — reusing the Chord spelling settings (types, count) — and you reproduce it on the EP-133 in KEYS mode, in any octave and voicing. The name and the pad/keyboard hints stay hidden until you get it (or skip), and **Replay** plays it again. The reference chord can play through a small **browser synth** (Clean Keys, Organ, E-Piano, Warm Pad, Pluck — built from oscillators and filters, no samples), **MIDI out to the EP-133** (needs an output port selected on the Setup tab), or both.
- **Judging** is by pitch class. Playing only chord tones but not all of them shows "Keep going: missing …"; a non-chord tone shows which notes are wrong; letting go of an unfinished chord counts as a miss. Optional **root in the bass** requires root position. A correct chord moves on after 0.6 s; **Skip** moves on without answering (not available in Progression (timed), which is paced by the beat).
- **Summary**: first-try percentage, average time to the right chord, wrong attempts, skips and the slowest chords.
- **Pad helper**: the 12 KEYS pads with the note each one plays, target pads marked with their chord tone (R, 3, 5, b7…) and held pads shown in green (red if not in the chord). Set the **KEYS root note** (pad **1**, or press it with *Learn root*) and the **scale** (12T, MAJ, MIN, DOR, PHR, LYD, MIX, LOC, MA.P, MI.P) to match the EP-133. Measured on real hardware: the root lands on pad `1`, not `.` — pads `.`, `0` and `ENTER` play the three notes just below the root, and `2`–`9` continue the scale upward. If your device differs, **Learn layout** records all 12 pads in order and overrides this. Chord tones missing from the chosen scale are flagged. Settings are saved in localStorage.

Space bar starts and stops a run on this tab.

### History

Score history and progress across both trainers.

- Every finished run on the Timing or Chord trainer tab — including custom patterns and progressions — is logged: timestamp, which tab, which exercise/progression/mode, and a 0–100 score. Kept in localStorage, capped at the most recent 300 runs.
- Pick a **series** (a specific exercise or chord-trainer mode) from the dropdown to see its **latest**, **best** and **average** score, a **trend** (second half vs. first half of the series' history, once there are at least 4 runs), a line chart of scores over time, and a list of recent runs.
- **Clear all history** removes every logged run.

### Installable / offline

- The app has a web manifest and icon, so it can be installed from the browser (e.g. Chrome's "Install app") and launches standalone, without browser chrome.
- A service worker caches the app shell with a stale-while-revalidate strategy: it serves instantly from cache, then updates the cache in the background from the network. This only registers in production builds (`npm run build` + `npm run preview`, or when deployed) — not in `npm run dev`.
- Web MIDI itself still needs a live USB/network connection to the EP-133; offline mode covers the app shell (UI, settings, history), not the hardware link.

### Default EP-133 note map

Each group has 12 pads. Notes run from the bottom-left `.` pad to the top-right `9` pad:

| Group | Notes |
| --- | --- |
| A | 36–47 (C2–B2) |
| B | 48–59 (C3–B3) |
| C | 60–71 (C4–B4) |
| D | 72–83 (C5–B5) |

## Project structure

```
src/
  midi/          MIDI core: parser, EP-133 map, port helpers, clock out, clock follower, chord-out (+ tests)
  audio/         click sequence, time base, click sounds, reference-chord synth, metronome engine, settings (+ tests)
  engine/        calibration math, timing judge, exercises and patterns, chord detector and naming,
                 chord theory (drills, progressions, voicing), chord matching, chord timing judge, KEYS layout,
                 history (series/stats over logged runs) (+ tests)
  lib/           Svelte 5 rune stores (MIDI, pad map, metronome, calibration, timing trainer, chords,
                 chord trainer, KEYS layout, run history, custom patterns, custom progressions)
  components/    SetupView, DevicePanel, ChannelStrip, PadGrid, MidiMonitor, BeatDisplay,
                 MetronomePanel, CalibrationPanel, TimingView, PatternGrid, OffsetChart, OffsetHistogram,
                 ChordView, Keyboard, ChordTrainerView, PadHelper, PatternEditor, ProgressionEditor,
                 HistoryView, ScoreChart

public/          web app manifest, icon, service worker (PWA)
```

The code follows a strict layering: `engine/` holds pure, framework-free logic
(unit-tested with Vitest); `lib/` wraps that logic in Svelte 5 rune stores and
handles localStorage persistence; `components/` is UI only, consuming the
`lib/` stores.

Trainers can subscribe to parsed events with `midi.subscribe(event => …)`. Each event's `time` is its `MIDIMessageEvent.timeStamp`, which uses the same clock as `performance.now()`. Metronome steps carry a `perfTime` on that same clock (`metronome.run(…, { onStep })`), so hits and clicks can be compared directly.
