# Orchestration rules (MassageGo)

Referenced by skills as `../../references/orchestration-patterns.md`.

## Rule

The main session orchestrates. It decides which skill or subagent runs, and it merges the results.

## Project subagents

Defined in `.claude/agents/`:

- `code-reviewer` — general read-only review; used by `/review`.
- `security-reviewer` — reviews auth, sessions, admin, bookings, webhooks, uploads and PII.
- `test-writer` — writes Vitest and Playwright tests.

## Anti-patterns

### A. Router persona

A subagent whose only job is to pick another subagent. Choose in the main session instead.

### B. Persona that calls another persona

**Personas do not invoke other personas.** A subagent does its own job and returns the result to the main session. If a second opinion is needed, the main session asks for it. A skill that spawns reviewers (such as `doubt-driven-development`) runs from the main session only.
