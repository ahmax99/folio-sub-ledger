import { defineConfig } from 'vite-plus'

export default defineConfig({
  staged: {
    '*.{ts,tsx,js,jsx,yml,yaml,md,json}': 'vp check --fix',
    'infra/**/*.{tf,tfvars}': () => 'terraform -chdir=infra fmt -recursive',
    '**/Dockerfile': (files) =>
      `sh -c 'command -v hadolint >/dev/null 2>&1 || { echo hadolint not installed locally, skipping Dockerfile lint; exit 0; }; hadolint --config .hadolint.yaml "$@"' hadolint ${files.map((file) => `"${file}"`).join(' ')}`
  },
  fmt: {
    tabWidth: 2,
    useTabs: false,
    printWidth: 80,
    endOfLine: 'lf',
    bracketSameLine: false,
    bracketSpacing: true,
    objectWrap: 'preserve',
    singleQuote: true,
    jsxSingleQuote: false,
    quoteProps: 'as-needed',
    trailingComma: 'none',
    semi: false,
    arrowParens: 'always',
    sortImports: {
      groups: [
        'builtin',
        'react-router',
        'external',
        'alias',
        'parent',
        ['sibling', 'index']
      ],
      customGroups: [
        {
          groupName: 'react-router',
          elementNamePattern: [
            'react',
            'react/**',
            'react-dom/**',
            '@tanstack/**'
          ]
        },
        {
          groupName: 'alias',
          elementNamePattern: ['@/**']
        }
      ],
      newlinesBetween: true
    },
    sortTailwindcss: true,
    ignorePatterns: [
      '**/routeTree.gen.ts',
      '**/*.d.ts',
      '**/generated/**',
      '**/graphify-out/**',
      'docs/diagrams/**',
      '.agents/**',
      'pnpm-lock.yaml'
    ]
  },
  lint: {
    plugins: ['typescript', 'react', 'unicorn'],
    jsPlugins: ['./lint/folio-plugin.js'],
    categories: {
      correctness: 'error'
    },
    rules: {
      'typescript/no-explicit-any': 'error',
      'eslint/func-style': ['error', 'expression'],
      'folio/padding-before-return': 'error'
    },
    ignorePatterns: [
      '**/routeTree.gen.ts',
      '**/generated/**',
      '**/graphify-out/**',
      '.claude/mods/**',
      '**/*.d.ts'
    ],
    // tsrs type-checks inside `vp check`, replacing `tsc --noEmit` (ADR 2026-11-29-vite-plus-toolchain).
    options: {
      typeAware: true,
      typeCheck: true
    }
  }
})
