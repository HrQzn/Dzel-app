-- ============================================================================
-- Migração 006 — reforço das permissões no banco
-- ============================================================================
-- 1. Alterar e excluir pedem conta ativa. Em demandas, valem "Editar" e "Excluir" da
--    área da própria demanda (função areas_da_demanda, da migração 004).
-- 2. Auditoria: quem fez e quando são gravados pelo banco, não pelo navegador.
-- 3. A tela Usuários mostra o que está em public.profiles. Os dados guardados em
--    auth.users podem ser alterados pela própria conta e não valem para isso.
-- 4. As funções admin_* pedem administrador ativo; senha nova com 8 caracteres ou mais.
-- 5. Arquivos: enviar e apagar pedem "Editar" da área da pasta.
-- 6. Sem login, nenhum acesso às tabelas. Permissões e auditoria não são alteradas
--    direto pelo app.
--
-- Volta: db/rollback/006_reforco_de_permissoes_ROLLBACK.sql
-- ============================================================================

-- 1. Alterar e excluir --------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('visitantes',  'visitantes',  'Visitantes',  'Permissao Editar Visitantes',  'Permissao Deletar Visitantes'),
      ('frota',       'veiculos',    'Garagem',     'Permissao Editar Frota',       'Permissao Deletar Frota'),
      ('eventos',     'eventos',     'Eventos',     'Permissao Editar Eventos',     'Permissao Deletar Eventos'),
      ('crachas',     'crachas',     'Crachás',     'Permissao Editar Crachas',     'Permissao Deletar Crachas'),
      ('ocorrencias', 'ocorrencias', 'Ocorrências', 'Permissao Editar Ocorrências', 'Permissao Deletar Ocorrências')
    ) AS v(tabela, modulo, nome, editar, excluir)
  LOOP
    EXECUTE format('ALTER POLICY %I ON public.%I TO authenticated USING (EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
        OR COALESCE((p.permissoes -> %L ->> ''editar'')::boolean, false))))', r.editar, r.tabela, r.modulo);
    EXECUTE format('ALTER POLICY %I ON public.%I RENAME TO %I', r.editar, r.tabela, r.nome || ': admin ou quem edita altera');
    EXECUTE format('ALTER POLICY %I ON public.%I TO authenticated USING (EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
        OR COALESCE((p.permissoes -> %L ->> ''excluir'')::boolean, false))))', r.excluir, r.tabela, r.modulo);
    EXECUTE format('ALTER POLICY %I ON public.%I RENAME TO %I', r.excluir, r.tabela, r.nome || ': admin ou quem exclui apaga');
  END LOOP;
END $$;

ALTER POLICY "Permissao Editar Demandas" ON public.demandas
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
        OR COALESCE((p.permissoes -> 'demandas' ->> 'editar')::boolean, false))
    )
    OR public.areas_da_demanda(titulo, setor, contratada) && (
      SELECT array_agg(a.area)
      FROM public.profiles p
      CROSS JOIN unnest(ARRAY['predial', 'ar', 'limpeza']) AS a(area)
      WHERE p.id = (SELECT auth.uid()) AND p.ativo
        AND COALESCE((p.permissoes -> a.area ->> 'editar')::boolean, false)
    )
  );
ALTER POLICY "Permissao Editar Demandas" ON public.demandas RENAME TO "Demandas: admin ou quem edita a área altera";

ALTER POLICY "Permissao Deletar Demandas" ON public.demandas
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
        OR COALESCE((p.permissoes -> 'demandas' ->> 'excluir')::boolean, false))
    )
    OR public.areas_da_demanda(titulo, setor, contratada) && (
      SELECT array_agg(a.area)
      FROM public.profiles p
      CROSS JOIN unnest(ARRAY['predial', 'ar', 'limpeza']) AS a(area)
      WHERE p.id = (SELECT auth.uid()) AND p.ativo
        AND COALESCE((p.permissoes -> a.area ->> 'excluir')::boolean, false)
    )
  );
