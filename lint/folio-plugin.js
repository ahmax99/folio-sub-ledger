import { existsSync, readFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const COMMENT_BASELINE = JSON.parse(
  readFileSync(resolve(import.meta.dirname, 'comment-baseline.json'), 'utf8')
)
const TOOL_DIRECTIVE =
  /^[\s*]*(?:(?:oxlint|eslint|react-doctor)-(?:disable|enable)|fallow-ignore|@ts-expect-error|@vitest-environment|@vite-ignore|[#@]__PURE__|\/\s*<reference\s)/
const ADR_POINTER = /^\s*See (docs\/decisions\/[\w-]+\.md)\s*$/

const STATEMENT_LISTS = {
  BlockStatement: 'body',
  Program: 'body',
  StaticBlock: 'body',
  SwitchCase: 'consequent'
}

// A blank line before every `return` that is not the first statement of its block.
const paddingBeforeReturn = {
  meta: {
    type: 'layout',
    fixable: 'whitespace',
    messages: { missing: 'Expected a blank line before this return.' }
  },
  create: (context) => ({
    ReturnStatement: (node) => {
      const key = STATEMENT_LISTS[node.parent.type]
      const statements = key && node.parent[key]
      if (!statements || statements.indexOf(node) <= 0) return

      const { sourceCode } = context
      const previous = sourceCode.getTokenBefore(node)
      // Leading comments belong to the return, so the blank line goes above them.
      const first = sourceCode.getCommentsBefore(node)[0] ?? node
      if (first.loc.start.line - previous.loc.end.line > 1) return

      context.report({
        node,
        messageId: 'missing',
        fix: (fixer) => fixer.insertTextAfter(previous, '\n')
      })
    }
  })
}

const isAllowedComment = ({ type, value }) => {
  if (type === 'Shebang' || TOOL_DIRECTIVE.test(value)) return true
  const adr = ADR_POINTER.exec(value)?.[1]

  return adr !== undefined && existsSync(resolve(ROOT, adr))
}

const noNewComments = {
  meta: {
    type: 'suggestion',
    messages: {
      tooMany:
        '{{count}} comments, {{allowed}} allowed. Delete the new one: say it in a name, a type or a test, or record the decision in docs/decisions and write `// See docs/decisions/<file>.md`. See .claude/rules/conventions.md, Comments.'
    }
  },
  create: (context) => ({
    Program: () => {
      const comments = context.sourceCode
        .getAllComments()
        .filter((comment) => !isAllowedComment(comment))
      const file = relative(ROOT, context.filename).split(sep).join('/')
      const allowed = COMMENT_BASELINE[file] ?? 0
      const last = comments.at(-1)
      if (!last || comments.length <= allowed) return

      context.report({
        loc: last.loc,
        messageId: 'tooMany',
        data: { count: String(comments.length), allowed: String(allowed) }
      })
    }
  })
}

const plugin = {
  meta: { name: 'folio' },
  rules: {
    'no-new-comments': noNewComments,
    'padding-before-return': paddingBeforeReturn
  }
}

// oxlint loads a plugin through its default export.
export default plugin
