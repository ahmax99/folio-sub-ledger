import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: { entry: 'src/index.ts', dts: true, fixedExtension: false },
  run: {
    tasks: {
      generate: {
        command: 'bun --bun prisma generate',
        cache: {
          // prisma reads its previous output, so name it as output, not input.
          input: [{ auto: true }, '!prisma/generated/**'],
          output: [{ auto: true }, 'prisma/generated/**'],
          // prisma.config.ts requires DATABASE_URL; the generated client does not depend on it.
          untrackedEnv: ['DATABASE_URL']
        }
      },
      build: { command: 'vp pack', dependsOn: ['generate'] }
    }
  }
})
