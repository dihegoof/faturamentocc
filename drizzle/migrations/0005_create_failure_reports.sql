CREATE TABLE public.failure_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  reporter text NOT NULL DEFAULT '',
  route text,
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 4000),
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','resolvida')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX failure_reports_user_idx ON public.failure_reports (user_id, created_at DESC);
ALTER TABLE public.failure_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY fr_insert ON public.failure_reports FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND status = 'aberta' AND resolved_at IS NULL);
CREATE POLICY fr_select ON public.failure_reports FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY fr_update ON public.failure_reports FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
GRANT SELECT, INSERT, UPDATE ON public.failure_reports TO authenticated;