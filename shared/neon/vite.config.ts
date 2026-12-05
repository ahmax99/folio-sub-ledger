import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: { entry: 'src/index.ts', dts: true, fixedExtension: false },
  run: {
    tasks: {
      generate: {
        command: 'bun --bun prisma generate',
        cache: {
          input: [{ auto: true }, '!prisma/generated/**'],
          output: [{ auto: true }, 'prisma/generated/**'],
          untrackedEnv: ['DATABASE_URL']
        }
      },
      build: { command: 'vp pack', dependsOn: ['generate'] }
    }
  }
})
