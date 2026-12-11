export const NULL_SECTION_HELP = 'NULL section = this teacher is assigned to ALL sections of this class (legacy behavior) — review and split per section if the class has more than one section.';

export interface SectionAssignment {
  id?: string;
  teacher_id?: string;
  subject_id: string;
  class_name: string;
  // NULL section = this teacher is assigned to ALL sections of this class (legacy behavior) — review and split per section if the class has more than one section.
  section?: string | null;
  included_in_timetable?: boolean;
}
export function normalizeSection(value?: string | null): string | null {
  return value?.trim().toUpperCase() || null;
}
export function assignmentScope(row: SectionAssignment) {
  return normalizeSection(row.section) ? `Section ${normalizeSection(row.section)}` : 'All Sections';
}
export function normalizeAssignment<T extends SectionAssignment>(row: T) {
  return { ...row, section: normalizeSection(row.section), included_in_timetable: row.included_in_timetable ?? true };
}
export function assignmentKey(row: SectionAssignment) {
  return JSON.stringify([row.subject_id, row.class_name, normalizeSection(row.section)]);
}
export function sectionsByClass(rows: { class_name: string; section: string | null }[]) {
  const out: Record<string, string[]> = {};
  for (const r of rows) {
    const s = normalizeSection(r.section);
    if (s) out[r.class_name] = [...new Set([...(out[r.class_name] ?? []), s])].sort((a,b) => a.localeCompare(b, undefined, { numeric: true }));
  }
  return out;
}
export function needsSectionReview(row: SectionAssignment, sections: string[]) {
  return normalizeSection(row.section) === null && new Set(sections).size >= 2;
}
export function splitAssignment(row: SectionAssignment, sections: string[], teachers: Record<string, string>): SectionAssignment[] {
  const unique = [...new Set(sections.map(normalizeSection).filter((s): s is string => s !== null))];
  if (!unique.length) throw new Error('No configured sections for this class');
  return unique.map(section => {
    if (!teachers[section]) throw new Error(`Choose a teacher for Section ${section}`);
    return { subject_id: row.subject_id, class_name: row.class_name, section, teacher_id: teachers[section], included_in_timetable: row.included_in_timetable ?? true };
  });
}
// Only report sections which had teacher coverage BEFORE and lose ALL coverage AFTER.
// Rows may be non-timetable teaching assignments: toggling inclusion alone never narrows subject access.
export function lostCoverage(before: SectionAssignment[], after: SectionAssignment[], subject: string, className: string, sections: string[]) {
  const covers = (rows: SectionAssignment[], section: string) => rows.some(r =>
    r.subject_id === subject && r.class_name === className &&
    (normalizeSection(r.section) === null || normalizeSection(r.section) === normalizeSection(section)));
  return sections.filter(s => covers(before, s) && !covers(after, s));
}
