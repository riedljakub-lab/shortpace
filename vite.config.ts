/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { contentSecurityPolicy } from './src/config/csp'

/** Puts the security policy into the built index.html. Not in dev: the dev server injects code. */
function securityPolicy(): Plugin {
  let supabaseUrl = ''
  return {
    name: 'security-policy',
    apply: 'build',
    configResolved(config) {
      supabaseUrl =
        loadEnv(config.mode, config.envDir || config.root, 'VITE_').VITE_SUPABASE_URL ?? ''
    },
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: contentSecurityPolicy(supabaseUrl),
        },
        injectTo: 'head-prepend',
      },
    ],
  }
}

export default defineConfig({
  // GitHub Pages serves the site from /shortpace/, not from the domain root.
  base: '/shortpace/',
  plugins: [react(), tailwindcss(), securityPolicy()],
  test: {
    environment: 'jsdom',
    // Unit tests never talk to a real backend, even when .env.local has one.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_KEY: '', VITE_TURNSTILE_SITE_KEY: '' },
    setupFiles: ['./src/test/setup.ts'],
    // Load real CSS in tests (Vitest blanks it by default); contrast.test.ts reads the tokens.
    css: true,
    // Tests that render the whole app take 3 to 6 seconds on a busy machine, and GitHub's
    // runners are smaller than a laptop. The default 5 seconds failed a different test each run.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
