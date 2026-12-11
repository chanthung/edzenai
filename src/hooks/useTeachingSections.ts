import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useSchool } from './useSchool';
import { sectionsByClass } from '@/lib/teaching-sections';

export function useTeachingSections(yearId?: string | null) {
  const { data: school } = useSchool();
  return useQuery({
    queryKey: ['teaching-sections', school?.id, yearId],
    enabled: !!school?.id && !!yearId,
    queryFn: async () => {
      if (!school?.id || !yearId) return {};
      const { data, error } = await supabase.from('timetable_subject_requirements')
        .select('class_name, section').eq('school_id',school.id).eq('academic_year_id',yearId);
      if (error) throw error;
      return sectionsByClass(data ?? []);
    },
  });
}
