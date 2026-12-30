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
      'typescript/no-misused-promises': 'error',
      'typescript/no-non-null-assertion': 'error',
      'typescript/no-unsafe-argument': 'error',
      'typescript/no-unsafe-assignment': 'error',
      'typescript/no-unsafe-call': 'error',
      'typescript/no-unsafe-member-access': 'error',
      'typescript/no-unsafe-return': 'error',
      // A `default` counts as exhaustive; a switch without one must name every case.
      'typescript/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: true }
      ],
      'eslint/func-style': ['error', 'expression'],
      'folio/no-new-comments': 'error',
      'folio/padding-before-return': 'error'
    },
    overrides: [
      {
        // Tests read untyped JSON and pass partial fakes; plain JS config has no types to check.
        files: ['**/__tests__/**', 'apps/*/src/test/**', '**/*.js'],
        rules: {
          'typescript/no-misused-promises': 'off',
          'typescript/no-non-null-assertion': 'off',
          'typescript/no-unsafe-argument': 'off',
          'typescript/no-unsafe-assignment': 'off',
          'typescript/no-unsafe-call': 'off',
          'typescript/no-unsafe-member-access': 'off',
          'typescript/no-unsafe-return': 'off'
        }
      }
    ],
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
