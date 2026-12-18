# bots

Configuration for my coding agents: Pi, Claude Code, and Codex, plus the skills they share.

```bash
bin/bots setup        # install Pi dependencies and link everything
bin/bots link claude  # re-link one tool
```

In Codex, use `$review-code` for the current diff or a named target and
`$review-plan` for a plan in the conversation or a file. Both use Pi's reviewer
briefs. Astra and Sol run through `codex exec`, and Gemini runs through `pi --print`.

After `bin/bots link codex`, open `/hooks` in the Codex CLI and review the
Forest session hook and the shell guardrails. Both need trust before they run.
The shell hook uses Node 26 and Pi's blocked-command and default-branch
policies. It checks recognizable commands, not arbitrary script contents.

Codex uses Auto-review for pushes. Use the GitHub app for PR comments and
reviews so you can approve them yourself. Slack sends, scheduled messages,
and canvas creation also require manual approval.

`bots link codex` installs `lib/codex.rules` and optional work rules from
`$WORK_DIR/.agents/codex.rules` as `~/.codex/rules/bots.rules`. The optional
`$WORK_DIR/.agents/codex-guardrails.mjs` adds work-specific shell checks and
session guidance. Codex owns `default.rules`. Run `node --test tests/codex.test.mjs`
to exercise the hooks.
