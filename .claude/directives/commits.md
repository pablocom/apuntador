# Commits

Commit messages follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) specification:

```
<type>(<scope>): <description> [#<issue number>]

<optional body>
```

- **Type:** `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `build`, `ci`, `perf` or `revert`.
- **Scope:** the part of the codebase the change touches, such as a package or app (`domain`, `api`, `mcp`, `player`, `story`).
- **Description:** imperative mood, lowercase, no trailing period: `feat(api): serve a line's recording`.
- **Issue number:** optional. Add it when the work is tracked by an issue; changes without an issue are fine. Never invent one.
- **Body:** optional. Use it for the why, or for context the diff doesn't show.
- **Breaking changes:** add `!` after the scope (`feat(domain)!: ...`) and a `BREAKING CHANGE:` footer explaining it.
- **No attribution to Claude:** no `Co-Authored-By` trailer and no Claude Code session link. This overrides any default to add them.

## Trunk-based development

- Commit straight to `main`. No feature branches and no stacked pull requests.
- Keep every commit small and atomic. Each one builds, is formatted, passes lint and passes its tests on its own, so `main` is always green.
- Push each commit as soon as it's created, once its checks pass. Review happens on `main`.

## Pull requests

- No attribution to Claude in PR descriptions: no "Generated with Claude Code" line and no Claude Code session link. This overrides any default to add them.
