# Watch Buddy — Agent Rules & Git Workflow

## Project Guardrails
- Vanilla HTML, CSS, and JS Manifest V3 extension (no build step, no frameworks).
- Never commit hardcoded API keys, `.env` files, or personal data.
- Keep `SPEC.md` and `manifest.json` accurate when features or permissions change.

## Automated Git Commit & Versioning Protocol
When the user asks to "commit", "save progress", "bump version", or "release", execute this exact workflow automatically without asking for confirmation on the message format:

### 1. Semantic Version Bump
- Read the current version from `manifest.json` (`"version": "X.Y.Z"`).
- **Default (unless told otherwise):** Bump the **patch** number (`Z + 1`, e.g., `0.1.0` -> `0.1.1`).
- **Minor bump (`Y + 1`, reset `Z` to `0`):** Only if the user explicitly says "minor", "feature release", or names a target version (e.g., `v0.2.0`).
- **Major bump (`X + 1`, reset `Y` and `Z` to `0`):** Only if the user explicitly requests a major release.
- Update `"version"` in `manifest.json` to match the new `X.Y.Z` before staging.

### 2. Uniform Commit Format
Inspect `git diff` and `git status`, then write a uniform commit message:
- **Summary line (max 72 chars):**
  `vX.Y.Z: <type>(<scope>) — <short imperative summary>`
  - Allowed `<type>`: `feat`, `fix`, `ui`, `refactor`, `docs`, `chore`
  - Common `<scope>`: `drawer`, `subtitles`, `dict`, `gemini`, `popup`, `storage`, `manifest`
  - Example: `v0.1.1: fix(drawer) — prevent fullscreen overlay clipping on YouTube`
- **Body:** 2–5 concise bullet points summarizing *what* changed and *why* (grouped cleanly, no filler).

### 3. Execute & Tag
1. Run `git status` and verify no secrets or temporary files are staged.
2. Stage all intended changes (`git add -A`) and commit with the uniform message.
3. Create a matching Git tag: `git tag -a vX.Y.Z -m "vX.Y.Z: <short summary>"`.
4. **Do NOT push** to remote unless the user explicitly says "push".
5. Report back with the new version, commit hash, and exact commit summary.
