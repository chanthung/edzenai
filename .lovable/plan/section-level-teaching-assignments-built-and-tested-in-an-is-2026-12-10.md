# Section-level teaching assignments (built and tested in an isolated draft)

Your answers: the timetable switch lives on both staff members and assignments; the uniqueness rule is replaced with a section-aware one; everything is built in a separate draft copy and the live app is not touched.

## What I found (checked today, nothing changed)

- Teaching assignments have no `section` and no `included_in_timetable`. Staff records have no `included_in_timetable` either.
- One rule today allows a single row per teacher + subject + class + year. It is a plain unique index with nothing depending on it.
- Three places write assignments: the Edit Teacher save, the Assign Teachers popover on the Teaching Assignments grid (both through one shared save that deletes the teacher's year rows and re-inserts them), and invitation acceptance. None of them knows about sections.
- The grid and popover currently say "all sections" in fixed text.
- The existing draft "Stage 1 section-aware assignments (isolated test)" is 42 days old and behind the main project, so it is not a safe base.

## Step 1 — Create a fresh isolated draft

A new draft from the current main project, with its own empty test database. All of steps 2–5 happen there. The live database and live app are not changed by any step in this plan.

## Step 2 — Two SQL files for your review

Saved to your Files and added to the "Stage 1 production review" collection:

- `EdZenAI-Stage2-SectionColumn-Migration.sql`
- `EdZenAI-Stage2-SectionColumn-Rollback.sql`

Migration contents, all additive, with lock and statement timeouts and safe to re-run:


| Change                                              | Detail                                                                                                                                                                                                                          |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `teacher_subject_assignments.section`               | text, nullable. No backfill: every existing row stays NULL.                                                                                                                                                                     |
| `teacher_subject_assignments.included_in_timetable` | boolean, not null, default true.                                                                                                                                                                                                |
| `school_teachers.included_in_timetable`             | boolean, not null, default true. No automatic switching-off of any staff member; that stays a separate, reviewed step.                                                                                                          |
| Uniqueness                                          | Add a new rule on school + year + teacher + subject + class + section (NULL treated as one value), then remove the old index. Existing rows cannot conflict, since they all have NULL section and already satisfy the old rule. |
| Column comment                                      | "NULL section = this teacher is assigned to ALL sections of this class (legacy behavior) — review and split per section if the class has more than one section."                                                                |


Rollback: refuses to run while any section-specific rows exist that would collide under the old rule (it lists them), then restores the old index, removes the new rule and drops the three new columns. No policies, functions or other tables are touched by either file.

The migration is applied only to the draft's test database, never to live.

## Step 3 — Saving assignments

- The shared save carries `section` and `included_in_timetable` through, so editing a teacher no longer silently resets them.
- Invitation acceptance keeps inserting class-wide rows (section NULL), unchanged in behaviour.
- The split action saves through one path that removes the class-wide row and writes the per-section rows together, limited to the signed-in admin's school by the existing access rules.

## Step 4 — Screen changes (Teaching Assignments grid and Edit Teacher)

- **Section dropdown:** shown per assignment only when the class has two or more sections. Choices: "All Sections" or one section.
- **Warning badge:** "⚠ Needs section review" on every assignment with no section in a class with two or more sections, with the NULL explanation shown on hover/tap using the shared help pattern.
- **Split across sections:** a small form listing each section of the class with a teacher picker (pre-filled with the current teacher); one Save replaces the class-wide assignment with one per section.
- **Include in timetable:** a switch per assignment, and one on the staff record in Edit Teacher.
- Sections of a class come from Timetable → Subject Requirements for the year, not from the student list.
- The fixed "all sections" wording is replaced by the actual scope.

## Step 5 — Checks in the draft

- Tests for: when the badge appears, split producing one row per section, and an untouched class-wide assignment saving exactly as before.
- Apply migration → run the app's full test suite → apply rollback → confirm the table is back to its original shape → re-apply.
- Try the screen in the draft: pin a teacher to one section, split a three-section class, confirm single-section classes look unchanged.
- Report every file created or changed, then stop for your review.

## Not included

- No live migration, no change to the live app, no change to `timetable-api` (it will pass `section` through later, once this is live).
- No automatic section guessing and no change to fees, WhatsApp, exams or progress modules.

## Technical details

- New constraint: `UNIQUE NULLS NOT DISTINCT (school_id, academic_year_id, teacher_id, subject_id, class_name, section)`; old index `tsa_teacher_subject_school_class_year_uidx` dropped after it is in place. Section is trimmed and upper-cased on save in the app; no new database trigger in this stage.
- Existing RLS on `teacher_subject_assignments` is row-based on `school_id`/`teacher_id` and needs no change for new columns.
- Files expected to change in the draft: `src/hooks/useTeacherSubjects.ts`, `src/hooks/useTeachingAssignments.ts`, `src/components/admin/teaching/*`, `src/components/admin/EditTeacherDialog.tsx`, a new split dialog and a small pure helper in `src/lib` with its test.
- This overlaps the earlier Stage 1 v2 review file (which also adds `section`). The Stage 2 files are a smaller standalone alternative; only one of the two should ever be applied to live.  
  

  "When an admin changes a single row's section via the per-assignment dropdown (not the Split action) in a way that leaves other sections of that class with zero remaining teacher coverage for that subject, show a confirmation warning before saving — do not silently narrow coverage."  
  *"Before final review, explicitly mark* `EdZenAI-Stage1-Consolidated-Migration_v2.sql` *as superseded/deprecated in the Stage 1 production review collection, or merge any unique value it has into the Stage 2 files, so there is exactly one authoritative migration path to production."*