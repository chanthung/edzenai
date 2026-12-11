-- Invented timetable-only examples for isolated drafts; no real school/person data.
-- Existing generated examples are left untouched. Separate demo admin, no emails sent.
INSERT INTO auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,raw_app_meta_data,raw_user_meta_data)
VALUES ('00000000-0000-0000-0000-000000000000','a2000000-0000-4000-8000-000000000001','authenticated','authenticated','stage2-demo@example.com',extensions.crypt('isolated-draft-example-only',extensions.gen_salt('bf')),now(),'2020-01-01',now(),'','','','', '{"provider":"email","providers":["email"]}', '{"name":"Draft Administrator"}') ON CONFLICT (id) DO NOTHING;
INSERT INTO auth.identities (id,user_id,provider,provider_id,identity_data,created_at,updated_at) VALUES ('a2000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000001','email','a2000000-0000-4000-8000-000000000001','{"sub":"a2000000-0000-4000-8000-000000000001","email":"stage2-demo@example.com"}',now(),now()) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.schools (id,name,onboarding_completed,trial_end_date,subscription_plan) VALUES ('a2000000-0000-4000-8000-000000000010','Maple Grove Example School',true,'2030-12-31','pro') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.school_admins (user_id,school_id,is_primary) VALUES ('a2000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000010',true) ON CONFLICT DO NOTHING;
INSERT INTO public.user_roles (user_id,role) VALUES ('a2000000-0000-4000-8000-000000000001','school_admin') ON CONFLICT DO NOTHING;
INSERT INTO public.academic_years (id,school_id,name,start_date,end_date,is_active) VALUES ('a2000000-0000-4000-8000-000000000020','a2000000-0000-4000-8000-000000000010','2026-2027','2026-04-01','2027-03-31',true) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.school_teachers (id,school_id,name,role,user_id,is_active,employment_status) VALUES
 ('a2000000-0000-4000-8000-000000000031','a2000000-0000-4000-8000-000000000010','Mira Patel','teacher',NULL,true,'on_leave'),
 ('a2000000-0000-4000-8000-000000000032','a2000000-0000-4000-8000-000000000010','Owen Das','teacher',NULL,true,'active'),
 ('a2000000-0000-4000-8000-000000000033','a2000000-0000-4000-8000-000000000010','Leah Roy','teacher',NULL,true,'active') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.subjects (id,school_id,name,code) VALUES
 ('a2000000-0000-4000-8000-000000000041','a2000000-0000-4000-8000-000000000010','Mathematics','MATH'),
 ('a2000000-0000-4000-8000-000000000042','a2000000-0000-4000-8000-000000000010','English','ENG') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.subject_class_assignments (subject_id,school_id,class_name) VALUES
 ('a2000000-0000-4000-8000-000000000041','a2000000-0000-4000-8000-000000000010','Class 5'),
 ('a2000000-0000-4000-8000-000000000042','a2000000-0000-4000-8000-000000000010','Class 5'),
 ('a2000000-0000-4000-8000-000000000042','a2000000-0000-4000-8000-000000000010','Class 2') ON CONFLICT DO NOTHING;
INSERT INTO public.timetable_subject_requirements (school_id,academic_year_id,class_name,section,subject_id,periods_per_week,status) VALUES
 ('a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','Class 5','A','a2000000-0000-4000-8000-000000000041',5,'active'),
 ('a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','Class 5','B','a2000000-0000-4000-8000-000000000041',5,'active'),
 ('a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','Class 5','C','a2000000-0000-4000-8000-000000000041',5,'active'),
 ('a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','Class 5','A','a2000000-0000-4000-8000-000000000042',5,'draft'),
 ('a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','Class 5','B','a2000000-0000-4000-8000-000000000042',5,'draft'),
 ('a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','Class 5','C','a2000000-0000-4000-8000-000000000042',5,'draft'),
 ('a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','Class 2','A','a2000000-0000-4000-8000-000000000042',5,'active') ON CONFLICT DO NOTHING;
INSERT INTO public.teacher_subject_assignments (id,school_id,academic_year_id,teacher_id,subject_id,class_name) VALUES
 ('a2000000-0000-4000-8000-000000000051','a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','a2000000-0000-4000-8000-000000000031','a2000000-0000-4000-8000-000000000041','Class 5'),
 ('a2000000-0000-4000-8000-000000000052','a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','a2000000-0000-4000-8000-000000000031','a2000000-0000-4000-8000-000000000042','Class 5'),
 ('a2000000-0000-4000-8000-000000000053','a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000020','a2000000-0000-4000-8000-000000000031','a2000000-0000-4000-8000-000000000042','Class 2') ON CONFLICT (id) DO NOTHING;
