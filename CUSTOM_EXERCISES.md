# How to add your own drum patterns and chord progressions

The EP-133 Trainer lets you build your own drum patterns (Timing tab) and your
own chord progressions (Chord trainer tab), on top of the built-in ones. Both
are saved in your browser (localStorage), so they'll still be there next time
you open the app on the same browser and device — but they don't sync anywhere
else, and clearing your browser's site data removes them.

## Custom drum patterns (Timing tab)

1. Open the **Timing** tab.
2. Under the exercise list, click **▸ New custom pattern** to expand the editor.
3. Fill in:
   - **Name** — whatever you want to call it (shown later in the exercise list).
   - **Subdivision** — Quarter notes, Eighth notes, or Sixteenth notes. This sets
     how many steps fit in the one 4/4 bar the pattern editor works in (4, 8, or
     16 steps). Changing this clears the grid below, so pick it first.
4. Under **Lanes (press one or more pads)**, check every sound you want to use:
   Kick, Snare, Clap, Hi-hat, Open hat. Each checked lane gets its own row in
   the step grid.
5. In the step grid, click the cells to toggle them on/off for each lane —
   a filled cell means that lane hits on that step. The first cell of each beat
   is marked slightly differently to help you keep your place.
6. Click **Save pattern**. This:
   - Drops any lane you left completely empty (e.g. you checked Hi-hat but
     never clicked a cell for it).
   - Adds the pattern to **Custom patterns** in the exercise list, right under
     the built-in **Drum patterns**.
   - Selects it immediately, so it's ready to run.
7. Assign a pad to each lane the same way you would for a built-in pattern:
   under **Pads**, either pick one from the dropdown or click **Learn** and
   press the pad on the EP-133 yourself.
8. Click **Cancel** instead of Save if you want to discard the draft.

To remove a saved pattern, find it under **Custom patterns** and click
**Delete** next to its name. If it's the one currently selected, the app
switches back to **Quarter notes** first. Deleting is immediate — there's no
confirmation step, so don't delete one you're not sure about.

You can't edit a saved pattern in place; delete it and create a new one with
the changes you want.

## Custom chord progressions (Chord trainer tab)

1. Open the **Chord trainer** tab and select the **Progression** or
   **Progression (timed)** exercise (custom progressions aren't used by
   Chord spelling or Ear training).
2. Set **Key** and **Mode** (major/minor) first — the progression you build is
   tied to whichever mode is selected when you save it, and it will only show
   up in the Progression list while that mode is selected.
3. Click **▸ New custom progression (major)** (or **(minor)**, matching your
   current Mode) to expand the editor.
4. Give it a **Name**.
5. Click the **+I**, **+II**, **+III** … **+VII** buttons in the order you want
   those scale degrees to play. Each click appends one step; there's no limit
   on length, and you can repeat a degree as many times as you like (e.g.
   I, IV, I, V).
6. As you add steps, a live preview strip shows each step's Roman numeral and
   the actual chord name in your chosen key, e.g. `I` / `Cmaj`.
   - **In minor mode only**, each step also gets an **harm.** checkbox. Turn
     it on to borrow that step's chord from the harmonic minor scale instead
     of natural minor — this is how the built-in minor progressions get a
     major V (e.g. `V` instead of `v`) and a leading-tone vii.
   - Click the **×** on a step to remove just that one step.
7. Click **Save progression**. This adds it to the Progression dropdown (for
   the mode you built it in) and selects it immediately.
8. Click **Cancel** instead of Save to discard the draft.

To remove a saved progression, find it in the list below the editor and click
**Delete**. If it's the one currently selected, the app switches back to the
default progression for that mode first (the pop progression for major, or
i–VI–III–VII for minor). As with patterns, deletion is immediate and there's
no edit option — delete and rebuild if you want to change one.

## Notes that apply to both

- The editor toggle button and the Save/Delete buttons are disabled while an
  exercise is actually running (Timing) or a run is in progress (Chord
  trainer) — stop the run first.
- Both custom-pattern and custom-progression data live entirely in your
  browser's localStorage under your own device/profile. There's no export or
  import yet, so switching browsers or computers means starting over.
