import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { redact } from '@tanstack/redact/vite'

import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import viteReact, { reactCompilerPreset } from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import svgr from 'vite-plugin-svgr'
import { defineConfig } from 'vite-plus'

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'microphone=(), camera=(), geolocation=()'
}

export default defineConfig(({ command, mode }) => ({
  server: { port: 3000 },
  resolve: { tsconfigPaths: true },
  run: {
    tasks: {
      test: {
        command: 'vp test run',
        dependsOn: [{ task: 'build', from: 'dependencies' }],
        cache: false
      }
    }
  },
  ...(command === 'build' && { ssr: { noExternal: true } }),
  // Maps without a sourceMappingURL comment: deploy uploads them to Sentry and never to the public bucket.
  build: { sourcemap: 'hidden' },
  // Vitest loads only svgr; the Start and Nitro plugins need a server build.
  plugins:
    mode === 'test'
      ? [svgr()]
      : [
          devtools(),
          tailwindcss(),
          tanstackStart({ srcDirectory: 'src' }),
          viteReact(),
          svgr(),
          babel({ presets: [reactCompilerPreset()] }),
          redact({ features: { activity: false, fragmentRefs: false } }),
          nitro({
            preset: 'bun',
            routeRules: {
              '/**': { headers: SECURITY_HEADERS },
              // The invitation token must never leak through a Referer header.
              '/invitations/**': {
                headers: { 'Referrer-Policy': 'no-referrer' }
              }
            }
          })
        ],
  test: {
    // Measured by `vp test doctor` (2026-12-13): 38% faster than forks.
    pool: 'vmForks',
    maxWorkers: 7,
    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    setupFiles: ['./src/test/setup.ts'],
    env: {
      AWS_REGION: 'ap-northeast-1',
      BACKEND_INTERNAL_URL: 'http://backend.test/api/v1',
      BASE_URL: 'http://app.test',
      COGNITO_CLIENT_ID: 'test-client',
      COGNITO_DOMAIN: 'test-domain',
      COGNITO_USERPOOL_ID: 'ap-northeast-1_test',
      CONTACT_TO_EMAIL: 'owner@example.com',
      DEPLOY_ENVIRONMENT: 'local',
      FROM_EMAIL: 'noreply@example.com',
      METRICS_NAMESPACE: 'folio-local',
      NODE_ENV: 'production',
      RESEND_API_KEY: 'test-resend-key',
      SENTRY_DSN: '',
      SESSION_SECRET: 'test-session-secret-at-least-32-characters'
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.ts']
        }
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx'],
          env: { NODE_ENV: 'development' },
          setupFiles: ['./src/test/setup.dom.ts']
        }
      }
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: [
        'src/test/**',
        '**/*.test.{ts,tsx}',
        'src/routeTree.gen.ts',
        'src/routes/**',
        'src/client.tsx',
        'src/server.ts',
        'src/start.ts',
        'src/router.tsx',
        'src/instrument.*.ts'
      ],
      reporter: ['text', 'text-summary', 'lcov']
    }
  }
}))
