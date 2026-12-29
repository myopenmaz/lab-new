-- CBC M6: students can resolve metadata for verified, visible published PDFs.
-- R2 itself remains private and is accessed only through the authorized Worker.
BEGIN;
CREATE POLICY resource_files_student_read ON public.resource_files
FOR SELECT TO authenticated
USING (
  upload_state = 'verified'
  AND EXISTS (
    SELECT 1 FROM public.resources r
    WHERE r.id = resource_files.resource_id
      AND r.resource_type <> 'youtube'
      AND r.status = 'published'
      AND r.visibility = 'students'
  )
);
COMMIT;
