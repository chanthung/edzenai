import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil } from "lucide-react";
import { useAcademicYears, useCurrentAcademicYearContext } from "@/hooks/useAcademicYears";
import { useSubjectsWithClasses } from "@/hooks/progress/useSubjects";
import { useSchoolTeachingAssignments } from "@/hooks/useTeachingAssignments";
import type { Teacher } from "@/hooks/useTeachers";
import { sortClassNames } from "@/lib/class-sort";
import { cn } from "@/lib/utils";
import { AssignTeachersPopover } from "./AssignTeachersPopover";
import { TeacherSummaryPopover } from "./TeacherSummaryPopover";
import { useTeachingSections } from "@/hooks/useTeachingSections";
import { assignmentScope } from "@/lib/teaching-sections";
import { SectionReviewBadge } from "./AssignmentScopeControls";
import { Button } from "@/components/ui/button";
import { FieldHelp } from "@/components/ui/field-help";

export function TeachingAssignmentsMatrix({ teachers, canEdit, onEditTeacher }: { teachers: Teacher[]; canEdit: boolean; onEditTeacher?: (t: Teacher) => void }) {
  const { data: years = [] } = useAcademicYears();
  const current = useCurrentAcademicYearContext();
  const [yearId, setYearId] = useState<string | null>(null);
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState("all");
  const selectedYear = yearId ?? current.academic_year_id ?? years[0]?.id ?? null;

  const { data: subjects = [], isLoading: loadingSubjects } = useSubjectsWithClasses();
  const { data: assignments = [], isLoading: loadingAssignments } = useSchoolTeachingAssignments(selectedYear);

  const { data: sectionMap = {}, isLoading: loadingSections, error: sectionsError } = useTeachingSections(selectedYear);

  const teacherById = useMemo(() => new Map(teachers.map(t => [t.id, t])), [teachers]);
  const subjectIndex = useMemo(() => new Map(subjects.map((s, i) => [s.id, { name: s.name, i }])), [subjects]);
  const subjectName = (id: string) => subjectIndex.get(id)?.name ?? "Unknown subject";
  const subjectOrder = (id: string) => subjectIndex.get(id)?.i ?? 9999;
  const cellMap = useMemo(() => {
    const m = new Map<string, typeof assignments>();
    for (const a of assignments) {
      const k = `${a.subject_id}::${a.class_name}`;
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return m;
  }, [assignments]);

  // Same subject/class universe as Edit Teacher: subjects × their subject_class_assignments classes.
  const applicable = subjects.filter(s => s.assigned_classes.length > 0);
  const columns = useMemo(() => sortClassNames([...new Set(applicable.flatMap(s => s.assigned_classes))]), [applicable]);
  const total = applicable.reduce((n, s) => n + s.assigned_classes.length, 0);
  const covered = applicable.reduce((n, s) => n + s.assigned_classes.filter(c => cellMap.has(`${s.id}::${c}`)).length, 0);

  const rows = applicable
    .filter(s => subjectFilter === "all" || s.id === subjectFilter)
    .filter(s => !onlyUnassigned || s.assigned_classes.some(c => !cellMap.has(`${s.id}::${c}`)));

  const loading = loadingSubjects || loadingAssignments || loadingSections || current.isLoading;

  return (
    <Card>
      <CardHeader className="space-y-4">
        <CardTitle className="flex items-center gap-1.5">Teaching Assignments
          <FieldHelp label="Help about Teaching Assignments">
            <p>Each cell shows the teachers currently assigned to that subject–class combination for the selected academic year.</p>
            <p>A combination can have more than one teacher. Cells marked Assign have no teacher yet — click them to choose one.</p>
            <p>Assignments never change a teacher's login access or HR record, and nothing is assigned automatically.</p>
          </FieldHelp>
        </CardTitle>
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5 w-full sm:w-52">
            <Label className="text-xs">Academic Year</Label>
            <Select value={selectedYear ?? undefined} onValueChange={setYearId}>
              <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
              <SelectContent>
                {years.map(y => (
                  <SelectItem key={y.id} value={y.id}>{y.name}{y.id === current.academic_year_id ? " (Current)" : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 w-full sm:w-52">
            <Label className="text-xs">Subject</Label>
            <Select value={subjectFilter} onValueChange={setSubjectFilter}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All subjects</SelectItem>
                {applicable.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 pb-2 text-sm cursor-pointer">
            <Switch checked={onlyUnassigned} onCheckedChange={setOnlyUnassigned} />
            Show unassigned only
          </label>
        </div>
        {!loading && total > 0 && (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{covered} of {total}</span> subject–class combinations assigned
            {total - covered > 0 && <> · <span className="text-amber-700">{total - covered} need a teacher</span></>}
          </p>
        )}
        {sectionsError && <p role="alert" className="text-sm text-destructive">Configured sections could not be loaded. Section editing is unavailable.</p>}
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
        ) : !selectedYear ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Create an academic year first.</p>
        ) : total === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No subject–class combinations available.</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            {onlyUnassigned ? "Every subject–class combination has a teacher." : "No subject–class combinations available."}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-muted/50">
                  <th className="sticky left-0 z-10 bg-muted text-left font-medium px-3 py-2 min-w-[140px] border-r">Subject</th>
                  {columns.map(c => <th key={c} className="px-3 py-2 font-medium text-left whitespace-nowrap min-w-[130px]">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map(s => (
                  <tr key={s.id} className="border-t">
                    <td className="sticky left-0 z-10 bg-card px-3 py-2 font-medium border-r">{s.name}</td>
                    {columns.map(c => {
                      if (!s.assigned_classes.includes(c)) return <td key={c} className="px-3 py-2 bg-muted/20" />;
                      const ids = cellMap.get(`${s.id}::${c}`) ?? [];
                      if (onlyUnassigned && ids.length > 0) return <td key={c} className="px-3 py-2" />;
                      if (ids.length > 0) {
                        return (
                          <td key={c} className="px-3 py-2 align-top">
                            <div className="flex items-start gap-1">
                              <div className="flex flex-col gap-0.5 text-left">
                                {ids.map(a => {
                                  const id = a.teacher_id;
                                  const t = teacherById.get(id);
                                  const label = <span className="space-y-1"><span className={cn("block text-sm", t && !t.is_active && "text-muted-foreground line-through")}>{t?.name ?? "Unknown"}</span><span className="block text-xs text-muted-foreground">{assignmentScope(a)}{a.included_in_timetable === false ? " · Not in timetable" : ""}</span></span>;
                                  return <div key={a.id ?? `${id}-${a.section}`} className="space-y-1">{t ? (
                                    <TeacherSummaryPopover
                                      key={a.id} teacher={t} assignments={assignments}
                                      subjectName={subjectName} subjectOrder={subjectOrder}
                                      onEdit={canEdit ? onEditTeacher : undefined}
                                      trigger={<Button variant="ghost" className="h-auto px-1 text-left justify-start font-normal whitespace-normal">{label}</Button>}
                                    />
                                  ) : <span className="px-1">{label}</span>}<SectionReviewBadge row={a} sections={sectionMap[c] ?? []} /></div>;
                                })}
                              </div>
                              {canEdit && (
                                <AssignTeachersPopover
                                  subjectId={s.id} subjectName={s.name} className={c}
                                  academicYearId={selectedYear} teachers={teachers} assignments={assignments} disabled={!!sectionsError}
                                  trigger={<Button variant="ghost" size="icon" aria-label={`Change teachers for ${s.name}, ${c}`} title="Change teachers" className="h-7 w-7"><Pencil className="h-3 w-3" /></Button>}
                                />
                              )}
                            </div>
                          </td>
                        );
                      }
                      const content = (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/60 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700">
                          <Plus className="h-3 w-3" />Assign
                        </span>
                      );
                      return (
                        <td key={c} className="px-3 py-2 align-top">
                          {canEdit ? (
                            <AssignTeachersPopover
                              subjectId={s.id} subjectName={s.name} className={c}
                              academicYearId={selectedYear} teachers={teachers} assignments={assignments} disabled={!!sectionsError}
                              trigger={<Button variant="ghost" className="h-auto px-1 py-0.5 text-left">{content}</Button>}
                            />
                          ) : <span className="text-xs text-amber-700">Unassigned</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
