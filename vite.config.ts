import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

import pkg from './package.json';

/** Dependencies stay external: the consuming app installs them. */
const external = [
  ...Object.keys(pkg.dependencies),
  ...Object.keys(pkg.peerDependencies),
].map((name) => new RegExp(`^${name}(/.*)?$`));

// `vite` / `vite build`        → the demo app (index.html + demo/).
// `vite build --mode lib`      → the component library in dist/.
export default defineConfig(({ mode }) => {
  if (mode === 'lib') {
    return {
      plugins: [react(), tailwindcss()],
      publicDir: false,
      build: {
        lib: {
          entry: resolve(__dirname, 'src/index.ts'),
          formats: ['es'],
          fileName: 'data-rack',
          cssFileName: 'data-rack',
        },
        rollupOptions: {
          external,
        },
      },
    };
  }

  return {
    plugins: [react(), tailwindcss()],
    publicDir: 'demo/public',
    build: { outDir: 'dist-demo' },
  };
});
