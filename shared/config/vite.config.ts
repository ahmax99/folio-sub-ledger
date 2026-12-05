import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: { entry: 'src/index.ts', dts: true, fixedExtension: false },
  run: {
    // A vite.config task, unlike a package.json script, is cached by Vite Task.
    tasks: { build: { command: 'vp pack' } }
  }
})
