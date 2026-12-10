// Pure derivations for the timetable-api GET response.
// Inputs are rows the handler has already loaded with school + year filters,
// so tenant scoping is inherited. Nothing here reads students or enrolments.

export interface ReqRow {
  class_name: string;
  section: string | null;
  subject_id: string;
  periods_per_week: number;
  status: string;
}
export interface AssignmentRow {
  teacher_id: string;
  subject_id: string;
  class_name: string;
  section?: string | null;
}
export interface NamedRow { id: string; name: string }

export interface ClassSection { class_name: string; section: string | null }
export interface ClassSubject extends ClassSection {
  subject_id: string;
  subject_name: string | null;
  periods_per_week: number;
}
export interface ClassTeacher extends ClassSection {
  subject_id: string;
  subject_name: string | null;
  teacher_id: string;
  teacher_name: string;
  section_scope: "all_sections" | "section";
}

const natural = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
const bySection = (a: ClassSection, b: ClassSection) =>
  natural(a.class_name, b.class_name) || natural(a.section ?? "", b.section ?? "");

// Every configured class-section, whatever the requirement status.
export function deriveClassSections(reqs: ReqRow[]): ClassSection[] {
  const seen = new Map<string, ClassSection>();
  for (const r of reqs) {
    const section = r.section ?? null;
    const key = `${r.class_name}\u0000${section ?? ""}`;
    if (!seen.has(key)) seen.set(key, { class_name: r.class_name, section });
  }
  return [...seen.values()].sort(bySection);
}

// Confirmed weekly demand only: draft rows are excluded, matching timetable-readiness.
export function deriveClassSubjects(reqs: ReqRow[], subjects: NamedRow[]): ClassSubject[] {
  const names = new Map(subjects.map((s) => [s.id, s.name]));
  return reqs
    .filter((r) => r.status === "active")
    .map((r) => ({
      class_name: r.class_name,
      section: r.section ?? null,
      subject_id: r.subject_id,
      subject_name: names.get(r.subject_id) ?? null,
      periods_per_week: r.periods_per_week,
    }))
    .sort((a, b) => bySection(a, b) || natural(a.subject_name ?? "", b.subject_name ?? ""));
}

// Teaching assignments for teachers present in the returned `teachers` list.
// Without a section on the assignment, it applies to every section of the class.
export function deriveClassTeachers(
  assignments: AssignmentRow[],
  subjects: NamedRow[],
  teachers: NamedRow[],
): ClassTeacher[] {
  const subjectNames = new Map(subjects.map((s) => [s.id, s.name]));
  const teacherNames = new Map(teachers.map((t) => [t.id, t.name]));
  const out: ClassTeacher[] = [];
  for (const a of assignments) {
    const teacher_name = teacherNames.get(a.teacher_id);
    if (teacher_name === undefined) continue;
    const section = a.section ?? null;
    out.push({
      class_name: a.class_name,
      section,
      subject_id: a.subject_id,
      subject_name: subjectNames.get(a.subject_id) ?? null,
      teacher_id: a.teacher_id,
      teacher_name,
      section_scope: section === null ? "all_sections" : "section",
    });
  }
  return out.sort((a, b) =>
    bySection(a, b) || natural(a.subject_name ?? "", b.subject_name ?? "") || natural(a.teacher_name, b.teacher_name));
}
