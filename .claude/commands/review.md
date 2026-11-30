---
description: Review the current changes (correctness, readability, architecture, security, performance)
argument-hint: "[files, branch or commit range]"
---

Invoke the `code-review-and-quality` skill.

Scope: $ARGUMENTS

With no arguments, review the changes on the current branch against `master`, including uncommitted ones.

1. Collect the changed files with git.
2. Review them with the `code-reviewer` subagent, passing that list. When the changes touch auth, sessions, admin, bookings, webhooks, uploads or PII, also run `security-reviewer`.
3. Merge the results and report them. Do not change files unless the owner asks.
