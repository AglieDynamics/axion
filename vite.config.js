import { defineConfig } from 'vite';
import { papersHtml } from './lib/papers-html.js';

export default defineConfig({
  plugins: [papersHtml()],
  build: {
    // Emit every image, font and video as its own cacheable file instead of
    // base64-inlining small ones into the render-blocking HTML/CSS.
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: ['index.html', 'admin/index.html'],
    },
  },
});
