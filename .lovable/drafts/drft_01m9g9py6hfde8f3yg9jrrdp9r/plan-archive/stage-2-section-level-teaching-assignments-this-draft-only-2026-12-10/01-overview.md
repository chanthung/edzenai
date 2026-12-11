# Stage 2: section-level teaching assignments (this draft only)

## Checked before planning (nothing changed)

- This draft has its own test database, separate from the live app. Its teaching-assignment table still has the original columns and the original unique index, so it is a clean starting point.
- The draft's database holds only invented example data (two example schools, no timetable requirements yet). Test classes with one and three sections will be added as example data.
- The two writers and the grid are as described in the brief. One teacher can currently hold only one row per subject and class, and Edit Teacher tracks assignments as subject + class pairs, so it must be reworked to hold several section rows per class.

## Scope

Teaching assignments and their screens only. No change to fees, WhatsApp, exams, progress, access policies or the timetable data service. Sections of a class come only from timetable subject requirements for the school and year. No section is guessed or backfilled.

## Build order

1. Write the two SQL review files and the "superseded" note; add them to the "Stage 1 production review" collection.
2. Apply the migration to this draft's test database.
3. Rules helper and its tests.
4. Saving (shared save, split save).
5. Screens (grid cell editor, Edit Teacher).
6. Checks: full test suite, rollback and re-apply, the screen in the running app.
7. Report of files created/changed and what was and was not verified, then stop. The draft is not accepted and nothing is applied to the live project.
