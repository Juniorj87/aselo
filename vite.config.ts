import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The project lives on /mnt/e (a Windows drive). Native inotify events are
    // unreliable there, so Vite kept serving stale modules after edits.
    watch: { usePolling: true, interval: 500 },
  },
});
