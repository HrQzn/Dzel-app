        // ════════════════════════════════════════════════════════════════
        // ETAPA 2: campos novos nos formulários que já existiam
        // (unidade, origem, observações, foto, dados da reserva de eventos,
        // encerramento e anexos de ocorrências). Os campos são colocados
        // nos formulários por aqui e cada gravação junta os valores com
        // extrasDe(chave); cada edição preenche com preencherExtras().
        // Fotos e anexos vão para o Cloudflare R2, pelo Worker em ARQUIVOS_URL (01-core.js).
        // O começo do caminho diz onde o arquivo está: "r2/" é no R2; sem isso, no espaço
        // privado "anexos" do Supabase.
        // ════════════════════════════════════════════════════════════════
        const UNIDADES = ['Sede', 'Arouche', 'Armênia', 'EFAPE'];
        const ORIGENS = ['CRM', 'E-mail', 'WhatsApp', 'Telefone', 'Presencial', 'Preventiva', 'Proativa', 'Relatório da contratada'];

        // Fotos da demanda, na ordem: a primeira fica em foto_path e as outras em mais_fotos
        const MAX_FOTOS = 6;
        window.fotosDe = (d) => d ? [d.foto_path, ...(d.mais_fotos || [])].filter(Boolean) : [];

        // Unidade da demanda: a gravada ou, nas antigas, a que o local indica
        window.unidadeDe = function (d) {
            if (d && d.unidade) return d.unidade;
            const l = typeof _pnLocal === 'function' ? _pnLocal(d && d.setor) : {};
            return l.un && UNIDADES.includes(l.un) ? l.un : 'Sede';
        };

        (function () {
            const opc = (lista) => lista.map(o => `<option>${o}</option>`).join('');
            const sel = (col, rot, lista, vazio, classe = '') => `<label class="ex-campo${classe}"><span>${rot}</span><select data-col="${col}">${vazio ? `<option value="">${vazio}</option>` : ''}${opc(lista)}</select></label>`;
            const txt = (col, rot, ph, tipo = 'text', extra = '', classe = '') => `<label class="ex-campo${classe}"><span>${rot}</span><input type="${tipo}" data-col="${col}" placeholder="${ph || ''}" ${extra}></label>`;
            const area = (col, rot, ph) => `<label class="ex-campo largo"><span>${rot}</span><textarea data-col="${col}" rows="3" placeholder="${ph}"></textarea></label>`;
            const foto = `<div class="ex-campo largo ex-fotos"><span>Fotos <small>opcional, até ${MAX_FOTOS}. Saem na segunda página da O.S.</small></span>
                <ul class="ex-fotos-lista"></ul>
                <input type="file" multiple accept="image/*" data-fotos aria-label="Adicionar fotos da demanda">
                <small class="ex-fotos-conta" role="status"></small></div>`;
            const DEMANDA = sel('unidade', 'Unidade', UNIDADES) + sel('origem', 'Origem', ORIGENS, 'Não informada')
                + `<label class="ex-campo largo" hidden><span>Projeto <small>opcional</small></span><select data-col="projeto_id" data-num="1" disabled><option value="">Sem projeto</option></select></label>`
                + area('observacoes', 'Observações <small>opcional</small>', 'O que mais é importante saber sobre o pedido') + foto;
            const CAMPOS = {
                demandas: DEMANDA, predial: DEMANDA, ar: DEMANDA, limpeza: DEMANDA,
                visitantes: sel('unidade', 'Unidade', UNIDADES, '', ' largo'),
                veiculos: sel('unidade', 'Unidade', UNIDADES, '', ' largo'),
                eventos: txt('hora_inicio', 'Horário de início', '', 'time', '', ' meio') + txt('hora_fim', 'Horário de término', '', 'time', '', ' meio')
                    + txt('chamado', 'Chamado', 'Nº do chamado no CRM') + txt('unidade_solicitante', 'Unidade solicitante', 'Ex.: SUPED')
                    + txt('ramal', 'Ramal', 'Ramal de contato', 'text', 'inputmode="numeric"') + txt('layout', 'Layout', 'Ex.: auditório, mesas em U')
                    + txt('cadeiras', 'Cadeiras', 'Quantidade', 'number', 'min="0"', ' meio') + txt('mesas', 'Mesas', 'Quantidade', 'number', 'min="0"', ' meio')
                    + txt('audiovisual', 'Audiovisual', 'Ex.: microfone, projetor, som')
                    + `<label class="ex-check"><input type="checkbox" data-col="suporte_tecnico"> Suporte técnico no evento</label>`
                    + `<p class="ex-conflito largo" role="status" hidden></p>`,
                ocorrencias: `<label class="ex-campo largo" hidden><span>Contrato <small>opcional</small></span><select data-col="contrato_id" data-num="1" disabled><option value="">Sem contrato vinculado</option></select></label>`
                    + txt('data_encerramento', 'Data de encerramento <small>se encerrada</small>', '', 'datetime-local', 'data-se-vazio="manter" data-iso="1"', ' largo')
                    + `<div class="ex-campo largo"><span>Anexos <small>fotos ou relatório em PDF</small></span><ul class="ex-anexos"></ul>
                       <input type="file" multiple accept="image/*,application/pdf" data-anexos="anexos" aria-label="Anexos da ocorrência"></div>`
            };
            const FORM = { demandas: 'form-demanda', predial: 'form-predial', ar: 'form-ar', limpeza: 'form-limpeza', visitantes: 'form-visitante', veiculos: 'form-veiculo', eventos: 'form-evento', ocorrencias: 'form-ocorrencia' };
            for (const chave in CAMPOS) {
                const form = document.getElementById(FORM[chave]); if (!form) continue;
                const box = document.createElement('div');
                box.className = 'ex-grade'; box.dataset.chave = chave; box.innerHTML = CAMPOS[chave];
                const botoes = form.querySelector('.btn-container');
                form.insertBefore(box, botoes || null);
                form.addEventListener('reset', () => setTimeout(() => preencherExtras(chave, null), 0));
            }
        })();

        // Android: com accept só de imagem, o Chrome abre o seletor de fotos do sistema, que não tem a
        // câmera. Aceitar também PDF faz abrir o seletor comum, com Câmera e Arquivos; o que não for
        // imagem é recusado depois da escolha.
        if (/Android/i.test(navigator.userAgent)) document.querySelectorAll('input[type="file"][accept="image/*"]').forEach(i => { i.accept = 'image/*,application/pdf'; });
        window.ehImagem = (file) => file.type ? file.type.startsWith('image/') : /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
        const FOTO_NAO_LIDA = 'o celular não liberou esta foto. Escolha-a pelo app Arquivos ou envie um print dela.';
        const FOTO_CORTADA = 'esta foto chegou incompleta do celular. Envie um print dela.';

        function _exBox(chave) { return document.querySelector(`.ex-grade[data-chave="${chave}"]`); }

        // ── Arquivos ──
        async function _exComprimir(file) {
            if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(heic|heif)$/i.test(file.name)) return file;
            const desenhar = (img, w, h) => {
                const r = Math.min(1, 1600 / Math.max(w, h));
                const c = document.createElement('canvas'); c.width = Math.round(w * r); c.height = Math.round(h * r);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                return c;
            };
            let c;
            try { const bmp = await createImageBitmap(file); c = desenhar(bmp, bmp.width, bmp.height); }
            catch (e) {
                // createImageBitmap recusa foto cortada; o <img> desenha o que veio e deixa o resto transparente
                const img = new Image(), url = URL.createObjectURL(file);
                try { img.src = url; await img.decode(); c = desenhar(img, img.naturalWidth, img.naturalHeight); }
                catch (e2) {
                    if (/^image\/(jpeg|png|webp)$/i.test(file.type)) throw new Error(FOTO_CORTADA);
                    return file;   // formato que este navegador não abre (HEIC)
                } finally { URL.revokeObjectURL(url); }
                if (!c.getContext('2d').getImageData(0, c.height - 1, 1, 1).data[3]) throw new Error(FOTO_CORTADA);
            }
            const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.82));
            return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
        }
        // Pedido ao Worker de arquivos, com o login de quem está usando
        async function _exPedir(rota, corpo, tipo = 'application/json') {
            const { data } = await sb.auth.getSession();
            const token = data && data.session && data.session.access_token;
            if (!token) throw new Error('Sua sessão venceu. Entre de novo.');
            let r;
            for (let vez = 1; !r; vez++) {   // rede de celular oscila: tenta até 3 vezes
                try { r = await fetch(ARQUIVOS_URL + rota, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': tipo }, body: corpo }); }
                catch (e) {
                    if (vez === 3) throw new Error('sem conexão com o armazenamento. Confira a internet e tente de novo.');
                    await new Promise(ok => setTimeout(ok, vez * 1000));
                }
            }
            const res = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(res.erro || 'o armazenamento não respondeu.');
            return res;
        }
        window.pedirArquivos = (rota, dados) => _exPedir(rota, JSON.stringify(dados));
        // Copia o arquivo para a memória. No Android, o tamanho informado vem do índice da galeria e pode
        // ser maior que o da foto: aí o Chrome recusa a leitura inteira, mas lê os pedaços que existem.
        // Só para imagem, porque a compressão confere depois se ela chegou até o fim.
        async function _exLer(file) {
            let partes = [], erro;
            try { partes = [await file.arrayBuffer()]; }
            catch (e) {
                erro = e;
                let pos = 0, passo = ehImagem(file) ? 1024 * 1024 : 0, achouFim = false;
                while (pos < file.size && passo >= 1) {
                    const ate = Math.min(file.size, pos + passo);
                    try { partes.push(await file.slice(pos, ate).arrayBuffer()); pos = ate; }
                    catch (e2) { achouFim = true; }
                    if (achouFim) passo = Math.floor(passo / 2);   // fecha no último byte
                }
            }
            const lido = new File(partes, file.name, { type: file.type });
            if (lido.size) return lido;
            throw Object.assign(new Error(ehImagem(file) ? FOTO_NAO_LIDA : 'o celular não liberou o arquivo. Baixe-o para o aparelho e escolha de novo.'), { causa: erro ? erro.name : 'vazio' });
        }
        // Lê e reduz. A falha vai para a auditoria com o que o aparelho informou, para achar a causa de longe.
        const _exProntos = new WeakSet();
        window.prepararArquivo = async function (file) {
            if (_exProntos.has(file)) return file;
            let lido;
            try {
                lido = await _exLer(file);
                const pronto = await _exComprimir(lido);
                _exProntos.add(pronto);
                return pronto;
            } catch (e) {
                registrarLog('Falha', 'Fotos', `${file.name} (${file.type || 'sem tipo'}): o aparelho informou ${file.size} bytes e entregou ${lido ? lido.size : 0}. ${e.causa || 'Imagem incompleta'}.`);
                throw e;
            }
        };
        window.enviarArquivo = async function (pasta, file) {
            const f = await prepararArquivo(file);
            if (f.size > 10 * 1024 * 1024) throw new Error(`"${file.name}" passa de 10 MB.`);
            if (ARQUIVOS_URL) return (await _exPedir('/enviar?area=' + encodeURIComponent(pasta), f, f.type || 'application/octet-stream')).path;
            const ext = ((f.name.match(/\.(\w+)$/) || [])[1] || (f.type === 'application/pdf' ? 'pdf' : 'jpg')).toLowerCase();
            const nome = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2);
            const path = `${pasta}/${new Date().getFullYear()}/${nome}.${ext}`;
            const { error } = await sb.storage.from('anexos').upload(path, f, { contentType: f.type || undefined, upsert: false });
            if (error) throw error;
            return path;
        };
        const _exUrls = new Map();
        const _exNoR2 = (path) => String(path || '').startsWith('r2/');
        // Endereços de vários arquivos do R2 de uma vez: Map caminho → endereço
        async function _exUrlsR2(paths) {
            const falta = [...new Set(paths)].filter(p => { const c = _exUrls.get(p); return !(c && c.ate > Date.now()); });
            for (let i = 0; i < falta.length; i += 500) {
                const { links } = await pedirArquivos('/links', { paths: falta.slice(i, i + 500) });
                for (const p in links) _exUrls.set(p, { url: links[p], ate: Date.now() + 3500 * 1000 });
            }
            return new Map(paths.map(p => { const c = _exUrls.get(p); return [p, c && c.ate > Date.now() ? c.url : null]; }));
        }
        // Apaga arquivos que já saíram dos registros. Se falhar, a limpeza da tela
        // Armazenamento ("sem registro") recolhe depois.
        window.apagarArquivos = async function (paths) {
            const r2 = paths.filter(_exNoR2), sup = paths.filter(p => p && !_exNoR2(p) && !p.startsWith('data:'));
            try {
                if (r2.length && ARQUIVOS_URL) await pedirArquivos('/apagar', { paths: r2 });
                if (sup.length) await sb.storage.from('anexos').remove(sup);
            } catch (e) { console.warn('apagarArquivos:', e.message); }
        };
        // Troca as iniciais pela foto em cada [data-foto]
        window.carregarFotos = async function (raiz) {
            const els = [...raiz.querySelectorAll('[data-foto]')]; if (!els.length || !ARQUIVOS_URL) return;
            let urls; try { urls = await _exUrlsR2(els.map(el => el.dataset.foto)); } catch (e) { return; }
            els.forEach(el => {
                const u = urls.get(el.dataset.foto); if (!u || !el.isConnected) return;
                const img = new Image(); img.className = el.className; img.alt = '';
                img.onload = () => { if (el.isConnected) el.replaceWith(img); };
                img.src = u;
            });
        };
        window.urlAnexo = async function (path) {
            if (!path) return null;
            const c = _exUrls.get(path); if (c && c.ate > Date.now()) return c.url;
            try {
                if (_exNoR2(path)) return ARQUIVOS_URL ? (await _exUrlsR2([path])).get(path) : null;
                const { data, error } = await sb.storage.from('anexos').createSignedUrl(path, 3600);
                if (error || !data) return null;
                _exUrls.set(path, { url: data.signedUrl, ate: Date.now() + 3500 * 1000 });
                return data.signedUrl;
            } catch (e) { return null; }
        };

        // ── Ler e preencher ──
        window.extrasDe = async function (chave, antigo) {
            const box = _exBox(chave); if (!box) return {};
            const out = {};
            box.querySelectorAll('[data-col]').forEach(el => {
                if (el.disabled) return;
                let v;
                if (el.type === 'checkbox') v = el.checked;
                else if (el.type === 'number') v = el.value === '' ? null : Math.max(0, parseInt(el.value, 10) || 0);
                else v = String(el.value || '').trim();
                if (v === '') { if (el.dataset.seVazio === 'manter') return; v = null; }
                else if (el.dataset.num && typeof v === 'string') v = parseInt(v, 10) || null;
                else if (el.dataset.iso && v) v = DateUtils.toDatabaseISO(v);
                else if (typeof v === 'string' && (el.tagName === 'TEXTAREA' || el.type === 'text')) v = v.toUpperCase();
                out[el.dataset.col] = v;
            });
            const avisos = [];
            const f = box.querySelector('[data-fotos]');
            if (f) {
                const paths = [], botao = box.closest('form').querySelector('[type="submit"]');
                // Se a gravação falhar, tentar de novo não reenvia a foto. Passada 1 hora, reenvia:
                // arquivo sem registro pode sair na limpeza 2 horas depois do envio (migração 010)
                const falta = x => !x.path || x.enviada < Date.now() - 3600 * 1000;
                if (botao) botao.disabled = true;   // evita gravar duas vezes enquanto as fotos sobem
                const rotulo = botao && botao.innerText;
                if (botao && (f._fotos || []).some(falta)) botao.innerText = 'Enviando fotos...';
                try {
                    await f._lendo;   // salvou logo depois de escolher
                    for (const x of f._fotos || []) {
                        if (falta(x)) {
                            try { x.path = await enviarArquivo('demandas', x.file); x.enviada = Date.now(); }
                            catch (e) { avisos.push(`"${x.file.name}" não foi enviada: ` + (e.message || e)); continue; }
                        }
                        paths.push(x.path);
                    }
                } finally { if (botao) { botao.disabled = false; botao.innerText = rotulo; } }
                out.foto_path = paths[0] || null;
                out.mais_fotos = paths.slice(1);
            }
            const a = box.querySelector('[data-anexos]');
            if (a) {
                let lista = [];
                try { lista = JSON.parse(a.dataset.atuais || '[]'); } catch (e) {}
                lista = lista.filter(x => !x.remover).map(({ remover, ...x }) => x);
                for (const file of Array.from(a.files || [])) {
                    try { lista.push({ path: await enviarArquivo(chave, file), nome: file.name, tipo: file.type, tamanho: file.size }); }
                    catch (e) { avisos.push(`"${file.name}" não foi enviado: ` + (e.message || e)); }
                }
                out[a.dataset.anexos] = lista;
            }
            if (avisos.length && typeof showToast === 'function') showToast(avisos.join(' '), 'warning', 7000);
            return out;
        };
        window.preencherExtras = function (chave, item) {
            const box = _exBox(chave); if (!box) return;
            window.preencherOpcoesProjeto?.(box, item);
            window.preencherOpcoesContrato?.(box, item);
            box.querySelectorAll('[data-col]').forEach(el => {
                const v = item ? item[el.dataset.col] : null;
                if (el.type === 'checkbox') el.checked = !!v;
                else if (el.dataset.iso) el.value = v ? DateUtils.isoParaInputBRT(v) : '';
                else if (el.tagName === 'SELECT') {
                    const alvo = String(v == null ? '' : v).toUpperCase();
                    const op = [...el.options].find(o => (o.value || o.text).toUpperCase() === alvo);
                    el.value = op ? op.value || op.text : (el.querySelector('option[value=""]') ? '' : el.options[0].value);
                    if (!op && v && el.dataset.col === 'unidade' && typeof unidadeDe === 'function') el.value = unidadeDe(item);
                }
                else el.value = v == null ? '' : v;
            });
            const f = box.querySelector('[data-fotos]');
            if (f) {
                (f._fotos || []).forEach(x => { if (x.file) URL.revokeObjectURL(x.url); });
                f.value = ''; f._fotos = fotosDe(item).map(path => ({ path }));
                _exListaFotos(f);
                f._fotos.forEach(x => urlAnexo(x.path).then(u => { if (u) { x.url = u; if (f._fotos.includes(x)) _exListaFotos(f); } }));
            }
            const a = box.querySelector('[data-anexos]');
            if (a) { a.value = ''; a.dataset.atuais = JSON.stringify((item && item[a.dataset.anexos]) || []); _exListaAnexos(a); }
            if (chave === 'eventos') conferirConflitoEvento();
        };
        function _exListaFotos(input) {
            const box = input.closest('.ex-fotos'), n = input._fotos.length;
            box.querySelector('.ex-fotos-lista').innerHTML = input._fotos.map((x, i) => `<li>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener"><img src="${esc(x.url)}" alt="Foto ${i + 1}"></a>` : '<span class="ex-foto-vazia"><i class="fas fa-image" aria-hidden="true"></i></span>'}
                <button type="button" class="ex-foto-tirar" data-i="${i}" title="Remover" aria-label="Remover a foto ${i + 1}"><i class="fas fa-xmark" aria-hidden="true"></i></button></li>`).join('');
            box.querySelector('.ex-fotos-conta').textContent = n ? `${n} de ${MAX_FOTOS} fotos` : '';
            input.disabled = n >= MAX_FOTOS;
        }
        // As fotos escolhidas se somam às que já estão: no celular elas vêm uma por vez, da câmera
        document.addEventListener('change', (e) => {
            const input = e.target.closest('[data-fotos]'); if (!input || !input.files.length) return;
            const novas = [...input.files], fotos = input._fotos, vagas = MAX_FOTOS - fotos.length;
            if (novas.length > vagas) showToast(`Cada demanda aceita até ${MAX_FOTOS} fotos. ${novas.length - vagas === 1 ? 'Uma ficou' : novas.length - vagas + ' ficaram'} de fora.`, 'warning');
            const conta = input.closest('.ex-fotos').querySelector('.ex-fotos-conta');
            conta.textContent = 'Carregando...'; input.disabled = true;
            input._lendo = (async () => {
                const falhas = [];
                for (const nova of novas.slice(0, vagas)) {   // uma por vez, para não encher a memória do celular
                    if (!ehImagem(nova)) { falhas.push(`"${nova.name}" não é uma imagem.`); continue; }
                    try { const file = await prepararArquivo(nova); fotos.push({ file, url: URL.createObjectURL(file) }); }
                    catch (err) { falhas.push(`"${nova.name}": ${err.message}`); }
                }
                if (falhas.length) showToast(falhas.join(' '), 'warning', 8000);
                if (input._fotos === fotos) { input.value = ''; _exListaFotos(input); }   // o formulário ainda é o mesmo
            })();
        });
        function _exListaAnexos(input) {
            const ul = input.parentElement.querySelector('.ex-anexos'); if (!ul) return;
            let lista = []; try { lista = JSON.parse(input.dataset.atuais || '[]'); } catch (e) {}
            ul.innerHTML = lista.map((x, i) => `<li class="${x.remover ? 'removido' : ''}"><a data-path="${esc(x.path)}" href="#" class="ex-anexo-link">${esc(x.nome || 'anexo')}</a>
                <button type="button" class="ex-anexo-tirar" data-i="${i}">${x.remover ? 'Manter' : 'Remover'}</button></li>`).join('');
        }
        document.addEventListener('click', async (e) => {
            const tirarFoto = e.target.closest('.ex-foto-tirar');
            if (tirarFoto) {
                const input = tirarFoto.closest('.ex-fotos').querySelector('[data-fotos]');
                const [x] = input._fotos.splice(Number(tirarFoto.dataset.i), 1);
                if (x && x.file) URL.revokeObjectURL(x.url);
                _exListaFotos(input); input.focus(); return;
            }
            const tirar = e.target.closest('.ex-anexo-tirar');
            if (tirar) {
                const input = tirar.closest('.ex-campo').querySelector('[data-anexos]');
                const lista = JSON.parse(input.dataset.atuais || '[]'); const x = lista[Number(tirar.dataset.i)];
                if (x) x.remover = !x.remover;
                input.dataset.atuais = JSON.stringify(lista); _exListaAnexos(input); return;
            }
            const link = e.target.closest('a.ex-anexo-link, a.anexo-abrir');
            if (link) { e.preventDefault(); const u = await urlAnexo(link.dataset.path); if (u) window.open(u, '_blank', 'noopener'); else showToast('Não foi possível abrir o anexo.', 'warning'); }
        });

        // ── Eventos: aviso de conflito de espaço e horário ──
        function _exNormLocal(s) { return String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
        window.conferirConflitoEvento = function () {
            const box = _exBox('eventos'); const aviso = box && box.querySelector('.ex-conflito'); if (!aviso) return [];
            const data = (document.getElementById('evento-data') || {}).value, local = _exNormLocal((document.getElementById('evento-local') || {}).value);
            const ini = box.querySelector('[data-col="hora_inicio"]').value, fim = box.querySelector('[data-col="hora_fim"]').value;
            const id = String((document.getElementById('evento-id-edit') || {}).value || '');
            if (!data || !local || typeof eventos === 'undefined') { aviso.hidden = true; return []; }
            const choque = eventos.filter(ev => {
                if (String(ev.id) === id || ev.data !== data) return false;
                const l = _exNormLocal(ev.local); if (!l || !(l.includes(local) || local.includes(l))) return false;
                if (!ini || !fim || !ev.hora_inicio || !ev.hora_fim) return true;
                return ini < ev.hora_fim && ev.hora_inicio < fim;
            });
            if (!choque.length) { aviso.hidden = true; return []; }
            aviso.hidden = false;
            aviso.textContent = `Esse espaço já tem ${choque.length === 1 ? 'um evento' : choque.length + ' eventos'} nessa data${ini && fim ? ' e horário' : ''}: `
                + choque.map(ev => ev.nome + (ev.hora_inicio ? ` (${ev.hora_inicio}${ev.hora_fim ? ' às ' + ev.hora_fim : ''})` : '')).join('; ') + '.';
            return choque;
        };
        document.addEventListener('input', (e) => { if (e.target.closest('#form-evento')) conferirConflitoEvento(); });
        document.addEventListener('change', (e) => { if (e.target.closest('#form-evento')) conferirConflitoEvento(); });
