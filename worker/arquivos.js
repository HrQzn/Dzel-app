// ════════════════════════════════════════════════════════════════
// Arquivos do Dzel no Cloudflare R2.
// O navegador nunca recebe chave do R2: fala com este Worker usando o login do
// Supabase, e quem decide o que cada conta pode é o banco (migração 008).
//
//   POST /enviar?area=visitantes   corpo = arquivo      → { path }
//   POST /links     { paths }                           → { links: { path: url } }
//   POST /apagar    { paths }                           → { apagados }
//   POST /limpar    { alvo, dias }  (administrador)     → { apagados, continua }
//   GET  /<path>?ate=…&ass=…        endereço temporário → o arquivo
// ════════════════════════════════════════════════════════════════
const TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
const MAX = 10 * 1024 * 1024;
const LOTE = 500;
const VALIDADE = 3600; // segundos

// Qualquer origem pode chamar: o acesso vem do login no cabeçalho, não de cookie.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' };

class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const json = (dados, status = 200) => Response.json(dados, { status, headers: { ...CORS, 'Cache-Control': 'no-store' } });

async function banco(env, auth, funcao, args) {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${funcao}`, {
        method: 'POST',
        headers: { apikey: env.SUPABASE_KEY, authorization: auth, 'content-type': 'application/json' },
        body: JSON.stringify(args)
    });
    if (r.ok) return r.status === 204 ? null : r.json();
    const e = await r.json().catch(() => ({}));
    if (r.status === 401) throw new Erro(401, 'Sua sessão venceu. Entre de novo.');
    // Só passam as mensagens escritas na migração 008
    if (e.code === '42501') throw new Erro(403, /^permission denied/.test(e.message) ? 'Acesso negado.' : e.message);
    if (e.code === '53100') throw new Erro(507, e.message);
    console.error(funcao, r.status, e.code, e.message);
    throw new Erro(502, 'O banco não respondeu. Tente de novo.');
}

const chaveHmac = (env) => crypto.subtle.importKey('raw', new TextEncoder().encode(env.ASSINATURA), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const texto = (path, ate) => new TextEncoder().encode(`${path}\n${ate}`);
const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

function listaDe(corpo) {
    const p = corpo && corpo.paths;
    if (!Array.isArray(p) || p.length > LOTE || p.some(x => typeof x !== 'string')) throw new Erro(400, 'Pedido inválido.');
    return p;
}

async function enviar(req, env, auth, url) {
    const tipo = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!Object.hasOwn(TIPOS, tipo)) throw new Erro(415, 'Envie uma imagem (JPG, PNG ou WebP) ou um PDF.');
    if (Number(req.headers.get('content-length')) > MAX) throw new Erro(413, 'O arquivo passa de 10 MB.');
    const area = url.searchParams.get('area') || '';
    if (!/^(demandas|ocorrencias|projetos|contratos|visitantes)$/.test(area)) throw new Erro(400, 'Área inválida.');
    const dados = await req.arrayBuffer();
    if (!dados.byteLength) throw new Erro(400, 'O arquivo está vazio.');
    if (dados.byteLength > MAX) throw new Erro(413, 'O arquivo passa de 10 MB.');

    const path = `r2/${area}/${new Date().getFullYear()}/${crypto.randomUUID()}.${TIPOS[tipo]}`;
    // Primeiro reserva o espaço no banco (permissão e limite), depois grava
    await banco(env, auth, 'arquivos_registrar', { chave: env.CHAVE_BANCO, caminho: path, bytes: dados.byteLength, mime: tipo });
    try {
        await env.ARQUIVOS.put(path, dados, { httpMetadata: { contentType: tipo } });
    } catch (e) {
        await banco(env, auth, 'arquivos_dar_baixa', { chave: env.CHAVE_BANCO, caminhos: [path] }).catch(() => {});
        throw e;
    }
    return json({ path });
}

async function links(req, env, auth, url) {
    const liberados = await banco(env, auth, 'arquivos_liberados', { caminhos: listaDe(await req.json()) });
    const chave = await chaveHmac(env), ate = Math.floor(Date.now() / 1000) + VALIDADE;
    const pares = await Promise.all(liberados.map(async p => [p, `${url.origin}/${p}?ate=${ate}&ass=${hex(await crypto.subtle.sign('HMAC', chave, texto(p, ate)))}`]));
    return json({ links: Object.fromEntries(pares) });
}

// Apaga primeiro no R2 e depois no banco: se parar no meio, basta repetir.
async function apagar(req, env, auth) {
    const caminhos = await banco(env, auth, 'arquivos_apagaveis', { chave: env.CHAVE_BANCO, caminhos: listaDe(await req.json()) });
    if (caminhos.length) {
        await env.ARQUIVOS.delete(caminhos);
        await banco(env, auth, 'arquivos_dar_baixa', { chave: env.CHAVE_BANCO, caminhos });
    }
    return json({ apagados: caminhos.length });
}

async function limpar(req, env, auth) {
    const { alvo, dias } = await req.json();
    if (typeof alvo !== 'string' || !Number.isInteger(dias) || dias < 1) throw new Erro(400, 'Pedido inválido.');
    const caminhos = await banco(env, auth, 'arquivos_limpeza_lista', { chave: env.CHAVE_BANCO, alvo, dias });
    if (caminhos.length) {
        await env.ARQUIVOS.delete(caminhos);
        await banco(env, auth, 'arquivos_limpeza_baixa', { chave: env.CHAVE_BANCO, caminhos });
    }
    return json({ apagados: caminhos.length, continua: caminhos.length === LOTE });
}

async function abrir(env, url) {
    const path = url.pathname.slice(1), ate = Number(url.searchParams.get('ate')), ass = url.searchParams.get('ass') || '';
    if (!/^[0-9a-f]{64}$/.test(ass) || !(ate > Date.now() / 1000)) throw new Erro(403, 'Este endereço venceu. Abra o arquivo de novo pelo Dzel.');
    const bytes = Uint8Array.from(ass.match(/../g), h => parseInt(h, 16));
    if (!await crypto.subtle.verify('HMAC', await chaveHmac(env), bytes, texto(path, ate))) throw new Erro(403, 'Endereço inválido.');
    const o = await env.ARQUIVOS.get(path);
    if (!o) throw new Erro(404, 'Arquivo não encontrado.');
    return new Response(o.body, { headers: { ...CORS,
        'Content-Type': o.httpMetadata.contentType, 'Content-Length': String(o.size), 'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'Cache-Control': `private, max-age=${VALIDADE}` } });
}

export default {
    async fetch(req, env) {
        const url = new URL(req.url);
        try {
            if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
            if (req.method === 'GET') return await abrir(env, url);
            const rota = { '/enviar': enviar, '/links': links, '/apagar': apagar, '/limpar': limpar }[url.pathname];
            if (req.method !== 'POST' || !rota) throw new Erro(404, 'Não encontrado.');
            const auth = req.headers.get('authorization') || '';
            if (!/^Bearer \S+$/.test(auth)) throw new Erro(401, 'Entre no Dzel para continuar.');
            return await rota(req, env, auth, url);
        } catch (e) {
            if (e instanceof Erro) return json({ erro: e.message }, e.status);
            if (e instanceof SyntaxError) return json({ erro: 'Pedido inválido.' }, 400);
            console.error(e);
            return json({ erro: 'Não foi possível concluir. Tente de novo.' }, 500);
        }
    }
};
