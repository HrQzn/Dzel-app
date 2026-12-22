# Arquivos no Cloudflare R2

Dados e textos ficam no Supabase. Fotos, anexos e PDFs ficam no R2, em um espaço privado.
O navegador não tem chave do R2: fala com o Worker `arquivos.js`, que confere no banco o que
cada conta pode fazer (migração `db/migrations/008_arquivos_r2.sql`).

- **Limite:** 9 GB, abaixo dos 10 GB gratuitos. Ao chegar nele, novos envios são recusados.
  O valor está em `interno.arquivos_config.limite`, em bytes. A conta considera só os arquivos
  do Dzel: outros espaços na mesma conta Cloudflare também gastam os 10 GB.
- **Limpeza:** tela Armazenamento, só para administrador. O aviso aparece a partir de 80%.
- **Sem R2:** com `ARQUIVOS_URL` vazio em `assets/js/01-core.js`, o app funciona como antes.

## Ativação

Feita em 2026-12-22. Os passos ficam para o caso de refazer em outra conta.

1. No painel da Cloudflare, ativar o R2 e abrir Workers & Pages uma vez (cria o endereço `workers.dev`).
2. Criar o espaço `dzel-arquivos`, sem acesso público.
3. Aplicar a migração 008.
4. Publicar o Worker conforme `wrangler.jsonc`, com dois segredos longos e aleatórios:
   `ASSINATURA` e `CHAVE_BANCO`.
5. Gravar no banco só o resumo da `CHAVE_BANCO`:
   `update interno.arquivos_config set chave_hash = '<SHA-256 da chave, em hexadecimal>';`
6. Pôr o endereço do Worker em `ARQUIVOS_URL` (`assets/js/01-core.js`) e no
   Content-Security-Policy do `index.html`, em `img-src` e `connect-src`.
