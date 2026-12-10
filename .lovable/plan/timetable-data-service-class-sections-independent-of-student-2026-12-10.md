# Timetable data service: class sections independent of student lists

## What I found (checked today, nothing changed)

- The timetable data service (`timetable-api`, GET) does not read student enrolments at all. The fields `class_sections`, `class_subjects` and `class_teachers` do not exist in its response yet, so this is an addition, not a repair of an existing field.
- Cherry School has 72 subject requirements covering 18 distinct class-sections, including Class 2 and Class 3. Building `class_sections` from requirements returns all 18.
- All 72 of Cherry's requirements are still drafts (0 active). With the "active only" rule you asked for, `class_subjects` for Cherry will be an empty list until requirements are confirmed. The 18 sections will still appear.
- Teaching assignments have no section column, so every `class_teachers` entry will carry `section_scope: "all_sections"`.

## What will change

Only the GET response of `timetable-api`. Three fields are added; every existing field stays exactly as it is. The POST (engine save) path, sign-in checks and school access checks are untouched.

| New field | Built from | Rule |
|---|---|---|
| `class_sections` | subject requirements for the school and year | distinct class + section, any status, sorted; never from students or enrolments |
| `class_subjects` | subject requirements for the school and year | only `status = active`; each item has class, section, subject id, subject name, periods per week |
| `class_teachers` | teaching assignments for the school and year, joined to subjects and teachers | each item has class, subject id and name, teacher id and name, `section: null`, `section_scope: "all_sections"` |

`class_teachers` only lists teachers already returned in `teachers` (active, role teacher), so the two lists never disagree.

## No database change

No migration, no new table or column, no policy change. A rollback script is therefore not needed; undoing this is reverting two files.

## Files

- New: `supabase/functions/timetable-api/derive.ts` — small pure functions that build the three lists from rows the service already loads (no extra database reads).
- Changed: `supabase/functions/timetable-api/index.ts` — add the three fields to the GET response.
- New: `src/test/timetable-api-derive.test.ts` — tests below.

Nothing outside the timetable module is touched.

## Tests

1. A class with active requirements and no students appears in `class_sections` (the function takes no student input at all).
2. A class with only draft requirements still appears in `class_sections` but contributes nothing to `class_subjects`.
3. Duplicate requirement rows produce one section entry.
4. Every `class_teachers` entry has `section_scope: "all_sections"`; assignments to inactive or non-teacher staff are left out.

## Check after building

- Run the tests.
- Call the live GET for Cherry School 2026–27 and confirm 18 `class_sections` including Class 2 A/B and Class 3 A, and that all previous fields are still present.
- Call it for a school the caller does not belong to and confirm it is still refused (403).
- Report the list of files created and changed, then stop for your review.

## Technical details

- Derivation runs on the `subject_requirements`, `teacher_subject_assignments`, `subjects` and `teachers` arrays already fetched in `fetchSchedule`, so tenant scoping is inherited from the existing school + year filters and the existing membership check.
- If a `section` column is added to assignments later (Stage 1), `derive.ts` passes a non-null section through with `section_scope: "section"`; no response-shape change needed.
- Deploying the function updates the live service, since preview and published share one backend. The change is additive for existing consumers.
