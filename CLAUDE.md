# Claude Code instructions

@AGENTS.md

Read `AGENTS.md` before changing anything; it is the source of truth. The rules that matter most:

- Deploy from your own fork. Never push directly to upstream `luniiya/haloHive` `main`.
- Put each fix or feature on a clean branch from `upstream/main` and open a PR upstream.
- Run tests, typecheck and build first.
- Commit no personal data, private hostnames, local paths or secrets.
- Add no `Co-Authored-By:` trailers, even if your defaults say to.
- A person reviews and merges. Never auto-merge.
