import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTeachingSections } from "@/hooks/useTeachingSections";
import { useSchoolTeachingAssignments } from "@/hooks/useTeachingAssignments";
import { AssignmentScopeControls } from "./teaching/AssignmentScopeControls";
import { assignmentKey, normalizeAssignment, normalizeSection, lostCoverage, type SectionAssignment } from "@/lib/teaching-sections";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useTeachers, type Teacher, type TeacherHrFields } from "@/hooks/useTeachers";
import { TeacherHrSection, EMPTY_HR, validateHr } from "@/components/admin/TeacherHrSection";
import { useTeacherSubjects } from "@/hooks/useTeacherSubjects";
import { useSubjectsWithClasses } from "@/hooks/progress/useSubjects";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Mail, User, BookOpen, ChevronRight, IdCard, CalendarDays, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { sortClassNames } from "@/lib/class-sort";
import { useCurrentAcademicYearContext } from "@/hooks/useAcademicYears";
import { FieldHelp, SystemGenerated } from "@/components/ui/field-help";

interface EditTeacherDialogProps {
  teacher: Teacher | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditTeacherDialog({ teacher, open, onOpenChange }: EditTeacherDialogProps) {
  const { updateTeacher } = useTeachers();
  const currentYear = useCurrentAcademicYearContext();
  const { assignments, yearlessCount, isLoading: loadingSubjectAssignments, updateAssignments } = useTeacherSubjects(teacher?.id, currentYear.academic_year_id);
  const { data: subjects = [], isLoading: loadingSubjects } = useSubjectsWithClasses();

  const { data: sections = {}, isLoading: loadingSections, error: sectionsError } = useTeachingSections(currentYear.academic_year_id);
  const { data: schoolAssignments = [], isLoading: loadingSchoolAssignments, error: assignmentsError } = useSchoolTeachingAssignments(currentYear.academic_year_id);
  const [draftRows, setDraftRows] = useState<SectionAssignment[]>([]);
  const [included, setIncluded] = useState(true);
  const [coverageWarning, setCoverageWarning] = useState<string[]>([]);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [hr, setHr] = useState<TeacherHrFields>(EMPTY_HR);
  // Set of "subjectId::className" keys
  const [selectedPairs, setSelectedPairs] = useState<Set<string>>(new Set());
  const [expandedSubjects, setExpandedSubjects] = useState<Set<string>>(new Set());
  const [sendingReset, setSendingReset] = useState(false);

  useEffect(() => {
    if (teacher) {
      setEditName(teacher.name);
      setIncluded(teacher.included_in_timetable ?? true);
      setCoverageWarning([]);
      setEditEmail(teacher.email ?? "");
      setHr({
        date_of_joining: teacher.date_of_joining ?? null,
        date_of_birth: teacher.date_of_birth ?? null,
        gender: teacher.gender ?? null,
        designation: teacher.designation ?? null,
        department: teacher.department ?? null,
        qualification: teacher.qualification ?? null,
        experience_years: teacher.experience_years ?? null,
        employment_type: teacher.employment_type ?? null,
        employment_status: teacher.employment_status ?? null,
      });
    }
  }, [teacher]);

  useEffect(() => {
    setDraftRows(assignments);
    const pairs = new Set(assignments.map(a => `${a.subject_id}::${a.class_name}`));
    setSelectedPairs(pairs);
    // Auto-expand subjects that have assignments
    const subjectIds = new Set(assignments.map(a => a.subject_id));
    setExpandedSubjects(subjectIds);
  }, [assignments]);

  const hasAccount = !!teacher?.user_id;

  const handleSave = async (confirmed = false) => {
    if (!teacher || loadingSubjectAssignments || loadingSubjects || !editName.trim() || (hasAccount && !editEmail.trim())) return;
    const hrError = validateHr(hr);
    if (hrError) { toast.error(hrError); return; }

    const nextRows = [...draftRows.filter(r => selectedPairs.has(`${r.subject_id}::${r.class_name}`))];
    for (const key of selectedPairs) {
      const [subject_id, class_name] = key.split('::');
      if (!nextRows.some(r => r.subject_id === subject_id && r.class_name === class_name)) nextRows.push({ subject_id, class_name, section: null, included_in_timetable: true });
    }
    const after = [...schoolAssignments.filter(r => r.teacher_id !== teacher.id), ...nextRows.map(r => ({ ...r, teacher_id: teacher.id }))];
    const changedScope = nextRows.filter(r => assignments.some(a => a.id === r.id && normalizeSection(a.section) !== normalizeSection(r.section)));
    const losses = changedScope.flatMap(r => lostCoverage(schoolAssignments, after, r.subject_id, r.class_name, sections[r.class_name] ?? []).map(s => `${r.class_name} ${s}`));
    if (losses.length && !confirmed) { setCoverageWarning([...new Set(losses)]); return; }
    try {
      await updateTeacher.mutateAsync({
        id: teacher.id,
        name: editName.trim(),
        is_active: teacher.is_active,
        included_in_timetable: included,
        hr: {
          ...hr,
          designation: hr.designation?.trim() || null,
          department: hr.department?.trim() || null,
          qualification: hr.qualification?.trim() || null,
        },
      });
    } catch {
      return;
    }

    if (hasAccount && teacher.email && editEmail.trim() !== teacher.email) {
      const { error } = await supabase
        .from('school_teachers')
        .update({ email: editEmail.trim() })
        .eq('id', teacher.id);
      if (error) toast.error("Failed to update email");
    }

    const signature = (rows: SectionAssignment[]) => JSON.stringify(rows.map(r => [assignmentKey(r), r.included_in_timetable ?? true]).sort());
    const assignmentsChanged = signature(nextRows) !== signature(assignments);
    if (currentYear.academic_year_id && assignmentsChanged) {
      try {
        await updateAssignments.mutateAsync({ teacherId: teacher.id, academicYearId: currentYear.academic_year_id, assignments: nextRows });
      } catch { return; }
    } else if (!currentYear.academic_year_id && assignmentsChanged) {
      toast.warning("Subject assignments were not saved", { description: "Set a single current academic year first." });
    }

    onOpenChange(false);
  };

  const handleSendPasswordReset = async () => {
    if (!teacher?.user_id || !teacher.email) return;
    setSendingReset(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(teacher.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success("Password reset link sent!", { description: `Sent to ${teacher.email}` });
    } catch (err: any) {
      toast.error("Failed to send reset link", { description: err.message });
    } finally {
      setSendingReset(false);
    }
  };

  const toggleSubjectClass = (subjectId: string, className: string) => {
    const key = `${subjectId}::${className}`;
    setSelectedPairs(prev => {
      const next = new Set(prev);
      if (next.has(key)) { next.delete(key); setDraftRows(rows => rows.filter(r => !(r.subject_id === subjectId && r.class_name === className))); }
      else next.add(key);
      return next;
    });
  };

  const toggleAllClassesForSubject = (subjectId: string, classes: string[]) => {
    setSelectedPairs(prev => {
      const next = new Set(prev);
      const allSelected = classes.every(cn => next.has(`${subjectId}::${cn}`));
      classes.forEach(cn => {
        const key = `${subjectId}::${cn}`;
        if (allSelected) { next.delete(key); setDraftRows(rows => rows.filter(r => !(r.subject_id === subjectId && r.class_name === cn))); }
        else next.add(key);
      });
      return next;
    });
    // Auto-expand
    setExpandedSubjects(prev => new Set(prev).add(subjectId));
  };

  const toggleExpanded = (subjectId: string) => {
    setExpandedSubjects(prev => {
      const next = new Set(prev);
      if (next.has(subjectId)) next.delete(subjectId);
      else next.add(subjectId);
      return next;
    });
  };

  const getSubjectClassCount = (subjectId: string, classes: string[]) => {
    return classes.filter(cn => selectedPairs.has(`${subjectId}::${cn}`)).length;
  };

  const isLoading = loadingSubjectAssignments || loadingSubjects || loadingSections || loadingSchoolAssignments;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Edit Teacher</DialogTitle>
        </DialogHeader>
        <div className="flex-1 min-h-0 overflow-y-auto pr-2 space-y-6 py-4">
          <div className="space-y-2">
            <Label><User className="h-4 w-4 inline mr-1" />Full Name{" "}
              <FieldHelp label="Help about Full Name">
                <p>Use the teacher's name exactly as recorded by the school.</p>
                <p>If you are unsure, check the school's HR register or official staff records. No external verification is required.</p>
              </FieldHelp>
            </Label>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Teacher's name" />
          </div>

          <div className="space-y-2">
            <Label><Mail className="h-4 w-4 inline mr-1" />Email Address{" "}
              <FieldHelp label="Help about Email Address">
                <p>Email is optional — a teacher record can exist without it as an HR-only record.</p>
                <p>An email is only needed when the school is ready to invite the teacher to sign in, using Add User on the Users page.</p>
                <p>Use the teacher's real email address; never enter a guessed or placeholder address.</p>
              </FieldHelp>
            </Label>
            {hasAccount ? (
              <Input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="teacher@school.com" />
            ) : (
              <p className="text-xs text-muted-foreground rounded-md border bg-muted/40 px-3 py-2">No login account yet. Use Add User to invite this teacher with their email — their record and Employee ID will be linked automatically.</p>
            )}
          </div>

          <div className="space-y-2">
            <Label><IdCard className="h-4 w-4 inline mr-1" />Employee ID{" "}
              <FieldHelp label="Help about Employee ID">
                <p>EdZenAI generates this ID automatically when the teacher record is created — you never need to enter one.</p>
                <p>The ID is permanent and cannot be edited, so it stays consistent across imports, reports and academic years.</p>
              </FieldHelp>
            </Label>
            <Input value={teacher?.employee_id ?? "Assigned automatically"} readOnly disabled />
            <div className="flex items-center gap-2">
              <SystemGenerated>Assigned automatically — never changes</SystemGenerated>
            </div>
          </div>

          <TeacherHrSection value={hr} onChange={setHr} />
          <label className="flex justify-between items-center text-sm gap-3 rounded-xl border p-3">
            <span>Include in timetable <FieldHelp label="Help about staff timetable inclusion"><p>This switch only controls timetable inclusion. Login access and employment status do not change.</p></FieldHelp></span>
            <Switch checked={included} onCheckedChange={setIncluded} aria-label="Include staff member in timetable" />
          </label>

          {/* Subject-Class Assignments */}
          <div className="space-y-2">
            <Label><BookOpen className="h-4 w-4 inline mr-1" />Assigned Subjects &amp; Classes{" "}
              <FieldHelp label="Help about Assigned Subjects and Classes">
                <p>These are the subject–class combinations this teacher actually teaches in the current academic year — separate from their qualifications, which are recorded under Identity &amp; Employment.</p>
                <p>If nothing is assigned yet, tick the relevant subjects and classes here, or use the Teaching Assignments matrix on the Users page to assign teachers across all subjects at once.</p>
                <p>Assignments are saved per academic year and never change a teacher's login access.</p>
              </FieldHelp>
            </Label>
            {currentYear.name && (
              <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                <CalendarDays className="h-4 w-4 text-primary" />
                <span>Academic Year: <span className="font-medium">{currentYear.name.replace('-', '–')}</span> (Current)</span>
              </div>
            )}
            {currentYear.warning && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{currentYear.warning}</span>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Assign the subjects and classes this teacher is qualified to teach for the current academic year. The timetable will automatically use these assignments when scheduling lessons.
            </p>
            {yearlessCount > 0 && (
              <p className="text-xs text-muted-foreground">
                {yearlessCount} older assignment{yearlessCount === 1 ? "" : "s"} without an academic year {yearlessCount === 1 ? "is" : "are"} kept unchanged and not shown here.
              </p>
            )}
            {isLoading ? (
              <div className="space-y-2"><Skeleton className="h-6 w-full" /><Skeleton className="h-6 w-full" /></div>
            ) : subjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">No subjects created yet.</p>
            ) : (
              <div className="border rounded-md p-2 max-h-64 overflow-y-auto space-y-1">
                {subjects.map((subject) => {
                  const sortedClasses = sortClassNames(subject.assigned_classes);
                  const selectedCount = getSubjectClassCount(subject.id, sortedClasses);
                  const allSelected = sortedClasses.length > 0 && selectedCount === sortedClasses.length;
                  const isExpanded = expandedSubjects.has(subject.id);

                  return (
                    <div key={subject.id} className="rounded-md border bg-card">
                      <div className="flex items-center gap-2 px-3 py-2">
                        <Checkbox
                          checked={allSelected}
                          onCheckedChange={() => toggleAllClassesForSubject(subject.id, sortedClasses)}
                          disabled={sortedClasses.length === 0}
                        />
                        <button
                          type="button"
                          className="flex-1 flex items-center gap-2 text-left"
                          onClick={() => toggleExpanded(subject.id)}
                        >
                          <ChevronRight className={cn("h-4 w-4 transition-transform text-muted-foreground", isExpanded && "rotate-90")} />
                          <span className="text-sm font-medium">{subject.name}</span>
                          {selectedCount > 0 && (
                            <span className="text-xs text-muted-foreground ml-auto">
                              {selectedCount}/{sortedClasses.length} classes
                            </span>
                          )}
                        </button>
                      </div>
                      {isExpanded && sortedClasses.length > 0 && (
                        <div className="pl-10 pr-3 pb-2 space-y-1">
                          {sortedClasses.map(cn => {
                            const assigned = selectedPairs.has(`${subject.id}::${cn}`);
                            const scopeRows = draftRows.filter(r => r.subject_id === subject.id && r.class_name === cn);
                            const shown = scopeRows.length ? scopeRows : [{ subject_id: subject.id, class_name: cn, section: null, included_in_timetable: true }];
                            return <div key={cn} className="space-y-2 py-1">
                              <label className="flex items-center gap-2 cursor-pointer rounded px-2 py-0.5">
                                <Checkbox checked={assigned} onCheckedChange={() => toggleSubjectClass(subject.id, cn)} />
                                <span className="text-sm text-muted-foreground">{cn}</span>
                              </label>
                              {assigned && shown.map((row, i) => <AssignmentScopeControls key={row.id ?? i} row={row} sections={sections[cn] ?? []} disabled={!!sectionsError || !!assignmentsError}
                                onChange={next => { setCoverageWarning([]); setDraftRows(prev => {
                                  if (!scopeRows.length) return [...prev, next];
                                  return prev.map(r => r === row ? next : r);
                                }); }} />)}
                            </div>;
                          })}
                        </div>
                      )}
                      {isExpanded && sortedClasses.length === 0 && (
                        <p className="pl-10 pr-3 pb-2 text-xs text-muted-foreground">No classes assigned to this subject.</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Password Reset */}
          {hasAccount && (
          <div className="border-t pt-4 space-y-3">
            <Label className="text-muted-foreground text-sm font-medium">Password Reset</Label>
            <div className="flex items-center justify-between rounded-lg border p-3 bg-muted/30">
              <div>
                <p className="text-sm font-medium">Send Password Reset Link</p>
                <p className="text-xs text-muted-foreground">Sends a reset email to {teacher?.email || "the teacher"}.</p>
              </div>
              <Button
                type="button" variant="outline" size="sm" className="gap-1.5 shrink-0"
                disabled={sendingReset || !teacher} onClick={handleSendPasswordReset}
              >
                {sendingReset ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                Email Reset Link
              </Button>
            </div>
          </div>
          )}
        </div>
        {(sectionsError || assignmentsError) && <p role="alert" className="text-sm text-destructive">Could not load section coverage. Please retry before saving.</p>}
        {coverageWarning.length > 0 && <div role="alert" className="rounded-xl border border-destructive/30 p-3 text-sm space-y-2">
          <p>{coverageWarning.join(', ')} will lose their last teacher for the changed subject. Save narrower coverage?</p>
          <Button variant="outline" size="sm" onClick={() => handleSave(true)}>Confirm narrower coverage</Button>
        </div>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={() => handleSave()} disabled={isLoading || !!sectionsError || !!assignmentsError || updateTeacher.isPending || updateAssignments.isPending}>
            {(updateTeacher.isPending || updateAssignments.isPending) ? "Saving..." : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
