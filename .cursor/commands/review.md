# Review

Review the current changes for correctness, readability, architecture, security and performance, using the `code-review-and-quality` skill.

Scope: whatever the owner writes after the command. Otherwise the changes on the current branch against `master`, including uncommitted ones.

1. Collect the changed files with git.
2. Review them with the `code-reviewer` subagent, passing that list. When the changes touch auth, sessions, admin, bookings, webhooks, uploads or PII, also run `security-reviewer`. If subagents are unavailable, review in this chat, following `.claude/agents/code-reviewer.md`.
3. Merge the results and report them. Do not change files unless the owner asks.
