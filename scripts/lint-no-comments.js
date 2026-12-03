const noCommentsRule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow all comments in source files.",
    },
    messages: {
      unexpected: "Comments are disallowed. Express intent through names, types, and structure.",
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          context.report({
            loc: comment.loc,
            messageId: "unexpected",
          })
        }
      },
    }
  },
}

export default {
  meta: { name: "obscura" },
  rules: {
    "no-comments": noCommentsRule,
  },
}