ALTER POLICY "Permissao Deletar Demandas" ON public.demandas RENAME TO "Demandas: admin ou quem exclui na área apaga";

-- 2. Auditoria ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.carimbar_log()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- Sem login (tarefas internas do banco) fica o que foi informado.
  IF auth.uid() IS NOT NULL THEN
    NEW.usuario := (SELECT coalesce(p.nome, p.email) FROM public.profiles p WHERE p.id = auth.uid());
    NEW.data_hora := now();
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.carimbar_log() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER logs_carimbo BEFORE INSERT ON public.logs_auditoria
  FOR EACH ROW EXECUTE FUNCTION public.carimbar_log();

ALTER POLICY "Apenas Admin Vê Logs" ON public.logs_auditoria
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND p.is_admin
  ));

-- 3. Dados das contas ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sincronizar_permissoes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
declare
  eh_admin boolean;
begin
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_admin = true and p.ativo
  ) into eh_admin;

  if TG_OP = 'INSERT' then
    insert into public.profiles (id, email, nome, is_admin, permissoes)
    values (
      new.id,
      new.email,
      new.raw_user_meta_data->>'nome',
      case when eh_admin then coalesce((new.raw_user_meta_data->>'is_admin')::boolean, false) else false end,
      case when eh_admin then coalesce((new.raw_user_meta_data->>'permissoes')::jsonb, '{}'::jsonb) else '{}'::jsonb end
    )
    on conflict (id) do update set
      nome = excluded.nome,
      is_admin = excluded.is_admin,
      permissoes = excluded.permissoes;
  else
    -- O nome não é copiado daqui: a própria conta pode alterar raw_user_meta_data.
    -- Quem muda o nome é o administrador, por admin_update_user_meta.
    update public.profiles set email = new.email where id = new.id;
    if not found then
      insert into public.profiles (id, email, nome, is_admin, permissoes)
      values (new.id, new.email, new.raw_user_meta_data->>'nome', false, '{}'::jsonb);
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_get_users()
RETURNS TABLE(usr_id uuid, usr_email character varying, usr_meta jsonb, usr_last_login timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'auth', 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true AND ativo) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  RETURN QUERY
  SELECT u.id, u.email::varchar,
         jsonb_build_object('nome', coalesce(p.nome, u.raw_user_meta_data ->> 'nome'),
                            'is_admin', coalesce(p.is_admin, false),
                            'permissoes', coalesce(p.permissoes, '{}'::jsonb)),
         u.last_sign_in_at
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  ORDER BY u.created_at DESC;
END;
$function$;

-- 4. Funções do administrador -------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_user(email_input text, pass_input text, nome_input text, is_admin_input boolean, permissoes_input jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'auth', 'public', 'extensions'
AS $function$
declare
  new_id uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin = true and ativo) then
    raise exception 'Acesso negado: Apenas administradores podem criar usuários.';
  end if;
  if length(coalesce(pass_input, '')) < 8 then
    raise exception 'A senha precisa ter pelo menos 8 caracteres.';
  end if;

  new_id := gen_random_uuid();

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  values (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated',
    email_input, crypt(pass_input, gen_salt('bf', 10)), now(),
    '{"provider":"email","providers":["email"]}',
    json_build_object('nome', nome_input, 'is_admin', is_admin_input, 'permissoes', permissoes_input)::jsonb,
    now(), now(), '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  values (
    gen_random_uuid(), new_id,
    jsonb_build_object('sub', new_id::text, 'email', email_input),
    'email', email_input, now(), now(), now()
  );

  -- Perfil definido aqui, nao pelo metadata do cliente
  insert into public.profiles (id, email, nome, is_admin, permissoes, ativo)
  values (new_id, email_input, nome_input, coalesce(is_admin_input, false),
          coalesce(permissoes_input, '{}'::jsonb), true)
  on conflict (id) do update set
    nome       = excluded.nome,
    email      = excluded.email,
    is_admin   = excluded.is_admin,
    permissoes = excluded.permissoes,
    ativo      = true;

  return new_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_user_meta(user_id_input uuid, nome_input text, role_input text, is_admin_input boolean, permissoes_input jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'auth', 'public'
AS $function$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin = true and ativo) then
    raise exception 'Acesso negado: Apenas administradores podem editar usuários.';
  end if;

  update auth.users
     set raw_user_meta_data = json_build_object(
           'nome', nome_input, 'role', role_input,
           'is_admin', is_admin_input, 'permissoes', permissoes_input)::jsonb,
         updated_at = now()
   where id = user_id_input;

  update public.profiles
     set nome = nome_input,
         is_admin = coalesce(is_admin_input, false),
         permissoes = coalesce(permissoes_input, '{}'::jsonb),
         ativo = true
   where id = user_id_input;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_user(user_id_input uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'auth', 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true AND ativo) THEN
    RAISE EXCEPTION 'Acesso negado: Apenas administradores podem excluir usuários.';
  END IF;
  IF user_id_input = auth.uid() THEN
    RAISE EXCEPTION 'Você não pode excluir o próprio usuário.';
  END IF;
  DELETE FROM auth.users WHERE id = user_id_input;
