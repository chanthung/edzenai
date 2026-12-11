import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useSchool } from './useSchool';
import { toast } from 'sonner';
import { assignmentKey, normalizeAssignment, normalizeSection, splitAssignment, type SectionAssignment } from '@/lib/teaching-sections';

export interface TeacherSubjectClassAssignment extends SectionAssignment {}

/** Year-scoped, RLS-scoped assignments. No delete-all/reinsert: unchanged scope and flags survive. */
export function useTeacherSubjects(teacherId?: string, academicYearId?: string | null) {
  const { data: school } = useSchool();
  const queryClient = useQueryClient();
  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ['teacher-subject-assignments', teacherId, academicYearId, school?.id],
    queryFn: async () => {
      if (!teacherId || !academicYearId || !school?.id) return [];
      const { data, error } = await supabase.from('teacher_subject_assignments')
        .select('id, subject_id, class_name, section, included_in_timetable')
        .eq('school_id',school.id).eq('teacher_id',teacherId).eq('academic_year_id',academicYearId);
      if (error) throw error;
      return data as TeacherSubjectClassAssignment[];
    },
    enabled: !!teacherId && !!academicYearId && !!school?.id,
  });
  const { data: yearlessCount = 0 } = useQuery({
    queryKey: ['teacher-subject-assignments-yearless',teacherId],
    queryFn: async () => {
      if (!teacherId) return 0;
      const { count,error } = await supabase.from('teacher_subject_assignments').select('id',{count:'exact',head:true}).eq('teacher_id',teacherId).is('academic_year_id',null);
      if(error) throw error;
      return count ?? 0;
    }, enabled: !!teacherId,
  });
  const refresh = () => {
    queryClient.invalidateQueries({queryKey:['teacher-subject-assignments']});
  };
  const onError = (error: Error) => { refresh(); toast.error(error.message || 'Failed to update subject assignments'); };
  const updateAssignments = useMutation({
    mutationFn: async ({teacherId,academicYearId,assignments:newAssignments}:{teacherId:string;academicYearId:string;assignments:TeacherSubjectClassAssignment[]}) => {
      if(!school?.id || !academicYearId) throw new Error('School and academic year are required');
      const {data:old,error:readError} = await supabase.from('teacher_subject_assignments')
        .select('id,subject_id,class_name,section,included_in_timetable').eq('school_id',school.id).eq('teacher_id',teacherId).eq('academic_year_id',academicYearId);
      if(readError) throw readError;
      const next = newAssignments.map(normalizeAssignment);
      if(new Set(next.map(assignmentKey)).size !== next.length) throw new Error('Duplicate subject/class/section assignment');
      // Write the entire desired batch first; a failed insert never erases old coverage.
      if(next.length) {
        const {error} = await supabase.from('teacher_subject_assignments').upsert(next.map(a=>({
          ...(old?.find(r => assignmentKey(r) === assignmentKey(a))?.id ? { id: old?.find(r => assignmentKey(r) === assignmentKey(a))?.id } : {}),
          school_id:school.id,academic_year_id:academicYearId,teacher_id:teacherId,
          subject_id:a.subject_id,class_name:a.class_name,section:a.section,included_in_timetable:a.included_in_timetable,
        })),{onConflict:'school_id,academic_year_id,teacher_id,subject_id,class_name,section'});
        if(error) throw error;
      }
      const keys = new Set(next.map(assignmentKey));
      const stale = (old ?? []).filter(a=>!keys.has(assignmentKey(a))).map(a=>a.id);
      if(stale.length) {
        const {error} = await supabase.from('teacher_subject_assignments').delete().eq('school_id',school.id).eq('academic_year_id',academicYearId).eq('teacher_id',teacherId).in('id',stale);
        if(error) throw new Error('New assignments saved, but old coverage could not be removed. Refresh and review before retrying.');
      }
    },
    onSuccess:()=>{refresh();toast.success('Subject assignments updated');},onError,
  });
  const splitAssignments = useMutation({
    mutationFn: async ({row,academicYearId,teachers}:{row:SectionAssignment;academicYearId:string;teachers:Record<string,string>}) => {
      if(!school?.id || !row.id || normalizeSection(row.section)!==null) throw new Error('Select a saved All Sections assignment');
      const {data:reqs,error:re} = await supabase.from('timetable_subject_requirements').select('section').eq('school_id',school.id).eq('academic_year_id',academicYearId).eq('class_name',row.class_name);
      if(re) throw re;
      const sections = [...new Set((reqs ?? []).map(r=>normalizeSection(r.section)).filter((s):s is string=>s!==null))];
      const next = splitAssignment(row,sections,teachers);
      const {data:source,error:se} = await supabase.from('teacher_subject_assignments').select('id').eq('id',row.id).eq('school_id',school.id).eq('academic_year_id',academicYearId).is('section',null).maybeSingle();
      if(se) throw se;
      if(!source) throw new Error('Assignment changed. Refresh before splitting.');
      // One upsert statement writes every section together under existing RLS. Only then remove the exact source row.
      const {error:we} = await supabase.from('teacher_subject_assignments').upsert(next.map(a=>({
        teacher_id:a.teacher_id as string,subject_id:a.subject_id,class_name:a.class_name,section:a.section,
        included_in_timetable:a.included_in_timetable,school_id:school.id,academic_year_id:academicYearId,
      })),{onConflict:'school_id,academic_year_id,teacher_id,subject_id,class_name,section'});
      if(we) throw we;
      const {error:de} = await supabase.from('teacher_subject_assignments').delete().eq('id',source.id).eq('school_id',school.id).eq('academic_year_id',academicYearId).is('section',null);
      if(de) throw new Error('Section rows saved, but All Sections could not be removed. Refresh and review.');
    }, onSuccess:()=>{refresh();toast.success('Assignment split across sections');},onError,
  });
  return {assignments,assignedSubjectIds:[...new Set(assignments.map(a=>a.subject_id))],yearlessCount,isLoading,updateAssignments,splitAssignments};
}
