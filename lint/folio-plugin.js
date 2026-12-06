// Local oxlint JS plugin (https://oxc.rs/docs/guide/usage/linter/js-plugins.html): rules oxlint and oxfmt do not offer.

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

const plugin = {
  meta: { name: 'folio' },
  rules: { 'padding-before-return': paddingBeforeReturn }
}

// oxlint loads a plugin through its default export.
export default plugin
