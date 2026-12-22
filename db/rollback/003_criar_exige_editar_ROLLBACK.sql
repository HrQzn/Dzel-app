-- ════════════════════════════════════════════════════════════════════════
-- ROLLBACK da migração 003 — volta a deixar qualquer conta ativa criar registros
-- ════════════════════════════════════════════════════════════════════════
-- Atenção: reabre a criação de registros por contas só com "Ver" e fora da área.
-- ════════════════════════════════════════════════════════════════════════

ALTER POLICY "Demandas: admin ou quem edita cria" ON public.demandas
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Demandas: admin ou quem edita cria" ON public.demandas RENAME TO "Logado Cria Demandas";

ALTER POLICY "Crachás: admin ou quem edita cria" ON public.crachas
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Crachás: admin ou quem edita cria" ON public.crachas RENAME TO "Logado Cria Crachas";

ALTER POLICY "Eventos: admin ou quem edita cria" ON public.eventos
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Eventos: admin ou quem edita cria" ON public.eventos RENAME TO "Logado Cria Eventos";

ALTER POLICY "Garagem: admin ou quem edita cria" ON public.frota
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Garagem: admin ou quem edita cria" ON public.frota RENAME TO "Logado Cria Frota";

ALTER POLICY "Ocorrências: admin ou quem edita cria" ON public.ocorrencias
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Ocorrências: admin ou quem edita cria" ON public.ocorrencias RENAME TO "Logado Cria Ocorrências";

ALTER POLICY "Visitantes: admin ou quem edita cria" ON public.visitantes
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Visitantes: admin ou quem edita cria" ON public.visitantes RENAME TO "Logado Cria Visitantes";
