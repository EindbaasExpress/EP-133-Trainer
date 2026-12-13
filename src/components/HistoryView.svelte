<script lang="ts">
  import { forSeries, seriesOf, seriesStats, type SeriesId } from '../engine/history';
  import { history } from '../lib/history.svelte';
  import ScoreChart from './ScoreChart.svelte';

  const TAB_LABELS: Record<string, string> = { timing: 'Timing', chord: 'Chord trainer' };
  const RECENT = 30;

  const seriesKey = (s: SeriesId) => `${s.tab}:${s.key}`;

  const series = $derived(
    [...seriesOf(history.entries)].sort((a, b) =>
      a.tab === b.tab ? a.label.localeCompare(b.label) : a.tab.localeCompare(b.tab),
    ),
  );
  let pick = $state<string | null>(null);
  const active = $derived(series.find((s) => seriesKey(s) === pick) ?? series[0] ?? null);
  const runs = $derived(active ? forSeries(history.entries, active.tab, active.key) : []);
  const recentRuns = $derived(runs.slice(-RECENT));
  const stats = $derived(seriesStats(runs));

  const dateOf = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const trendText = (t: number | null) => (t === null ? '—' : `${t > 0 ? '+' : t < 0 ? '' : '±'}${Math.round(t)} pts`);

  function clear() {
    if (!history.entries.length) return;
    history.clear();
    pick = null;
  }
</script>

<div class="history-view">
  {#if series.length === 0}
    <p class="hint">No runs yet. Finish a run on the Timing or Chord trainer tab and its score shows up here.</p>
  {:else}
    <section class="panel">
      <label class="field">
        <span>Exercise</span>
        <select value={active ? seriesKey(active) : ''} onchange={(e) => (pick = e.currentTarget.value)}>
          {#each series as s (seriesKey(s))}
            <option value={seriesKey(s)}>{TAB_LABELS[s.tab] ?? s.tab} · {s.label}</option>
          {/each}
        </select>
      </label>

      {#if stats}
        <div class="stats">
          <div class="stat">
            <span class="value">{stats.latest}%</span>
            <span class="caption">Latest</span>
          </div>
          <div class="stat">
            <span class="value">{stats.best}%</span>
            <span class="caption">Best</span>
          </div>
          <div class="stat">
            <span class="value">{Math.round(stats.average)}%</span>
            <span class="caption">Average</span>
          </div>
          <div class="stat">
            <span class="value" class:up={!!stats.trend && stats.trend > 0} class:down={!!stats.trend && stats.trend < 0}>
              {trendText(stats.trend)}
            </span>
            <span class="caption">Trend over {stats.count} runs</span>
          </div>
        </div>

        <ScoreChart scores={recentRuns.map((r) => r.score)} />
        {#if runs.length > RECENT}
          <p class="hint">Showing the most recent {RECENT} of {runs.length} runs.</p>
        {/if}

        <ol class="runs">
          {#each [...recentRuns].reverse() as run (run.id)}
            <li>
              <span class="date">{dateOf(run.at)}</span>
              <span class="score">{run.score}%</span>
            </li>
          {/each}
        </ol>
      {/if}
    </section>

    <button class="clear" onclick={clear}>Clear all history</button>
  {/if}
</div>

<style>
  .history-view {
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 640px;
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    gap: 10px;
  }
  .stat {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
    border-radius: 8px;
    background: var(--panel-2);
  }
  .value {
    font-size: 22px;
    font-weight: 800;
  }
  .value.up {
    color: var(--grade-perfect);
  }
  .value.down {
    color: var(--grade-miss);
  }
  .caption {
    font-size: 12px;
    color: var(--muted);
  }
  .runs {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    max-height: 220px;
    overflow-y: auto;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  .runs li {
    display: flex;
    justify-content: space-between;
    padding: 4px 8px;
    border-radius: 6px;
  }
  .runs li:nth-child(odd) {
    background: var(--panel-2);
  }
  .date {
    color: var(--muted);
  }
  .score {
    font-weight: 600;
  }
  .clear {
    align-self: flex-start;
  }
  .hint {
    margin: 0;
    font-size: 13px;
    color: var(--muted);
  }
</style>
