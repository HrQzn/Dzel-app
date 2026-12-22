-- ════════════════════════════════════════════════════════════════════════
-- Migração 003 — Criar registros exige a permissão "Editar" da área
-- ════════════════════════════════════════════════════════════════════════
-- Problema: as políticas "Logado Cria ..." deixavam QUALQUER conta ativa criar
-- registros em demandas, crachás, eventos, garagem, ocorrências e visitantes,
-- mesmo só com "Ver" e mesmo fora da sua área.
--
-- Correção: criar passa a pedir o mesmo que alterar (administrador ou "Editar"
-- da área), como já era em projetos e contratos. Em demandas vale o "Editar" de
-- Demandas, Predial, Ar ou Limpeza, igual à política de alteração.
--
-- Conferido em 22/12/2026: nenhuma conta perde acesso, porque todas as que veem
-- essas abas já têm "Editar" nelas.
-- Reversível: db/rollback/003_criar_exige_editar_ROLLBACK.sql
-- ════════════════════════════════════════════════════════════════════════

ALTER POLICY "Logado Cria Demandas" ON public.demandas
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'demandas' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'predial' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'ar' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'limpeza' ->> 'editar')::boolean, false))
  ));
ALTER POLICY "Logado Cria Demandas" ON public.demandas RENAME TO "Demandas: admin ou quem edita cria";

ALTER POLICY "Logado Cria Crachas" ON public.crachas
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'crachas' ->> 'editar')::boolean, false))
  ));
ALTER POLICY "Logado Cria Crachas" ON public.crachas RENAME TO "Crachás: admin ou quem edita cria";

ALTER POLICY "Logado Cria Eventos" ON public.eventos
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'eventos' ->> 'editar')::boolean, false))
  ));
ALTER POLICY "Logado Cria Eventos" ON public.eventos RENAME TO "Eventos: admin ou quem edita cria";

ALTER POLICY "Logado Cria Frota" ON public.frota
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'veiculos' ->> 'editar')::boolean, false))
  ));
ALTER POLICY "Logado Cria Frota" ON public.frota RENAME TO "Garagem: admin ou quem edita cria";

ALTER POLICY "Logado Cria Ocorrências" ON public.ocorrencias
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'ocorrencias' ->> 'editar')::boolean, false))
  ));
ALTER POLICY "Logado Cria Ocorrências" ON public.ocorrencias RENAME TO "Ocorrências: admin ou quem edita cria";

ALTER POLICY "Logado Cria Visitantes" ON public.visitantes
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'visitantes' ->> 'editar')::boolean, false))
  ));
ALTER POLICY "Logado Cria Visitantes" ON public.visitantes RENAME TO "Visitantes: admin ou quem edita cria";
