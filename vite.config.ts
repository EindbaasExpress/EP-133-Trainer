import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  base: process.env.VITE_BASE_URL || '/', // Use base URL from env or default to '/'
  test: {
    include: ['src/**/*.test.ts'],
  },
});
