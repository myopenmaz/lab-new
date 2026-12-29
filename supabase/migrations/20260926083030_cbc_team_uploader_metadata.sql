-- Preserve existing authorship while recording the actual Team account that uploaded a PDF.
ALTER TABLE public.resources
  ADD COLUMN uploaded_by_member_id uuid REFERENCES public.admin_users(id) ON DELETE SET NULL;
CREATE INDEX resources_uploaded_by_member_idx ON public.resources(uploaded_by_member_id,created_at DESC)
  WHERE uploaded_by_member_id IS NOT NULL;
