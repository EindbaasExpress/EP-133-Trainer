<script lang="ts">
  import { onMount } from 'svelte';
  import CalibrationPanel from './components/CalibrationPanel.svelte';
  import ChordTrainerView from './components/ChordTrainerView.svelte';
  import ChordView from './components/ChordView.svelte';
  import HistoryView from './components/HistoryView.svelte';
  import MetronomePanel from './components/MetronomePanel.svelte';
  import SetupView from './components/SetupView.svelte';
  import TimingView from './components/TimingView.svelte';
  import { chordTrainer } from './lib/chordTrainer.svelte';
  import { chords } from './lib/chords.svelte';
  import { metronome } from './lib/metronome.svelte';
  import { midi } from './lib/midi.svelte';
  import { padMap } from './lib/padMap.svelte';
  import { timingTrainer } from './lib/timingTrainer.svelte';

  const VIEWS = [
    { id: 'setup', label: 'Setup' },
    { id: 'metronome', label: 'Metronome' },
    { id: 'timing', label: 'Timing' },
    { id: 'chords', label: 'Chords' },
    { id: 'chord-trainer', label: 'Chord trainer' },
    { id: 'history', label: 'History' },
  ] as const;
  type View = (typeof VIEWS)[number]['id'];

  const STATUS_TEXT = {
    idle: 'Not connected',
    requesting: 'Requesting access…',
    ready: 'MIDI ready',
    denied: 'Access blocked',
    unavailable: 'MIDI unavailable',
  } as const;

  const viewFromHash = (): View => VIEWS.find((v) => `#${v.id}` === location.hash)?.id ?? 'setup';

  let view = $state<View>(viewFromHash());
  let now = $state(performance.now());

  const SPACE_ACTIONS: Partial<Record<View, () => void>> = {
    metronome: () => metronome.toggle(),
    timing: () => timingTrainer.toggle(),
    'chord-trainer': () => chordTrainer.toggle(),
  };

  function onKeydown(e: KeyboardEvent) {
    const action = SPACE_ACTIONS[view];
    if (e.code !== 'Space' || e.repeat || !action) return;
    // Let focused controls handle Space themselves (buttons already toggle via click).
    if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea, button')) return;
    e.preventDefault();
    action();
  }

  onMount(() => {
    void midi.autoConnect();
    chords.start();
    const unsubscribe = midi.subscribe((e) => padMap.handle(e));
    let frame = requestAnimationFrame(function tick(t) {
      now = t;
      frame = requestAnimationFrame(tick);
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  });
</script>

<svelte:window onkeydown={onKeydown} onhashchange={() => (view = viewFromHash())} />

<header class="topbar">
  <h1>EP-133 <span>Trainer</span></h1>
  <nav>
    {#each VIEWS as v (v.id)}
      <a href={`#${v.id}`} class:active={view === v.id} aria-current={view === v.id ? 'page' : undefined}>{v.label}</a>
    {/each}
  </nav>
  <span class="status {midi.status}">{STATUS_TEXT[midi.status]}</span>
</header>

<main>
  {#if view === 'setup'}
    <SetupView {now} />
  {:else if view === 'timing'}
    <TimingView {now} />
  {:else if view === 'chords'}
    <ChordView />
  {:else if view === 'chord-trainer'}
    <ChordTrainerView />
  {:else if view === 'history'}
    <HistoryView />
  {:else}
    <div class="metronome-view">
      <MetronomePanel />
      <CalibrationPanel />
    </div>
  {/if}
</main>

<style>
  .topbar {
    display: flex;
    align-items: center;
    gap: 24px;
    padding: 14px 20px;
    border-bottom: 1px solid var(--line);
  }
  h1 {
    margin: 0;
    font-size: 18px;
    letter-spacing: 0.02em;
  }
  h1 span {
    color: var(--accent);
  }
  nav {
    display: flex;
    gap: 4px;
    flex: 1;
  }
  nav a {
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 14px;
    color: var(--muted);
    text-decoration: none;
  }
  nav a:hover {
    color: var(--fg);
  }
  nav a.active {
    color: var(--fg);
    background: var(--panel-2);
    font-weight: 600;
  }
  .status {
    font-size: 12px;
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--panel-2);
    color: var(--muted);
  }
  .status.ready {
    color: #fff;
    background: var(--ok);
  }
  .status.denied,
  .status.unavailable {
    color: #fff;
    background: var(--error);
  }
  main {
    padding: 16px 20px;
  }
  .metronome-view {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(280px, 2fr);
    gap: 16px;
    align-items: start;
  }
  @media (max-width: 900px) {
    .metronome-view {
      grid-template-columns: 1fr;
    }
  }
</style>
