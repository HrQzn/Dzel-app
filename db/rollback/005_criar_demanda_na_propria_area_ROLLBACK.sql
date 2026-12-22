-- ============================================================================
-- ROLLBACK da migração 005 — volta a regra de criar demandas da migração 003
-- ============================================================================

ALTER POLICY "Demandas: admin ou quem edita cria" ON public.demandas
  TO public
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'demandas' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'predial' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'ar' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'limpeza' ->> 'editar')::boolean, false))
  ));
