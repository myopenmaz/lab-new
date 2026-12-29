-- Keep a private record while R2 deletion is pending. Student routes require published=true.
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS deleting_at timestamptz;

-- Do not cascade-delete PDF rows when removing a course: their R2 keys must be deleted first.
ALTER TABLE public.resources DROP CONSTRAINT resources_course_id_fkey;
ALTER TABLE public.resources ADD CONSTRAINT resources_course_id_fkey
  FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE RESTRICT;
