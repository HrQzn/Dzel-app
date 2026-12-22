# Migrações de banco — Dzel

Migrações SQL versionadas do projeto Supabase **Dzel_Cogespa**
(`cmdmjprdsxglfjvohcyp`). Cada migração em `migrations/` tem um par em `rollback/`.

Como não há CLI do Supabase neste ambiente, as migrações foram aplicadas via
painel/API e ficam aqui como **fonte da verdade versionada** do schema de
autorização. Aplique em ordem numérica; para reverter, rode o rollback de mesmo número.

| # | Arquivo | O que faz | Reversível |
|---|---------|-----------|:---:|
| 001 | `migrations/001_fix_privilege_escalation.sql` | Torna `public.profiles` a única fonte de verdade de autorização; corrige a escalada de privilégio via `user_metadata`. | ✅ |
| 002 | `migrations/002_restrict_profiles_read.sql` | LGPD: cada usuário lê apenas o próprio perfil. | ✅ |
| 003 | `migrations/003_criar_exige_editar.sql` | Criar registros exige "Editar" da área. | ✅ |
| 004 | `migrations/004_ler_exige_ver.sql` | Ler registros exige "Ver" da área. | ✅ |
| 005 | `migrations/005_criar_demanda_na_propria_area.sql` | Criar demanda exige "Editar" na área da própria demanda. | ✅ |
| 006 | `migrations/006_reforco_de_permissoes.sql` | Alterar e excluir por área, auditoria carimbada pelo banco, dados das contas só de `profiles`, sem acesso às tabelas sem login. | ✅ |

## ⚠️ Sobre os rollbacks

Os arquivos em `rollback/` restauram o estado **anterior** — o que significa
**reintroduzir as falhas de segurança** que as migrações corrigiram. Use apenas
em recuperação emergencial, se uma migração causar regressão de autenticação.

## Detalhes por migração

### 001 — Correção de escalada de privilégio (CRÍTICO)
Antes: `is_admin`/`permissoes` vinham de `auth.users.raw_user_meta_data` (editável
pelo próprio usuário via `auth.updateUser`) e o trigger `sincronizar_permissoes()` os
copiava para `profiles` em todo UPDATE. Qualquer usuário logado podia virar admin.

Depois: `profiles` é a fonte de verdade; o trigger só propaga dados sensíveis na
criação (feita por função validada); as funções `admin_*` validam contra
`profiles.is_admin`; `admin_update_user_meta` grava a autorização direto em `profiles`.

### 002 — Restrição de leitura de perfis (LGPD)
Antes: a policy `Ler Perfis` deixava qualquer autenticado ler todos os perfis.
Depois: policy `Ler Proprio Perfil` limita a leitura a `id = auth.uid()`. A tela de
administração continua funcionando via `admin_get_users()` (`SECURITY DEFINER`).

### 003 — Criar registros exige "Editar"
Antes: as policies `Logado Cria ...` deixavam qualquer conta ativa criar registros em
demandas, crachás, eventos, garagem, ocorrências e visitantes, mesmo só com "Ver" e
mesmo fora da sua área.
Depois: criar pede o mesmo que alterar (administrador ou "Editar" da área), como já era
em projetos e contratos. A tela acompanha: sem "Editar", o botão "Novo" não aparece.

### 004 — Ler registros exige "Ver"
Administrador lê tudo; as outras contas leem as áreas em que têm "Ver", como nas telas.
Quem tem só Predial, Ar ou Limpeza lê as demandas da própria área. Quem decide a área é
a função `areas_da_demanda`, que repete `getCategoriaDemanda`
(`assets/js/02-dados-sla.js`): se mudar uma, mude a outra. Os arquivos anexados seguem a
mesma regra.

### 005 — Criar demanda na própria área
Antes: quem tinha "Editar" só em Predial, Ar ou Limpeza conseguia, por fora da tela,
criar demanda de outra área. Depois: cria só as da própria área; administrador e quem
tem "Editar" em Demandas (Geral) criam qualquer uma. Usa a função da 004: para voltar,
rode primeiro o rollback da 005 e depois o da 004.

### 006 — Reforço das permissões
- **Alterar e excluir** pedem conta ativa. Em demandas, valem "Editar" e "Excluir" da
  área da própria demanda, como já era para ler e criar.
- **Auditoria:** quem fez e quando são gravados pelo banco. Antes vinham do navegador e
  podiam ser trocados.
- **Contas:** a tela Usuários mostra o que está em `public.profiles`. Os dados guardados
  em `auth.users` podem ser alterados pela própria conta e não valem mais nem para o nome.
- **Funções `admin_*`:** pedem administrador ativo. Senha nova: 8 caracteres ou mais.
- **Arquivos:** enviar e apagar pedem "Editar" da área da pasta (`demandas/`,
  `ocorrencias/`, `projetos/`, `contratos/`).
- **Sem login** não há acesso às tabelas: com a sessão vencida, o app recebe um erro e
  mantém os dados na tela, em vez de receber listas vazias.
- `profiles` e `logs_auditoria` não são alteradas direto pelo app.
