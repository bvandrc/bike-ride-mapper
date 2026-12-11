import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    // The app's own `@/*` alias, which vite.config.ts sets for the build.
    alias: { '@': resolve(import.meta.dirname, 'src') },
  },
  test: {
    // A spy declared once for a `describe` starts each case empty, so a
    // `toHaveBeenCalledWith` cannot pass on a call from the case before it.
    clearMocks: true,
    // What a case stubs or spies on, like `fetch` or `process.cwd`, is put back
    // before the next case, so no suite needs its own `afterEach` to undo it.
    restoreMocks: true,
    unstubGlobals: true,
    globals: true,
    watch: false,
    root: '.',
    exclude: ['**/node_modules/**', '**/dist/**', '**/playwright/**'],
    projects: [
      // The app runs in a browser, so its suites get a DOM.
      {
        extends: true,
        test: {
          name: 'app',
          include: ['./src/**/*.{test,spec}.*'],
          environment: 'happy-dom',
        },
      },
      // The scripts run under Node, so theirs keep Node's own globals.
      {
        extends: true,
        test: {
          name: 'scripts',
          include: ['./scripts/**/*.{test,spec}.*'],
          environment: 'node',
        },
      },
    ],
  },
})
