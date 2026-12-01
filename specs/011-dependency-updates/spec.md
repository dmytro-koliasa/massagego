# Spec: automated dependency updates (#245)

## Goals

Minor and patch updates arrive as pull requests that run CI. Major upgrades are not proposed automatically.

## Decision (owner, 2026-12-01)

Dependabot, with vulnerability alerts and automated security fixes enabled in the repository settings.

## Design

- `.github/dependabot.yml`: weekly, npm and GitHub Actions, one grouped pull request per ecosystem for minor and patch updates, semver-major updates ignored.
- The major-version rule limits version updates only: a security fix may still propose a major upgrade.
- Dependabot pull requests are merged only after the owner's decision.

## Non-goals

Auto-merge, major upgrades, Docker images.

## Acceptance

GitHub accepts the configuration; the update pull requests run CI.
