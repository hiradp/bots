# bots

Configuration for my coding agents: Pi, Claude Code, and Codex, plus the skills they share.

```bash
bin/bots setup        # install Pi dependencies and link everything
bin/bots link claude  # re-link one tool
```

In Codex, use `$review-code` for the current diff or a named target and
`$review-plan` for a plan in the conversation or a file. Both use Pi's reviewer
briefs. Astra and Sol run through `codex exec`, and Gemini runs through `pi --print`.
