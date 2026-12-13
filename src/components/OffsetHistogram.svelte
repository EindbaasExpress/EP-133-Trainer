<script lang="ts">
  import { gradeFor, type JudgeWindows, type Target } from '../engine/timingJudge';

  let { targets, windows }: { targets: Target[]; windows: JudgeWindows } = $props();

  const BIN = 5;

  const bins = $derived.by(() => {
    const range = windows.ok;
    const count = Math.ceil((2 * range) / BIN);
    const result = Array.from({ length: count }, (_, i) => {
      const from = -range + i * BIN;
      const center = from + BIN / 2;
      return { from, to: from + BIN, count: 0, grade: gradeFor(Math.abs(center), windows) };
    });
    for (const t of targets) {
      const offset = t.result?.offset;
      if (offset === undefined) continue;
      const i = Math.min(count - 1, Math.max(0, Math.floor((offset + range) / BIN)));
      result[i].count++;
    }
    return result;
  });
  const max = $derived(Math.max(1, ...bins.map((b) => b.count)));
</script>

<div class="hist" role="img" aria-label="Distribution of hit offsets">
  {#each bins as bin (bin.from)}
    <div class="col" title="{bin.from} to {bin.to} ms: {bin.count}">
      <div class="bar {bin.grade}" style:height="{(bin.count / max) * 100}%"></div>
    </div>
  {/each}
</div>
<div class="axis">
  <span>−{windows.ok} ms early</span>
  <span>0</span>
  <span>+{windows.ok} ms late</span>
</div>

<style>
  .hist {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 80px;
    padding: 0 2px;
    border-bottom: 1px solid var(--line);
  }
  .col {
    flex: 1;
    height: 100%;
    display: flex;
    align-items: flex-end;
  }
  .bar {
    width: 100%;
    border-radius: 2px 2px 0 0;
  }
  .bar.perfect {
    background: var(--grade-perfect);
  }
  .bar.good {
    background: var(--grade-good);
  }
  .bar.ok {
    background: var(--grade-ok);
  }
  .axis {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--muted);
    margin-top: 4px;
  }
</style>
