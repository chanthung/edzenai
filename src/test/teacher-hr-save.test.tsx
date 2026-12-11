import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EditTeacherDialog } from "@/components/admin/EditTeacherDialog";
import type { Teacher } from "@/hooks/useTeachers";

const mocks = vi.hoisted(() => ({
  save: vi.fn(), assignments: vi.fn(), close: vi.fn(), loading: false,
  pairs: [{ subject_id: "english", class_name: "Class 2" }] as Record<string, unknown>[],
  subjects: [{ id: "english", name: "English", assigned_classes: ["Class 2"] }],
  // Fake backend: records every table touched and every assignment write.
  saved: [] as Record<string, unknown>[], tables: [] as string[],
  upserts: [] as { rows: Record<string, unknown>[]; options: unknown }[], deleted: [] as string[][],
}));
const DEFAULT_PAIRS = [{ subject_id: "english", class_name: "Class 2" }];
const DEFAULT_SUBJECTS = [{ id: "english", name: "English", assigned_classes: ["Class 2"] }];
const SECTION_B = { id: "row-b", subject_id: "english", class_name: "Class 2", section: "B", included_in_timetable: false };
const answer = (result: unknown) => {
  const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok) };
  for (const m of ["eq", "is", "select"]) q[m] = () => q;
  q.in = (_column: string, ids: string[]) => { mocks.deleted.push(ids); return q; };
  return q;
};
vi.mock("@/hooks/useTeachers", () => ({ useTeachers: () => ({ updateTeacher: { mutateAsync: mocks.save, isPending: false } }) }));
vi.mock("@/hooks/useTeacherSubjects", () => ({ useTeacherSubjects: () => ({
  assignments: mocks.pairs, yearlessCount: 0,
  isLoading: mocks.loading, updateAssignments: { mutateAsync: mocks.assignments, isPending: false },
}) }));
vi.mock("@/hooks/progress/useSubjects", () => ({ useSubjectsWithClasses: () => ({
  data: mocks.subjects, isLoading: false,
}) }));
vi.mock("@/hooks/useAcademicYears", () => ({ useCurrentAcademicYearContext: () => ({ academic_year_id: "year", name: "2026-2027" }) }));
vi.mock("@/hooks/useTeachingSections", () => ({ useTeachingSections: () => ({ data: {}, isLoading: false }) }));
vi.mock("@/hooks/useTeachingAssignments", () => ({ useSchoolTeachingAssignments: () => ({ data: [], isLoading: false }) }));
vi.mock("@/hooks/useSchool", () => ({ useSchool: () => ({ data: { id: "school" } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  mocks.tables.push(table);
  return {
    select: () => answer({ data: mocks.saved, error: null }),
    update: () => answer({ error: null }),
    upsert: (rows: Record<string, unknown>[], options: unknown) => { mocks.upserts.push({ rows, options }); return answer({ error: null }); },
    delete: () => answer({ error: null }),
  };
} } }));

const teacher: Teacher = {
  id: "teacher", user_id: "user", school_id: "school", name: "Teacher", email: "teacher@example.com",
  employee_id: "EMP-0001", role: "teacher", is_active: true, created_at: "", updated_at: "",
  employment_status: "on_leave",
};

describe("Stage 1 HR save boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks(); mocks.loading = false; mocks.save.mockResolvedValue(undefined);
    mocks.pairs = DEFAULT_PAIRS; mocks.subjects = DEFAULT_SUBJECTS;
    mocks.saved = []; mocks.tables = []; mocks.upserts = []; mocks.deleted = [];
  });
  it("preserves login access, employee ID and unchanged assignments on HR save", async () => {
    render(<EditTeacherDialog teacher={teacher} open onOpenChange={mocks.close} />);
    fireEvent.change(screen.getByPlaceholderText("e.g. Science"), { target: { value: "English" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(mocks.close).toHaveBeenCalledWith(false));
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      id: "teacher", is_active: true, hr: expect.objectContaining({ department: "English", employment_status: "on_leave" }),
    }));
    expect(mocks.save.mock.calls[0][0]).not.toHaveProperty("employee_id");
    expect(mocks.assignments).not.toHaveBeenCalled();
  });
  it("blocks HR save while assignments are loading", () => {
    mocks.loading = true;
    render(<EditTeacherDialog teacher={teacher} open onOpenChange={mocks.close} />);
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("leaves a section-specific, excluded assignment untouched on a name and email edit", async () => {
    mocks.pairs = [SECTION_B];
    render(<EditTeacherDialog teacher={teacher} open onOpenChange={mocks.close} />);
    fireEvent.change(screen.getByPlaceholderText("Teacher's name"), { target: { value: "Renamed Teacher" } });
    fireEvent.change(screen.getByPlaceholderText("teacher@school.com"), { target: { value: "renamed@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(mocks.close).toHaveBeenCalledWith(false));
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ id: "teacher", name: "Renamed Teacher" }));
    // The assignment save never runs and no write of any kind reaches the assignments table.
    expect(mocks.assignments).not.toHaveBeenCalled();
    expect(mocks.tables).toEqual(["school_teachers"]);
    expect(mocks.upserts).toEqual([]);
    expect(mocks.deleted).toEqual([]);
    expect(mocks.pairs).toEqual([{ id: "row-b", subject_id: "english", class_name: "Class 2", section: "B", included_in_timetable: false }]);
  });
  it("hands the section-specific row to the save unchanged when another class is ticked", async () => {
    mocks.pairs = [SECTION_B];
    mocks.subjects = [{ id: "english", name: "English", assigned_classes: ["Class 2", "Class 3"] }];
    mocks.assignments.mockResolvedValue(undefined);
    render(<EditTeacherDialog teacher={teacher} open onOpenChange={mocks.close} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Class 3" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(mocks.close).toHaveBeenCalledWith(false));
    expect(mocks.assignments).toHaveBeenCalledTimes(1);
    const sent = mocks.assignments.mock.calls[0][0].assignments;
    expect(sent).toHaveLength(2);
    expect(sent).toContainEqual({ id: "row-b", subject_id: "english", class_name: "Class 2", section: "B", included_in_timetable: false });
    expect(sent).toContainEqual({ subject_id: "english", class_name: "Class 3", section: null, included_in_timetable: true });
  });
  it("saves with the same row id, section and inclusion flag, and removes nothing", async () => {
    const { useTeacherSubjects } = await vi.importActual<typeof import("@/hooks/useTeacherSubjects")>("@/hooks/useTeacherSubjects");
    mocks.saved = [SECTION_B];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
    const { result } = renderHook(() => useTeacherSubjects(undefined, null), { wrapper });
    await result.current.updateAssignments.mutateAsync({ teacherId: "teacher", academicYearId: "year", assignments: [
      SECTION_B, { subject_id: "english", class_name: "Class 3", section: null, included_in_timetable: true },
    ] });
    expect(mocks.upserts).toHaveLength(1);
    expect(mocks.upserts[0].rows).toContainEqual({
      id: "row-b", school_id: "school", academic_year_id: "year", teacher_id: "teacher",
      subject_id: "english", class_name: "Class 2", section: "B", included_in_timetable: false,
    });
    expect(mocks.upserts[0].rows).toHaveLength(2);
    expect(mocks.deleted).toEqual([]);
  });
});
