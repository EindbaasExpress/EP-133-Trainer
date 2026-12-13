<script lang="ts">
  import { midi } from '../lib/midi.svelte';
  import DevicePanel from './DevicePanel.svelte';
  import MidiMonitor from './MidiMonitor.svelte';
  import PadGrid from './PadGrid.svelte';

  let { now }: { now: number } = $props();
</script>

{#if midi.status === 'unavailable'}
  <section class="panel notice">
    <h2>Web MIDI isn't available</h2>
    {#if midi.availability === 'insecure'}
      <p>Web MIDI only works on <code>https://</code> or <code>localhost</code>. Open the app through the dev server URL.</p>
    {:else}
      <p>This browser doesn't support Web MIDI. Use Chrome or Brave on desktop.</p>
    {/if}
  </section>
{:else if midi.status !== 'ready'}
  <section class="panel notice">
    <h2>Connect your EP-133</h2>
    <p>Plug the EP-133 in over USB-C, then allow MIDI access when the browser asks.</p>
    <button class="primary" onclick={() => midi.connect()} disabled={midi.status === 'requesting'}>
      Connect MIDI
    </button>
    {#if midi.status === 'denied'}
      <p class="error">
        MIDI access was blocked{midi.error ? ` (${midi.error})` : ''}. Click the site settings icon in the address
        bar, allow MIDI devices, and reload. In Brave, also check
        <code>brave://settings/content/midiDevices</code>.
      </p>
    {/if}
  </section>
{:else}
  <div class="layout">
    <DevicePanel {now} />
    <PadGrid {now} />
    <MidiMonitor />
  </div>
{/if}

<style>
  .notice {
    max-width: 560px;
    margin: 40px auto;
  }
  .error {
    color: var(--error);
  }
  .layout {
    display: grid;
    grid-template-columns: 260px minmax(0, 1fr);
    grid-template-rows: auto auto;
    gap: 16px;
    align-items: start;
  }
  .layout :global(.device) {
    grid-row: span 2;
  }
  @media (max-width: 800px) {
    .layout {
      grid-template-columns: 1fr;
      grid-template-rows: none;
    }
    .layout :global(.device) {
      grid-row: auto;
    }
  }
</style>
