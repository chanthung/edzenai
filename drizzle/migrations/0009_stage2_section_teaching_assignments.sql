SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DO $guard$
BEGIN
  IF current_setting('server_version_num')::integer < 150000 THEN
    RAISE EXCEPTION 'Stage 2 requires PostgreSQL 15 or newer';
  END IF;
END $guard$;
LOCK TABLE public.teacher_subject_assignments IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.teacher_subject_assignments ADD COLUMN IF NOT EXISTS section text NULL;
COMMENT ON COLUMN public.teacher_subject_assignments.section IS
 'NULL section = this teacher is assigned to ALL sections of this class (legacy behavior) — review and split per section if the class has more than one section.';
ALTER TABLE public.teacher_subject_assignments ADD COLUMN IF NOT EXISTS included_in_timetable boolean NOT NULL DEFAULT true;
ALTER TABLE public.school_teachers ADD COLUMN IF NOT EXISTS included_in_timetable boolean NOT NULL DEFAULT true;
DO $uniq$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.teacher_subject_assignments'::regclass AND conname='tsa_unique_assignment') THEN
    ALTER TABLE public.teacher_subject_assignments ADD CONSTRAINT tsa_unique_assignment
      UNIQUE NULLS NOT DISTINCT (school_id, academic_year_id, teacher_id, subject_id, class_name, section);
  END IF;
END $uniq$;
DROP INDEX IF EXISTS public.tsa_teacher_subject_school_class_year_uidx;