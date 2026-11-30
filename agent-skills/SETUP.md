# Setup on a new computer

Gives the same project skills, commands, agents and settings as on the original computer (recorded 2026-11-30).

## Prompt for Claude Code

Open the cloned project and paste:

> Read `agent-skills/SETUP.md` and set up this computer as it describes. Show me every command before running it, ask before installing anything, and finish with the verification step. Do not commit or push.

## 1. Tools

| Tool | Version used | Needed for |
|---|---|---|
| Git, GitHub CLI | gh 2.102.0 | clone, issues, pull requests |
| Node.js, npm | 24.15.0, 11.12.1 | project and restore tooling (CI uses Node 20) |
| Docker | — | local PostgreSQL |
| Python | 3.14.2 | scripts inside some skills |
| Bun, uv | 1.4.5, 0.13.9 | `claude-mem` plugin |
| Claude Code | 2.1.286 | agent |

## 2. Project

```powershell
git clone https://github.com/dmytro-koliasa/massagego.git massage-app
cd massage-app
git switch fix/project-settings   # until it is merged into master
powershell -ExecutionPolicy Bypass -File .\agent-skills\scripts\restore-skills.ps1
```

WSL / Unix: `bash ./agent-skills/scripts/restore-skills.sh`.

Run restore again after pulling changes that add or remove skills.

Application setup: `npm install`, copy `.env.example` to `.env` and fill it in, `npm run db:up`, `npm run db:migrate`. See `docs/testing.md`.

## 3. Claude Code plugins

Enabled for this project in `.claude/settings.json`. Install them in the project scope:

| Plugin | Marketplace (GitHub) | Version used |
|---|---|---|
| `claude-code-setup` | `anthropics/claude-plugins-official` | 1.0.0 |
| `frontend-design` | `anthropics/claude-plugins-official` | 1.1.1 |
| `security-guidance` | `anthropics/claude-plugins-official` | 2.0.21 |
| `claude-mem` | `thedotmack/claude-mem` | 16.0.4 |
| `headroom` | `headroomlabs-ai/headroom` | 0.45.0 |

```text
/plugin marketplace add anthropics/claude-plugins-official
/plugin marketplace add thedotmack/claude-mem
/plugin marketplace add headroomlabs-ai/headroom
/plugin install claude-code-setup@claude-plugins-official
/plugin install frontend-design@claude-plugins-official
/plugin install security-guidance@claude-plugins-official
/plugin install claude-mem@thedotmack
/plugin install headroom@headroom-marketplace
```

A newer plugin version may be installed than the one recorded here.

## 4. MCP servers

| Server | Where defined | Action |
|---|---|---|
| `context7` | `.mcp.json` (project) | approve it, then sign in with `/mcp` |
| `figma-bridge` | user level | `claude mcp add --scope user figma-bridge -- npx -y @gethopp/figma-mcp-bridge` |

## 5. Not in git (copy by hand if wanted)

These are personal or machine-specific. Copy them from the original computer; never commit tokens.

| What | Location on the original computer |
|---|---|
| User settings (model, hooks, marketplaces) | `~/.claude/settings.json` |
| Telegram notification hook used by those settings | `~/.claude/hooks/telegram-notify.mjs` and whatever credentials it reads |
| Project memory of Claude Code | `~/.claude/projects/<project-folder-name>/memory/` |
| Local project settings | `.claude/settings.local.json` (currently empty) |
| Cursor hooks and MCP settings (contain local paths) | `.cursor/hooks.json`, `.cursor/mcp.json`, `.cursor/agents/` |

## 6. Cursor

The same clone and restore script serve Cursor.

| What | Where Cursor gets it |
|---|---|
| Skills | `.agents/skills/` and the links in `.cursor/skills/` (it also reads `.claude/skills/`) |
| Shared rules | `AGENTS.md`, `.cursor/rules/` |
| Commands | `.cursor/commands/` (`/review`, `/ideate`) |
| Subagents | `.claude/agents/` (check that Cursor lists them) |
| MCP servers, hooks | `.cursor/mcp.json`, `.cursor/hooks.json`: local files with machine paths, not in git |

MCP: add `context7` with URL `https://mcp.context7.com/mcp/oauth` and sign in. The `claude-mem` entries and hooks need that plugin installed on the machine.

Claude Code plugins and Claude Code memory are not available in Cursor. Working rules are therefore in `AGENTS.md`.

Check inside Cursor:

1. The skills appear when typing `/`, and note whether names are listed more than once.
2. `/review` and `/ideate` run.
3. `code-reviewer`, `security-reviewer` and `test-writer` are available as subagents.
4. Commit attribution for the agent is switched off in Cursor settings.
5. A model is selected that is available to you.

## 7. Verify

```powershell
powershell -ExecutionPolicy Bypass -File .\agent-skills\scripts\verify-skills.ps1
```

Expected: `All checks passed.` Then restart Claude Code and check that `/review` and `/ideate` are listed.
