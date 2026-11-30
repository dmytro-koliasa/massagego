---
name: spec-grill
description: Stress-tests a single-feature spec in specs/ before planning — one question at a time, each with a recommended answer, until edge cases, permissions, contract, i18n and test hooks are pinned down. Use after drafting a spec with spec-driven-development, or when the user says "grill the spec" or "grill me". Needs a live engineer; not for /loop or CI.
---

# Spec grill

`interview-me` finds out what someone *wants*. This skill assumes that is already settled and attacks the **spec** for gaps that would surface as rework during implementation or findings during review.

## Process

1. Read the draft spec (`specs/<NNN-slug>/spec.md`), the GitHub issue if there is one, `specs/constitution.md`, and the docs the spec cites (`docs/business/`, `docs/architecture/`).
2. Walk the checklist below. For each item the spec does not already answer, ask **one** question with:
   - why it matters (one line, name the failure it prevents),
   - your **recommended answer**, and
   - what you will write into the spec if the engineer accepts.
3. Wait for the answer. Accept "yes" / "your call" as agreement with the recommendation. Write it into the spec immediately, in the section it belongs to or as an Assumption.
4. Skip items that do not apply to this feature (docs-only changes skip most of them). Say which you skipped in one line at the end.
5. Stop when every applicable item is answered or recorded as an Assumption. Set `grilled: true` in the spec frontmatter. Typical length: 3–8 questions.

## Checklist

| Area | Question to settle |
|---|---|
| Contract | Which API routes (`src/app/api/`) and Zod schemas (`src/lib/validation/`) exactly? Does it change the Prisma schema, and how is existing data migrated? |
| Authority | Is any rule (booking window, status transition, cutoff, eligibility) about to be decided only in the browser? The server must enforce it. |
| Permissions | Which portal (client, masseur, admin) and which server guard per route and page? Ownership check? Blocked or deleted user? Dual-session APIs: explicit `X-Portal` or fail closed. What does the refusal look like in the UI? |
| Conflicts | Mutations: concurrent booking or cancel of the same slot, 409 handling, double-click, safe retry, duplicate notifications. |
| States | Empty, loading, error, partial data, unknown status. |
| Freshness | After a mutation, what is revalidated or refetched? Is any page or response cached, and why is that safe? |
| Time | Which timezone applies (masseur's or viewer's)? Slot alignment, DST; which timestamps are shown and in what format. |
| i18n / a11y | New keys in `en` + `uk` (`src/lib/i18n/`); labels, focus order, keyboard path for the main action; WCAG 2.2 AA contrast in light and dark themes. |
| Safety / PII | Rate limits? Could secrets, tokens, phone or email reach logs? Any step that needs the owner's yes (production migrate, paid service, new dependency)? |
| Test hooks | Which unit, integration or e2e test fails if the new behaviour or check is removed? |
| Custom check | Does the feature build a lint rule, a CI or repo guard, a hook or a code generator? If so: what can it not catch (examples, in `## What this check cannot catch`), and what is agreed as good enough? |
| Size | Is it still one reviewable change? If not, propose the split now. |
| Spec refs | Every cited id (`FR-1`, `NFR-2`, a business rule, …) actually says what the spec claims? |

## Rules

- One question per message. Never a list of questions.
- Never leave a recommendation out — "what do you think?" alone is not allowed.
- If an answer contradicts `specs/constitution.md` or a hard rule in `AGENTS.md`, say so and ask again. Do not edit the constitution without the owner's approval.
- Do not invoke in non-interactive contexts; report the open items as blockers instead.
