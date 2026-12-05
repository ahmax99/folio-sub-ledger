import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: { entry: 'src/index.ts', dts: true, fixedExtension: false },
  run: {
    tasks: { build: { command: 'vp pack' } }
  }
})
