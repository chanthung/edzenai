// Pure import rules shared by preview, server validation and isolated tests.
export const SHEETS = ['Teachers', 'Teaching Assignments', 'Class Subjects', 'Class Teachers'] as const;
export type SheetName = typeof SHEETS[number];
export type AcademicRow = { key: string; sheet: SheetName; rowNumber: number; values: Record<string, string>; skipped?: boolean; createSubject?: boolean };
export type Match = { status: 'matched' | 'unknown' | 'ambiguous'; value?: string };
export type ImportContext = {
  schoolId: string; yearId: string; yearName: string;
  teachers: { id: string; school_id: string; name: string; employee_id: string | null; email: string | null; role: string }[];
  subjects: { id: string; school_id: string; name: string }[];
  classes: string[]; sections: string[];
  assignments: { teacher_id: string; subject_id: string; class_name: string; academic_year_id: string; school_id: string }[];
  offerings: { subject_id: string; class_name: string; school_id: string }[];
};
export type SubjectAlias = { alias: string; subjectId: string };
export type CheckedAcademicRow = AcademicRow & { status: 'Matched' | 'New record' | 'Needs correction' | 'Ambiguous' | 'Needs Stage 1 update' | 'Duplicate' | 'Skipped' | 'Ready to save'; reasons: string[]; held: boolean; teacherId?: string; subjectId?: string; className?: string };
export const norm = (value: string | null | undefined) => (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const words = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const roman = ['','i','ii','iii','iv','v','vi','vii','viii','ix','x','xi','xii'];
function classKey(value: string) {
  const raw = norm(value).replace(/^(?:class|grade|std|standard)\s+/, '');
  const digit = /^\d{1,2}$/.test(raw) ? Number(raw) : words.indexOf(raw) > 0 ? words.indexOf(raw) : roman.indexOf(raw) > 0 ? roman.indexOf(raw) : null;
  return digit !== null ? `grade:${digit}` : raw;
}
export function matchClass(value: string, classes: string[]): Match {
  const matches = [...new Set(classes)].filter(c => classKey(c) === classKey(value));
  return matches.length === 1 ? { status: 'matched', value: matches[0] } : { status: matches.length > 1 ? 'ambiguous' : 'unknown' };
}
export function matchSubject(value: string, subjects: ImportContext['subjects'], aliases: SubjectAlias[]): Match {
  const direct = subjects.filter(s => norm(s.name) === norm(value)).map(s => s.id);
  const aliasIds = aliases.filter(a => norm(a.alias) === norm(value)).map(a => a.subjectId).filter(id => subjects.some(s => s.id === id));
  const matches = [...new Set([...direct, ...aliasIds])];
  return matches.length === 1 ? { status: 'matched', value: matches[0] } : { status: matches.length > 1 ? 'ambiguous' : 'unknown' };
}
export function matchTeacher(value: string, teachers: ImportContext['teachers']): Match {
  const matches = teachers.filter(t => t.role === 'teacher' && (norm(t.employee_id) === norm(value) || norm(t.name) === norm(value)));
  return matches.length === 1 ? { status: 'matched', value: matches[0].id } : { status: matches.length > 1 ? 'ambiguous' : 'unknown' };
}
export function checkAcademicRows(rows: AcademicRow[], context: ImportContext, aliases: SubjectAlias[] = []): CheckedAcademicRow[] {
  const seen = new Set<string>();
  const mixed = [...context.teachers, ...context.subjects, ...context.assignments, ...context.offerings].some(r => r.school_id !== context.schoolId) || context.assignments.some(a => a.academic_year_id !== context.yearId);
  return rows.map(row => {
    const out: CheckedAcademicRow = { ...row, status: 'Ready to save', reasons: [], held: false };
    const v = row.values;
    if (row.sheet === 'Teaching Assignments' && v.section?.trim()) {
      out.held = true; out.status = 'Needs Stage 1 update'; out.reasons.push('Section-specific assignments cannot be saved until Stage 1 is approved.');
    }
    if (row.sheet === 'Class Teachers') {
      out.held = true; out.status = 'Needs correction'; out.reasons.push('Held: no year-scoped homeroom source exists. Existing class assignments also affect access and are not homeroom designations.');
    }
    if (row.skipped) { out.status = 'Skipped'; return out; }
    if (mixed) { out.status = 'Needs correction'; out.reasons.push('School or academic-year scope could not be verified.'); return out; }
    if (v.academic_year && norm(v.academic_year) !== norm(context.yearName)) { out.status = 'Needs correction'; out.reasons.push('Academic year differs from the selected current year.'); }
    if (row.sheet === 'Teachers') return out;
    if (out.held) return out;
    const cls = matchClass(v.class ?? '', context.classes);
    if (cls.status !== 'matched') { out.status = cls.status === 'ambiguous' ? 'Ambiguous' : 'Needs correction'; out.reasons.push('Select an existing school class. New classes/sections must be explicitly configured in school settings.'); }
    else out.className = cls.value;
    const subject = matchSubject(v.subject ?? '', context.subjects, aliases);
    if (subject.status === 'matched') out.subjectId = subject.value;
    else if (row.createSubject && subject.status === 'unknown' && norm(v.subject) && v.subject.length <= 200) out.status = out.status === 'Ready to save' ? 'New record' : out.status;
    else { out.status = subject.status === 'ambiguous' ? 'Ambiguous' : 'Needs correction'; out.reasons.push('Select an existing subject or explicitly confirm a new subject.'); }
    if (row.sheet === 'Class Subjects' && v.section?.trim()) { out.status = 'Needs correction'; out.held = true; out.reasons.push('Class offerings are class-wide; section-specific weekly demand belongs in Subject Requirements.'); }
    if (row.sheet === 'Class Subjects' && ['periods_per_week','consecutive_periods','status'].some(k => v[k]?.trim())) { out.status = 'Needs correction'; out.held = true; out.reasons.push('Weekly periods, consecutive periods and active/draft status must be maintained in Subject Requirements; this sheet saves offerings only.'); }
    if (row.sheet === 'Teaching Assignments') {
      const teacher = matchTeacher(v.teacher ?? '', context.teachers);
      if (teacher.status === 'matched') out.teacherId = teacher.value;
      else {
        const newTeachers = rows.filter(r => r.sheet === 'Teachers' && !r.skipped && (norm(r.values.full_name) === norm(v.teacher) || (norm(r.values.employee_id) && norm(r.values.employee_id) === norm(v.teacher))));
        if (teacher.status === 'unknown' && newTeachers.length === 1) out.reasons.push('Teacher will be resolved again after the Teachers sheet is saved.');
        else { out.status = teacher.status === 'ambiguous' || newTeachers.length > 1 ? 'Ambiguous' : 'Needs correction'; out.reasons.push('Select a unique teacher name or Employee ID. Login is not required.'); }
      }
    }
    if (['Ready to save','New record'].includes(out.status)) {
      const key = [row.sheet, out.teacherId ?? norm(v.teacher), out.subjectId ?? norm(v.subject), out.className].join('|');
      const exists = row.sheet === 'Teaching Assignments' ? context.assignments.some(a => a.teacher_id === out.teacherId && a.subject_id === out.subjectId && a.class_name === out.className) : context.offerings.some(a => a.subject_id === out.subjectId && a.class_name === out.className);
      if (seen.has(key) || exists) { out.status = 'Duplicate'; out.reasons.push('Already saved or repeated in this workbook; no additional record will be inserted.'); }
      seen.add(key);
    }
    return out;
  });
}
export function canSaveAcademic(rows: CheckedAcademicRow[]) {
  return rows.length > 0 && rows.every(r => ['Ready to save','Matched','New record','Duplicate','Skipped'].includes(r.status)) && rows.some(r => ['Ready to save','Matched','New record'].includes(r.status));
}
export function academicSummary(rows: CheckedAcademicRow[]) {
  return { total: rows.length, matched: rows.filter(r => r.status === 'Matched' || !!r.teacherId || !!r.subjectId).length, newRecords: rows.filter(r => r.status === 'New record').length, ready: rows.filter(r => ['Ready to save','Matched','New record'].includes(r.status)).length, unresolved: rows.filter(r => !['Ready to save','Matched','New record','Duplicate','Skipped'].includes(r.status)).length, held: rows.filter(r => r.held).length, skipped: rows.filter(r => r.skipped).length, duplicates: rows.filter(r => r.status === 'Duplicate').length };
}
export type SaveOutcome = { key: string; sheet: SheetName; rowNumber: number; status: 'saved' | 'duplicate' | 'skipped' | 'held' | 'failed'; message: string };
export interface AssignmentStore {
  exists(row: CheckedAcademicRow, context: ImportContext): Promise<boolean>;
  insert(row: CheckedAcademicRow, context: ImportContext): Promise<void>;
}
// Append only. A unique-index race is considered a duplicate only after a scoped read-back.
export async function saveAssignmentRow(row: CheckedAcademicRow, context: ImportContext, store: AssignmentStore): Promise<SaveOutcome> {
  const result = (status: SaveOutcome['status'], message: string): SaveOutcome => ({ key: row.key, sheet: row.sheet, rowNumber: row.rowNumber, status, message });
  if (row.held || row.values.section?.trim()) return result('held', 'Section-specific records were not saved.');
  if (row.skipped) return result('skipped', 'Explicitly skipped.');
  if (!['Ready to save','Matched','Duplicate'].includes(row.status) || !row.teacherId || !row.subjectId || !row.className) return result('failed', 'Unresolved record; nothing saved.');
  if (context.teachers.some(t => t.school_id !== context.schoolId) || context.subjects.some(s => s.school_id !== context.schoolId) || !context.teachers.some(t => t.id === row.teacherId && t.role === 'teacher') || !context.subjects.some(s => s.id === row.subjectId) || !context.classes.includes(row.className)) return result('failed', 'School scope mismatch; nothing saved.');
  try {
    if (await store.exists(row, context)) return result('duplicate', 'Assignment already exists.');
    await store.insert(row, context);
    return result('saved', 'Class-wide assignment saved; existing assignments preserved.');
  } catch {
    try { if (await store.exists(row, context)) return result('duplicate', 'Assignment already exists (confirmed after concurrent insert).'); } catch { /* Fail closed */ }
    return result('failed', 'Assignment could not be saved; review and retry this row. Existing assignments were not deleted.');
  }
}