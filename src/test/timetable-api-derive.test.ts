import { describe, it, expect } from 'vitest';
import {
  deriveClassSections,
  deriveClassSubjects,
  deriveClassTeachers,
  type ReqRow,
} from '../../supabase/functions/timetable-api/derive';

const req = (class_name: string, section: string, subject_id: string, status = 'active', periods_per_week = 5): ReqRow =>
  ({ class_name, section, subject_id, status, periods_per_week });

const subjects = [{ id: 'eng', name: 'English' }, { id: 'mat', name: 'Math' }];

describe('timetable-api derived fields', () => {
  it('lists a class with active requirements and zero enrolled students', () => {
    // No student or enrolment input exists: requirements alone decide the list.
    const reqs = [req('Class 2', 'A', 'eng'), req('Class 2', 'B', 'eng'), req('Class 10', 'A', 'mat')];
    expect(deriveClassSections(reqs)).toEqual([
      { class_name: 'Class 2', section: 'A' },
      { class_name: 'Class 2', section: 'B' },
      { class_name: 'Class 10', section: 'A' },
    ]);
    expect(deriveClassSubjects(reqs, subjects)).toContainEqual(
      { class_name: 'Class 2', section: 'A', subject_id: 'eng', subject_name: 'English', periods_per_week: 5 },
    );
  });

  it('keeps draft-only sections but excludes draft rows from class subjects', () => {
    const reqs = [req('Class 3', 'A', 'eng', 'draft', 1), req('Class 5', 'A', 'mat', 'active', 6)];
    expect(deriveClassSections(reqs)).toHaveLength(2);
    expect(deriveClassSubjects(reqs, subjects)).toEqual([
      { class_name: 'Class 5', section: 'A', subject_id: 'mat', subject_name: 'Math', periods_per_week: 6 },
    ]);
  });

  it('returns one entry per section for repeated requirement rows', () => {
    const reqs = [req('Class 6', 'A', 'eng'), req('Class 6', 'A', 'mat'), req('Class 6', 'A', 'eng', 'draft')];
    expect(deriveClassSections(reqs)).toEqual([{ class_name: 'Class 6', section: 'A' }]);
  });

  it('marks class-wide assignments as all_sections and drops staff not in the teacher list', () => {
    const out = deriveClassTeachers(
      [
        { teacher_id: 't1', subject_id: 'eng', class_name: 'Class 2' },
        { teacher_id: 'accountant', subject_id: 'mat', class_name: 'Class 2' },
      ],
      subjects,
      [{ id: 't1', name: 'Freddy' }],
    );
    expect(out).toEqual([{
      class_name: 'Class 2', section: null, subject_id: 'eng', subject_name: 'English',
      teacher_id: 't1', teacher_name: 'Freddy', section_scope: 'all_sections',
    }]);
  });
});
