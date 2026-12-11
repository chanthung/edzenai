## Saving

- The shared save carries `section` and `included_in_timetable` for every row, so editing a teacher never resets them. Section is trimmed and upper-cased; empty becomes "all sections". An untouched class-wide assignment saves exactly as before.
- Invitation acceptance keeps writing class-wide rows; unchanged.
- Split uses one save: the per-section rows are written together first, then the class-wide row is removed. If the second step fails, coverage is wider rather than missing. School scoping relies on the existing access rules.

## Screens

Grid cell editor (Teaching Assignments):

- Each assigned teacher is listed with its real scope ("All Sections" or "Section B") instead of the fixed "all sections" text.
- Section dropdown per assignment, only when the class has two or more sections.
- Badge "⚠ Needs section review" where section is empty and the class has two or more sections, with the explanation sentence available on tap/hover through the shared help component.
- "Include in timetable" switch per assignment.
- "Split this assignment across sections": a small form inside the editor with one teacher picker per section, pre-filled with the current teacher; one Save.
- Coverage warning: changing one row's section so that other sections lose their last teacher for that subject shows a confirmation inside the editor before anything is saved.

Edit Teacher:

- Same dropdown, badge, per-assignment switch and coverage warning under each ticked class.
- A separate "Include in timetable" switch for the staff member, kept apart from login access and HR status.
- Split is offered from the grid only, because it can involve other teachers and saves immediately.

A class with one section (or none configured) looks as it does today.

## Technical details

- New `src/lib/teaching-sections.ts` (pure): section normalisation, sections per class from requirements, badge rule, split rows, save round-trip, coverage-loss check. The empty-section sentence is a constant there and a code comment on the type.
- New `src/test/teaching-sections.test.ts`: badge appears only for empty section with 2+ sections; split yields one row per section; untouched class-wide row round-trips unchanged; coverage warning fires only when other sections lose all coverage.
- Changed: `src/hooks/useTeacherSubjects.ts`, `src/hooks/useTeachingAssignments.ts`, `src/hooks/useTeachers.ts`, `src/components/admin/EditTeacherDialog.tsx`, `src/components/admin/teaching/AssignTeachersPopover.tsx`, `src/components/admin/teaching/TeachingAssignmentsMatrix.tsx`, `src/test/teacher-hr-save.test.tsx` (mocks only), generated database types.
- New: a small shared row-controls component and a hook that reads the sections of each class from timetable subject requirements.
- `supabase/functions/accept-user-invite` and `timetable-api` are not edited.

## Checks

- Migration applied, full test suite (`bunx vitest run --maxWorkers=2`), rollback and re-apply as above.
- In the running draft, with example data: pin a teacher to one section, split a three-section class, confirm a single-section class looks unchanged.
