import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: { entry: 'src/index.ts', dts: true, fixedExtension: false },
  test: { include: ['src/**/*.test.ts'] },
  run: {
    tasks: {
      build: { command: 'vp pack' },
      test: { command: 'vp test run', cache: false }
    }
  }
})
