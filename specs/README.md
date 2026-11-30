# specs/

Feature documents: `constitution.md`, `lessons.md` and one folder per feature.

## Removed tooling (2026-11-30)

The earlier `spec-grill` skill shipped a supervisor, dashboard, autopilot and card-rename hook (`supervisor.py`, `autopilot.py`, `dashboard.html`, `card-rename.py`). It was replaced by a lightweight spec review skill, and those scripts were removed.

References to them in `001-*`, `002-*` and `lessons.md` are a record of past work. The commands no longer run.
