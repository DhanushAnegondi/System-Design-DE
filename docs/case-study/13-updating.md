# 13 Updating this case study and the public repo

The site is built in a private development repo. This public repo is a slim copy made from one commit at a time.
This module says how the two stay in step and which parts of the case study change with each batch.

Files named "(development repo)" are kept private and are not in this repository. That includes the export tool
itself, `scripts/publish/`.

## After each batch commit

Run this in the development repo after the batch is committed:

```bash
uv run python scripts/publish/export.py --clone <path to publish clone> --push
```

The pipeline names `../System-Design-DE-publish` as the clone (`playbook/pipeline.md` step 7, development repo).

What the export does, in order (`scripts/publish/export.py`, development repo):

1. Loads `scripts/publish/allowlist.txt` and the private terms list. A missing file or an empty terms list exits 2,
   because an empty list would switch the term check off.
2. Resolves the commit (`--rev`, default `HEAD`). A failed git command exits 4.
3. Checks the clone. It must be a git clone, must not be the development repo, and must have no uncommitted
   changes. Its `git config user.email` must end in `@users.noreply.github.com`, because the commit author is
   public and a personal address must not reach it. Any failure exits 2.
4. Reads the commit with `git archive`. It never reads the working tree, so uncommitted work cannot leak. It keeps
   only the allowlisted paths; a line starting with `!` excludes a prefix. Nothing allowlisted exits 2.
5. Scans every exported path, every text file, the printable runs inside binary files, and the commit subject. The
   rules match an email address, a Windows drive path, a home folder path, an access token or key, a session id,
   and each word in the private terms list.
6. On any unwaived hit it prints the report (path, line and rule, never the matched text), exits 1 and writes
   nothing.
7. Pulls the clone with `--ff-only` if it has a remote. A failed pull exits 3.
8. Deletes everything in the clone except `.git` and `LICENSE`, writes the exported files, and commits
   `Publish <short sha> from development: <subject>` with the full development sha in the body.
9. With `--push`, pushes to `origin main`; a rejected push exits 3. Without it, it prints the push command.

Exit codes: 0 published or nothing to publish, 1 privacy hits, 2 bad clone or input (including a clone with
uncommitted changes, a missing or empty terms list, or nothing allowlisted), 3 pull or push rejected, 4 git error.

A hit is waived only by a line `<path>|<rule>` in `scripts/publish/allow-hits.txt`, with a comment line above it
that says why and when it was reviewed. A first export into an empty clone took more than 10 minutes, most of it
in `git add` over `data/` (measured once).

Set up the clone once:

```bash
git clone https://github.com/DhanushAnegondi/System-Design-DE ../System-Design-DE-publish
git -C ../System-Design-DE-publish config user.email "<id>+<login>@users.noreply.github.com"
```

On a hit, fix the file or narrow the allowlist. Never widen `allow-hits.txt` without a reason line.

## Which modules change when

| Module | Update |
|---|---|
| `02-timeline.md` | every batch: the batch number, its topics, its commit and date |
| `12-open-items.md` | every batch: open items added, closed or deferred |
| `03-architecture.md` | when routes, templates, `site_data.py`, the build script or the pipeline steps change |
| `09-data.md` | when a new engine, capture kind or evidence label appears, or a worked example's files move |
| `10-testing.md` | when the gate's steps, a check or the review seats change; the measured counts at each section end |
| `13-updating.md` | when the export tool, the allowlist rules or the clone setup change |
| other modules | when their subject changes |

Measured numbers carry the commit or the gate run they came from. When a number is updated, update its source in the
same line.

## Rebuild the HTML

The case study is Markdown in `docs/case-study/`. An HTML version is built from it:

```bash
uv run python docs/case-study/build.py
```

Then re-render any figure whose source changed. Figures that are block diagrams have a JSON spec under
`docs/case-study/figures/src/`, for example `readme-pipeline.json` and `readme-site.json`. The `block-diagram`
skill builds each spec into a light and a dark SVG and renders both to PNG (development repo,
`.claude/skills/block-diagram/`). Open every PNG and check it before the commit: no clipped label, no arrow through
a box, the dark version as readable as the light one.

Commit the case-study changes in the development repo, then run the export above. The public repo never receives a
direct edit.