END;
$function$;

-- 5. Arquivos -----------------------------------------------------------------
DROP POLICY "Anexos: usuário ativo envia" ON storage.objects;
CREATE POLICY "Anexos: admin ou quem edita a área envia" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'anexos' AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR (split_part(objects.name, '/', 1) = 'demandas' AND (
           COALESCE((p.permissoes -> 'demandas' ->> 'editar')::boolean, false)
        OR COALESCE((p.permissoes -> 'predial' ->> 'editar')::boolean, false)
        OR COALESCE((p.permissoes -> 'ar' ->> 'editar')::boolean, false)
        OR COALESCE((p.permissoes -> 'limpeza' ->> 'editar')::boolean, false)))
      OR (split_part(objects.name, '/', 1) = 'ocorrencias' AND COALESCE((p.permissoes -> 'ocorrencias' ->> 'editar')::boolean, false))
      OR (split_part(objects.name, '/', 1) = 'projetos' AND COALESCE((p.permissoes -> 'projetos' ->> 'editar')::boolean, false))
      OR (split_part(objects.name, '/', 1) = 'contratos' AND COALESCE((p.permissoes -> 'contratos' ->> 'editar')::boolean, false)))
  ));

DROP POLICY "Anexos: admin ou quem edita apaga" ON storage.objects;
CREATE POLICY "Anexos: admin ou quem edita a área apaga" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'anexos' AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR (split_part(objects.name, '/', 1) = 'demandas' AND (
           COALESCE((p.permissoes -> 'demandas' ->> 'editar')::boolean, false)
        OR COALESCE((p.permissoes -> 'predial' ->> 'editar')::boolean, false)
        OR COALESCE((p.permissoes -> 'ar' ->> 'editar')::boolean, false)
        OR COALESCE((p.permissoes -> 'limpeza' ->> 'editar')::boolean, false)))
      OR (split_part(objects.name, '/', 1) = 'ocorrencias' AND COALESCE((p.permissoes -> 'ocorrencias' ->> 'editar')::boolean, false))
      OR (split_part(objects.name, '/', 1) = 'projetos' AND COALESCE((p.permissoes -> 'projetos' ->> 'editar')::boolean, false))
      OR (split_part(objects.name, '/', 1) = 'contratos' AND COALESCE((p.permissoes -> 'contratos' ->> 'editar')::boolean, false)))
  ));

-- 6. Acessos às tabelas --------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM authenticated;
-- Permissões e auditoria: o app só lê os perfis e só acrescenta registros. Quem grava
-- em profiles são as funções admin_*.
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM authenticated;
REVOKE UPDATE, DELETE ON public.logs_auditoria FROM authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
