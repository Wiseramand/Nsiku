DROP POLICY IF EXISTS memberships_insert_self ON public.law_firm_memberships;
CREATE POLICY memberships_insert_scoped ON public.law_firm_memberships
  FOR INSERT
  WITH CHECK (
    (
      user_id = current_setting('app.user_id', true)
      AND EXISTS (
        SELECT 1 FROM public.law_firms
        WHERE id = tenant_id
          AND created_by = current_setting('app.user_id', true)
      )
    )
    OR (
      tenant_id::text = current_setting('app.tenant_id', true)
      AND current_setting('app.manage_members', true) = 'on'
    )
  );
