## SQL files (saved to Files, added to "Stage 1 production review")

**EdZenAI-Stage2-SectionColumn-Migration.sql** — additive, 5 s lock timeout, 60 s statement timeout, safe to re-run:

1. `teacher_subject_assignments.section` text, empty allowed, existing rows left empty.
2. `teacher_subject_assignments.included_in_timetable` true/false, default true.
3. `school_teachers.included_in_timetable` true/false, default true; nobody switched off.
4. New rule `tsa_unique_assignment` (school, year, teacher, subject, class, section; empty section counts as one value), then the old index is dropped.
5. Column comment with the agreed sentence about an empty section.

No trigger, policy, function or other table is touched.

**EdZenAI-Stage2-SectionColumn-Rollback.sql** — refuses, listing the rows, when one teacher holds more than one section row for the same subject and class (they would collide under the old index). Otherwise restores the old index, drops the new rule and drops the three columns.

One thing to know: a teacher pinned to a single section does not collide, so the rollback goes ahead and that assignment becomes "all sections" again. The rollback prints a notice with the count; the brief asks for refusal only on collisions, so I will keep it that way and state it in the file header.

## Superseding Stage 1 v2

Carried into Stage 2 from Stage 1 v2: the timeouts, the table lock, the database-version check, the re-run safety, the `section` column, the staff-level switch and the new uniqueness rule.

Not carried over (outside the approved scope), to be listed in **EdZenAI-Stage1-v2-SUPERSEDED.md**:

- section validation trigger (it also read student enrolments)
- automatic switching-off of accountant / librarian / office staff
- generation guards on timetable runs and entries
- teachers limited to published timetables (policy change)
- input fingerprint column and functions

The note states that Stage 2 is the only path to production. The project memory about Stage 1 approval will be updated to say the same.

## How the migration reaches the live app

In a draft, a data-structure change is recorded with the draft and is applied to the live app only if you later accept the draft. Nothing reaches the live app before that, and I will not accept the draft.

## Rollback test

Rollback and re-apply will be run on this draft's database inside one test run that is deliberately cancelled at the end, so the recorded history keeps a single clean migration. The run checks: after rollback, columns and index match the original; after re-apply, the new columns and rule are back. The refusal is tested separately with two colliding section rows. Because the rollback drops columns, you may see an approval prompt for it.
