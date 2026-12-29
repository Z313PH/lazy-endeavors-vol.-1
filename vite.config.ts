import { defineConfig } from 'vite';

// Relative asset paths, so the build works at any address, including a GitHub Pages subfolder.
export default defineConfig({ base: './' });
