        // ════════════════════════════════════════════════════════════════
        // PAINEL — um quadro só, calculado no navegador a partir das demandas
        // já carregadas. Em cima, o agora: quantas estão em aberto, quanto
        // passaram do prazo e quais resolver primeiro. Embaixo, o desempenho
        // no período escolhido. Laranja tem um significado só no quadro:
        // passou do prazo de SLA. Respeita o escopo do usuário
        // (demandasEscopoDash) e usa só HTML, SVG e as variáveis do tema,
        // então muda de cor junto com o tema e não depende do Chart.js.
        // ════════════════════════════════════════════════════════════════
        const _PN_CATS = [
            { cat: 'PREDIAL', nome: 'Predial',         aba: 'predial' },
            { cat: 'AR',      nome: 'Ar condicionado', aba: 'ar' },
            { cat: 'LIMPEZA', nome: 'Limpeza',         aba: 'limpeza' },
            { cat: 'RAMAL',   nome: 'Telefonia',       aba: null },
            { cat: 'OUTROS',  nome: 'Outros serviços', aba: null }
        ];
        // Serviço gravado em "contratada" → nome na tela
        const _PN_SERVICOS = {
            'MANUTENÇÃO PREDIAL': 'Predial', 'LIMPEZA': 'Limpeza', 'AR CONDICIONADO': 'Ar condicionado', 'TELEFONIA': 'Telefonia',
            'COPA': 'Copa', 'SEGURANÇA E ACESSO': 'Segurança e acesso', 'SUPORTE TI': 'Suporte de TI', 'CARIMBOS': 'Carimbos',
            'ELEVADORES': 'Elevadores', 'VIGILÂNCIA': 'Vigilância', 'BOMBEIRO': 'Bombeiro', 'PURIFICADOR DE ÁGUA': 'Purificador de água', 'EQUIPE INTERNA': 'Equipe interna'
        };
        const _PN_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
        const _PN_GRUPOS = [
            ['Banheiros e vestiários', /BANHEIR|VESTIAR|SANITAR|LAVABO|\bWC\b/],
            ['Teatro', /TEATRO|AUDITORIO/],
            ['Salão Nobre', /SALAO NOBRE/],
            ['Gabinete', /GABINETE|SECRETARIO|CERIMONIAL/],
            ['Área externa, garagem e portaria', /EXTERN|GARAGEM|ESTACIONAMENTO|PORTARIA|GUARITA|CANCELA|SAIDA|CALCADA|FACHADA|PATIO|JARDIM|TELHADO/],
            ['Corredores, halls, copas e recepção', /CORREDOR|HALL|COPA|RECEPCAO|BEBEDOURO|ESCADA|ELEVADOR|REFEITORIO|ENTRADA/]
        ];

        function _pnNorm(s) { return String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
        function _pnSalaValida(n) { return (n >= 1 && n <= 69) || (n >= 100 && n <= 143) || (n >= 201 && n <= 244); }
        // Onde fica a demanda: sala da Sede, grupo de locais da Sede ou outra unidade
        function _pnLocal(setor) {
            const s = _pnNorm(setor);
            if (/AROUCHE/.test(s)) return { un: 'Arouche' };
            if (/ARMENIA/.test(s)) return { un: 'Armênia' };
            if (/EFAPE/.test(s)) return { un: 'EFAPE' };
            if (/CASA VERDE|TENENTE PENA|ENDERECO/.test(s)) return { un: 'Endereços externos' };
            const m = s.match(/\bSALAS?\s*(\d{1,3})(?!\d)/) || s.match(/^(\d{1,3})(?!\d)(?!\s*[º°O]?\s*ANDAR)/);
            if (m) { const n = parseInt(m[1], 10); if (_pnSalaValida(n)) return { sala: n }; }
            for (const [nome, re] of _PN_GRUPOS) if (re.test(s)) return { grupo: nome };
            return { grupo: 'Outros locais da Sede' };
        }
        function _pnHoje() { return DateUtils.getNowBRT(); }
        function _pnChaveMes(dt) { return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'); }
        function _pnMesAnterior(chave) { const [y, m] = chave.split('-').map(Number); return _pnChaveMes(new Date(y, m - 2, 1)); }
        function _pnNomeMes(chave, comAno = true) {
            const [y, m] = chave.split('-');
            const nome = _PN_MESES[parseInt(m, 10) - 1] || '';
            return nome.charAt(0).toUpperCase() + nome.slice(1) + (comAno ? ' de ' + y : '');
        }
        function _pnNum(n) { return Number(n || 0).toLocaleString('pt-BR'); }
        // Duração em horas úteis → [valor, unidade] para os números grandes
        function _pnDuracao(horas) {
            if (horas == null || isNaN(horas)) return ['—', ''];
            if (horas < 24) return [String(Math.max(1, Math.round(horas))), Math.round(horas) <= 1 ? 'hora útil' : 'horas úteis'];
            return [(horas / 24).toFixed(1).replace('.', ','), 'dias úteis'];
        }
        function _pnPodeVerGeral() { return pode('demandas', 'ver'); }
        // Aba onde a demanda pode ser aberta pelo usuário (geral ou a técnica dele)
        function _pnAbaDe(d) {
            if (_pnPodeVerGeral()) return 'demandas';
            const c = _PN_CATS.find(x => x.cat === getCategoriaCached(d));
            return c && c.aba && pode(c.aba, 'ver') ? c.aba : null;
        }
        function _pnPrimeiraAbaDemandas() {
            if (_pnPodeVerGeral()) return 'demandas';
            const c = _PN_CATS.find(x => x.aba && pode(x.aba, 'ver'));
            return c ? c.aba : null;
        }
        // Aba onde a pessoa pode criar demanda (precisa de Editar): a geral ou a primeira técnica dela
        function _pnAbaNovaDemanda() {
            return ['demandas', ..._PN_CATS.map(c => c.aba)].find(a => a && pode(a, 'ver') && pode(a, 'editar')) || null;
        }
        // Serviço da demanda: a área técnica (a mesma das abas e do menu) ou, fora delas, o serviço gravado
        function _pnServico(d) {
            const cat = getCategoriaCached(d);
            if (cat !== 'OUTROS') return { cat, nome: (_PN_CATS.find(c => c.cat === cat) || {}).nome || cat };
            return { cat, nome: _PN_SERVICOS[(d.contratada || '').trim().toUpperCase()] || 'Outros serviços' };
        }

        // Tudo que o Painel precisa saber de uma demanda, calculado uma vez por desenho.
        // h: horas úteis até a conclusão ou, nas abertas, até agora (null quando não dá para medir)
        function _pnMedir(d) {
            const aberta = d.status !== 'Concluído';
            const h = aberta ? idadeAberta(d) : tempoResolucao(d);
            const meta = metaSLA(d), fim = aberta ? null : _parseFim(d);
            return { d, aberta, h, meta, passou: h != null && h > meta, ini: _parseAbertura(d), fim, mes: (d.data || '').slice(0, 7), mesFim: fim ? _pnChaveMes(fim) : '' };
        }
        // Mesmas regras de computeDashboardSLA (e do PDF): SLA e tempo só das concluídas com horário medido
        function _pnResumir(medidas) {
            const tempos = [];
            let abertas = 0, passaram = 0, dentro = 0;
            medidas.forEach(m => {
                if (m.passou) passaram++;
                if (m.aberta) { abertas++; return; }
                if (m.h == null) return;
                tempos.push(m.h);
                if (!m.passou) dentro++;
            });
            tempos.sort((a, b) => a - b);
            const n = tempos.length, meio = n >> 1;
            return {
                total: medidas.length, abertas, passaram, medidas: n,
                sla: n ? Math.round(dentro * 100 / n) : null,
                media: n ? tempos.reduce((a, b) => a + b, 0) / n : null,
                mediana: n ? (n % 2 ? tempos[meio] : (tempos[meio - 1] + tempos[meio]) / 2) : null
            };
        }

        // ── Seletor de período: do mês atual até o primeiro mês com demanda ──
        function _pnPreencherMeses(lista) {
            const sel = document.getElementById('dash-filtro-mes');
            if (!sel) return '';
            const atual = _pnChaveMes(_pnHoje());
            let primeiro = atual;
            lista.forEach(d => { const k = (d.data || '').slice(0, 7); if (/^\d{4}-\d{2}$/.test(k) && k < primeiro) primeiro = k; });
            const opcoes = [];
            let [y, m] = atual.split('-').map(Number);
            for (let i = 0; i < 60; i++) {
                const k = y + '-' + String(m).padStart(2, '0');
                opcoes.push(k);
                if (k <= primeiro) break;
                m--; if (m === 0) { m = 12; y--; }
            }
            const assinatura = opcoes.join(',');
            if (sel.dataset.opcoes !== assinatura) {
                const anterior = sel.dataset.opcoes ? sel.value : null;
                sel.innerHTML = '<option value="">Todo o período</option>' + opcoes.map(k => `<option value="${k}">${_pnNomeMes(k)}</option>`).join('');
                sel.dataset.opcoes = assinatura;
                // Padrão: todo o período. Um mês só entra quando o usuário escolhe.
                const manter = sel.dataset.escolhido === '1' && anterior !== null && (anterior === '' || opcoes.includes(anterior));
                sel.value = manter ? anterior : '';
            }
            return sel.value;
        }

        // ════════════════════════════════════════════════════════════════
        // AGORA — cada demanda em aberto é um ponto. À esquerda da linha, quanto
        // do prazo já foi usado; à direita, há quantos dias úteis ele venceu
        // (escala de raiz quadrada: abre espaço para os atrasos recentes sem
        // perder de vista os mais antigos).
        // ════════════════════════════════════════════════════════════════
        const _PZ_MARCOS = [[5, '1 semana'], [22, '1 mês'], [65, '3 meses'], [130, '6 meses'], [260, '1 ano'], [520, '2 anos']];
        let _pzItens = [];          // demandas em aberto já posicionadas
        let _pzLargura = 0;         // largura do último desenho
        let _pzAbertura = false;    // a animação de abertura roda uma vez por acesso
        let _pzNaDica = null;       // demanda com a dica aberta

        // Quem vê uma área só compara por prioridade; quem vê várias, por serviço
        function _pzUmaArea() { const c = dashCategoriasPermitidas(); return !!c && c.length === 1; }
        function _pzPrioridade(d) { return d.prioridade ? 'Prioridade ' + d.prioridade.toLowerCase() : 'Sem prioridade'; }
        function _pzEstado(m) { return m.passou ? 'atrasada' : m.meta - (m.h || 0) <= 24 ? 'perto' : 'prazo'; }
        function _pzFrase(m) {
            if (!m.ini) return 'sem data de abertura';
            return m.passou ? 'atrasada há ' + _uteis(m.h - m.meta) : 'vence em ' + _uteis(m.meta - (m.h || 0));
        }

        function _pzResumo(abertas, medidas) {
            const el = document.getElementById('pz-resumo'); if (!el) return;
            const total = abertas.length;
            const n = { atrasada: 0, perto: 0, prazo: 0 }; abertas.forEach(m => { n[_pzEstado(m)]++; });
            const legenda = [
                ['atrasada', n.atrasada === 1 ? 'atrasada' : 'atrasadas'],
                ['perto', n.perto === 1 ? 'vence em até 1 dia útil' : 'vencem em até 1 dia útil'],
                ['prazo', 'no prazo']
            ].map(([k, nome]) => `<li><i class="pz-chave ${k}" aria-hidden="true"></i><b>${_pnNum(n[k])}</b><span>${nome}</span></li>`).join('');
            el.innerHTML = `
                <div class="pz-titulo">
                    <span class="pz-total">${_pnNum(total)}</span>
                    <div><h3>${total === 1 ? 'demanda em aberto' : 'demandas em aberto'}</h3><p>${_pzVariacao(medidas, total)}</p></div>
                </div>
                ${total ? `<ul class="pz-legenda conta">${legenda}</ul>` : '<p class="pz-tudo">Tudo concluído. As próximas demandas aparecem aqui assim que forem registradas.</p>'}`;
        }
        // Quantas estavam em aberto 30 dias atrás, para dizer se a fila cresceu ou diminuiu
        function _pzVariacao(medidas, total) {
            const t = new Date(_pnHoje().getTime() - 30 * 86400000);
            const antigas = medidas.filter(m => m.ini && m.ini <= t);
            if (!antigas.length) return '';
            const dif = total - antigas.filter(m => m.aberta || (m.fim && m.fim > t)).length;
            return dif === 0 ? 'mesmo número de 30 dias atrás' : `${_pnNum(Math.abs(dif))} a ${dif > 0 ? 'mais' : 'menos'} que há 30 dias`;
        }

        // Distribui os pontos de cada serviço em linhas, sem um cobrir o outro
        function _pzArrumar(faixas, r, x) {
            const passo = r * 2 + 3;
            faixas.forEach(f => {
                f.itens.forEach(i => { i.x = x(i, r); });
                f.itens.sort((a, b) => a.x - b.x || a.d.id - b.d.id);
                const ultimo = [];
                f.itens.forEach(i => {
                    let k = ultimo.findIndex(u => i.x - u >= passo);
                    if (k < 0) k = ultimo.length;
                    ultimo[k] = i.x; i.linha = k;
                });
                f.linhas = ultimo.length;
                // linha 0 no meio, 1 acima, 2 abaixo, 3 acima...
                const ajuste = f.linhas % 2 ? 0 : passo / 2;
                f.itens.forEach(i => { i.dy = (i.linha % 2 ? -(i.linha + 1) / 2 : i.linha / 2) * passo + ajuste; });
            });
            return passo;
        }

        function _pzGrafico(abertas) {
            const el = document.getElementById('pz-grafico'); if (!el) return;
            _pzItens = abertas.map(m => Object.assign({ estado: _pzEstado(m), serv: _pnServico(m.d), atraso: m.passou ? (m.h - m.meta) / 24 : 0 }, m));
            _pzDesenhar();
        }
        function _pzDesenhar() {
            const el = document.getElementById('pz-grafico'); if (!el) return;
            const L = Math.floor(el.clientWidth);
            if (!_pzItens.length || !L) { el.innerHTML = ''; _pzLargura = 0; return; }
            const foco = el.contains(document.activeElement) ? document.activeElement.dataset.id : null;
            _pzLargura = L; _pzNaDica = null;
            const estreito = L < 560;

            const umaArea = _pzUmaArea(), grupos = {};
            _pzItens.forEach(i => {
                i.faixa = umaArea ? _pzPrioridade(i.d) : i.serv.nome;
                const f = grupos[i.faixa] = grupos[i.faixa] || { nome: i.faixa, peso: umaArea ? _PESO_PRIORIDADE[i.d.prioridade] ?? 3 : 0, itens: [], atrasadas: 0 };
                f.itens.push(i); if (i.passou) f.atrasadas++;
            });
            const faixas = Object.values(grupos).sort((a, b) => a.peso - b.peso || b.atrasadas - a.atrasadas || b.itens.length - a.itens.length || a.nome.localeCompare(b.nome));

            const x0 = estreito ? 0 : 172, x1 = L - 2;
            const xP = Math.round(x0 + (x1 - x0) * 0.29) + 0.5;
            const maxDias = Math.max(8, ..._pzItens.map(i => i.atraso)) * 1.04;
            const xDias = (dias, r) => { const a = xP + r + 5; return a + (x1 - r - a) * Math.sqrt(Math.min(1, dias / maxDias)); };
            const xItem = (i, r) => i.passou ? xDias(i.atraso, r) : x0 + r + (xP - r - 5 - x0 - r) * Math.max(0, Math.min(1, (i.h || 0) / i.meta));

            // Muitas demandas em aberto: os pontos encolhem para o quadro não crescer sem fim. Poucas: eles crescem
            const TOPO = 24, BASE = 28, LIMITE = Math.max(estreito ? 460 : 400, faixas.length * 50 + 130);
            let r, passo, alturas;
            for (r of [!estreito && _pzItens.length <= 12 ? 9 : 7, 6, 5, 4, 3]) {
                passo = _pzArrumar(faixas, r, xItem);
                alturas = faixas.map(f => estreito ? 24 + f.linhas * passo + 10 : Math.max(50, f.linhas * passo + 16));
                if (alturas.reduce((a, b) => a + b, 0) <= LIMITE) break;
            }
            // Com a lista ao lado, as faixas se abrem para o gráfico acompanhar a altura dela
            const folga = window.innerWidth > 1180 ? (Math.min(300, 60 + 48 * _pzItens.length) - alturas.reduce((a, b) => a + b, 0)) / faixas.length : 0;
            if (folga > 0) alturas = alturas.map(a => a + folga);
            const corpo = alturas.reduce((a, b) => a + b, 0), H = TOPO + corpo + BASE;

            // Marcos de atraso que cabem sem encostar um no outro
            let ultimoX = xP;
            const marcos = _PZ_MARCOS.filter(([dias]) => {
                if (dias > maxDias) return false;
                const x = xDias(dias, r); if (x - ultimoX < 52 || x > x1 - 22) return false;
                ultimoX = x; return true;
            }).map(([dias, nome]) => { const x = Math.round(xDias(dias, r)) + 0.5; return `<line class="pz-marco" x1="${x}" x2="${x}" y1="${TOPO}" y2="${TOPO + corpo}"/><text class="pz-eixo" x="${x}" y="${H - 8}" text-anchor="middle">${nome}</text>`; }).join('');

            let y = TOPO, pior = null;
            _pzItens.forEach(i => { if (i.passou && (!pior || i.atraso > pior.atraso)) pior = i; });
            const linhas = faixas.map((f, n) => {
                const alt = alturas[n], cy = y + (estreito ? 24 + (alt - 24) / 2 : alt / 2);
                f.itens.forEach(i => { i.y = cy + i.dy; });
                const resumo = f.atrasadas ? `${_pnNum(f.atrasadas)} de ${_pnNum(f.itens.length)} ${f.atrasadas === 1 && f.itens.length === 1 ? 'atrasada' : 'atrasadas'}` : `${_pnNum(f.itens.length)} no prazo`;
                const rotulo = estreito
                    ? `<rect class="pz-tarja" x="-1" y="${y}" width="${L + 2}" height="24"/><text class="pz-serv" x="0" y="${y + 17}">${esc(f.nome)}</text><text class="pz-serv-sub" x="${x1}" y="${y + 17}" text-anchor="end">${resumo}</text>`
                    : `<text class="pz-serv" x="0" y="${cy - 3}">${esc(f.nome)}</text><text class="pz-serv-sub" x="0" y="${cy + 14}">${resumo}</text>`;
                const sep = n ? `<line class="pz-sep" x1="0" x2="${x1}" y1="${Math.round(y) + 0.5}" y2="${Math.round(y) + 0.5}"/>` : '';
                y += alt;
                return sep + rotulo;
            }).join('');

            const pontos = _pzItens.slice().sort((a, b) => a.y - b.y || a.x - b.x).map(i => {
                const nome = `${i.d.titulo || 'Sem descrição'}, ${i.serv.nome}, ${_pzFrase(i)}. Abrir a demanda.`;
                return `<g class="pz-m ${i.estado}" data-id="${Number(i.d.id)}" transform="translate(${i.x.toFixed(1)} ${i.y.toFixed(1)})" role="button" tabindex="-1" aria-label="${esc(nome)}"><circle class="pz-foco" r="${r + 4}"/><g class="pz-anda"><circle class="pz-ponto" r="${i.estado === 'perto' ? r - 1 : r}"/></g></g>`;
            }).join('');

            // O maior atraso leva o número escrito junto, onde couber sem encostar em outro ponto
            let extremo = '';
            if (pior && pior.atraso >= 1) {
                const txt = _uteis(pior.atraso * 24), larg = txt.length * 6.7;
                const cobre = (xa, xb, ya, yb) => _pzItens.some(i => i !== pior && i.x + r > xa && i.x - r < xb && i.y + r > ya && i.y - r < yb);
                const xFim = Math.min(x1, pior.x + larg / 2), yTopo = pior.y - r - 5;
                if (!estreito && !cobre(xFim - larg, xFim, yTopo - 11, yTopo + 3)) extremo = `<text class="pz-extremo" x="${xFim.toFixed(1)}" y="${yTopo.toFixed(1)}" text-anchor="end">${txt}</text>`;
                else if (pior.x - larg - r - 7 > xP && !cobre(pior.x - larg - r - 7, pior.x - r, pior.y - 8, pior.y + 8)) extremo = `<text class="pz-extremo" x="${(pior.x - r - 7).toFixed(1)}" y="${(pior.y + 4).toFixed(1)}" text-anchor="end">${txt}</text>`;
            }
            const halos = _pzItens.filter(i => i.passou).map(i => `<circle cx="${i.x.toFixed(1)}" cy="${i.y.toFixed(1)}" r="${r + 6}"/>`).join('');

            el.innerHTML = `
                <svg class="pz-svg" viewBox="0 0 ${L} ${H}" role="group" aria-label="Demandas em aberto por ${umaArea ? 'prioridade' : 'serviço'} e tempo de atraso. Use as setas para andar entre elas e Enter para abrir.">
                    <defs>
                        <linearGradient id="pz-calor"><stop class="pz-c1" offset="0"/><stop class="pz-c2" offset="0.3"/><stop class="pz-c3" offset="1"/></linearGradient>
                        <linearGradient id="pz-pontas" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.16" stop-color="#fff"/><stop offset="0.84" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
                        <mask id="pz-fumaca"><rect x="${xP}" y="0" width="${(x1 - xP) * 0.4}" height="${TOPO + corpo + 6}" fill="url(#pz-pontas)"/></mask>
                    </defs>
                    <rect x="${xP}" y="0" width="${(x1 - xP) * 0.4}" height="${TOPO + corpo + 6}" fill="url(#pz-calor)" mask="url(#pz-fumaca)"/>
                    ${marcos}
                    <text class="pz-eixo" x="${xP - 10}" y="13" text-anchor="end">No prazo</text><text class="pz-eixo" x="${xP + 10}" y="13">Atrasadas há</text>
                    <line class="pz-linha" x1="${xP}" x2="${xP}" y1="0" y2="${TOPO + corpo + 6}"/><text class="pz-eixo forte" x="${xP}" y="${H - 8}" text-anchor="middle">Prazo</text>
                    ${linhas}<g class="pz-halos" aria-hidden="true">${halos}</g>${extremo}${pontos}
                </svg>`;
            const primeira = (foco && el.querySelector(`.pz-m[data-id="${foco}"]`)) || el.querySelector('.pz-m');
            if (primeira) { primeira.setAttribute('tabindex', '0'); if (foco) primeira.focus(); }
            _pzCaber();
            _pzAbrir(el, x0 + r, xP, r);
        }

        // Abertura: os pontos saem da data de abertura, andam até onde estão hoje e acendem ao cruzar o prazo
        function _pzAbrir(el, inicio, xP, r) {
            if (_pzAbertura || !_dadosCarregados) return;
            _pzAbertura = true;
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate) return;
            const cor = getComputedStyle(el), neutro = cor.getPropertyValue('--pz-neutro').trim(), quente = cor.getPropertyValue('--pz-brasa').trim();
            const maior = Math.max(1, ..._pzItens.map(i => i.x - inicio));
            _pzItens.forEach(i => {
                const g = el.querySelector(`.pz-m[data-id="${Number(i.d.id)}"]`), dist = i.x - inicio;
                if (!g || dist <= 0) return;
                const tempo = { duration: 700 + 1100 * (dist / maior), delay: 420, easing: 'cubic-bezier(.22,.7,.2,1)', fill: 'backwards' };
                g.querySelector('.pz-anda').animate([{ transform: `translateX(${-dist}px)` }, { transform: 'none' }], tempo);
                if (!i.passou) return;
                const c = Math.min(0.97, (xP - inicio + r) / dist);
                g.querySelector('.pz-ponto').animate([{ fill: neutro, offset: 0 }, { fill: neutro, offset: c * 0.96 }, { fill: quente, offset: Math.min(0.99, c + 0.02) }, { fill: getComputedStyle(g.querySelector('.pz-ponto')).fill, offset: 1 }], tempo);
            });
            el.querySelectorAll('.pz-extremo, .pz-halos').forEach(e => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 1900, fill: 'backwards' }));
        }

        // ── Dica (pontos e meses): texto sempre por textContent, posição presa ao quadro ──
        function _pzDica(el, linhas, x, y, folga) {
            let dica = el.querySelector('.pz-dica');
            if (!dica) { dica = document.createElement('div'); dica.className = 'pz-dica'; el.appendChild(dica); }
            dica.textContent = ''; dica.classList.remove('fixa');
            linhas.forEach(([classe, texto]) => { if (!texto) return; const e = document.createElement('span'); e.className = classe; e.textContent = texto; dica.appendChild(e); });
            dica.hidden = false;
            const larg = dica.offsetWidth, alt = dica.offsetHeight;
            dica.style.left = Math.max(0, Math.min(el.clientWidth - larg, x - larg / 2)) + 'px';
            // Acima do alvo; se não couber na tela, abaixo
            const cabe = el.getBoundingClientRect().top + y - folga - alt > 8;
            dica.style.top = (cabe ? y - folga - alt : y + folga) + 'px';
            return dica;
        }
        function _pzEsconderDica() {
            _pzNaDica = null;
            document.querySelectorAll('#pz-quadro .pz-dica').forEach(d => { d.hidden = true; });
            document.querySelectorAll('#pz-quadro .vista').forEach(e => e.classList.remove('vista'));
        }
        function _pzMostrarDica(id, fixa) {
            if (id != null && id == _pzNaDica && !fixa) return;
            _pzEsconderDica();
            const el = document.getElementById('pz-grafico'), i = _pzItens.find(x => x.d.id == id); if (!el || !i) return;
            _pzNaDica = i.d.id;
            document.querySelectorAll(`#pz-quadro [data-id="${i.d.id}"]`).forEach(e => e.classList.add('vista'));
            const escala = el.clientWidth / _pzLargura;
            const dica = _pzDica(el, [
                ['pz-dica-tit', i.d.titulo || 'Sem descrição'],
                ['pz-dica-prazo ' + i.estado, _pzFrase(i).replace(/^./, c => c.toUpperCase())],
                ['', [i.serv.nome, i.d.setor].filter(Boolean).join(', ')],
                ['', [i.d.data ? 'Aberta em ' + _diaCurto(i.d.data) : '', _pzPrioridade(i.d).toLowerCase(), (i.d.status || 'Pendente').toLowerCase()].filter(Boolean).join(', ')]
            ], i.x * escala, i.y * escala, 15);
            if (!fixa) return;
            const b = document.createElement('button'); b.type = 'button'; b.className = 'pz-dica-abrir'; b.textContent = 'Abrir ficha';
            b.onclick = () => painelAbrirDemanda(i.d.id);
            const antes = dica.offsetHeight; dica.appendChild(b); dica.classList.add('fixa');
            if (parseFloat(dica.style.top) < i.y * escala) dica.style.top = parseFloat(dica.style.top) - (dica.offsetHeight - antes) + 'px';
        }
        // Ponto mais perto do cursor ou do dedo: a área de toque é maior que o desenho
        function _pzPerto(e, alcance) {
            const svg = document.querySelector('#pz-grafico .pz-svg'); if (!svg) return null;
            const q = svg.getBoundingClientRect(), k = _pzLargura / q.width;
            const px = (e.clientX - q.left) * k, py = (e.clientY - q.top) * k;
            let melhor = null, dist = alcance;
            _pzItens.forEach(i => { const d = Math.hypot(i.x - px, i.y - py); if (d < dist) { dist = d; melhor = i; } });
            return melhor;
        }

        function _pzFila(abertas) {
            const el = document.getElementById('pz-fila'); if (!el) return;
            const atrasadas = abertas.filter(m => m.passou).length;
            // Mesma ordem da lista de demandas: prioridade e, dentro dela, o maior atraso
            const primeiras = abertas.slice().sort((a, b) => ((_PESO_PRIORIDADE[a.d.prioridade] ?? 3) - (_PESO_PRIORIDADE[b.d.prioridade] ?? 3)) || ((b.h || 0) - b.meta) - ((a.h || 0) - a.meta)).slice(0, 8);
            const alguma = primeiras.some(m => m.passou), todas = primeiras.every(m => m.passou);
            const itens = primeiras.map(m => {
                const [n, ...un] = m.h == null ? ['—', 'sem data'] : _uteis(Math.abs(m.h - m.meta)).split(' ');
                const local = [_pzPrioridade(m.d), m.d.setor].filter(Boolean).join(', ');
                return `<button type="button" class="pz-item" data-id="${Number(m.d.id)}" onclick="painelAbrirDemanda(${Number(m.d.id)})">
                    <span class="pz-item-n ${m.passou ? 'atrasada' : ''}"><b>${n}</b><small>${un.join(' ').replace(/ út(il|eis)$/, '')}</small></span>
                    <span class="pz-item-txt"><b>${esc(m.d.titulo || 'Sem descrição')}</b><small>${alguma && !m.passou ? 'Ainda no prazo. ' : ''}${esc(local)}</small></span>
                </button>`;
            }).join('');
            // O número só entra no link quando a lista consegue mostrar a mesma conta
            const cats = dashCategoriasPermitidas(), mesmaConta = cats === null || (cats.length === 1 && !_valor('dash-filtro-unidade'));
            const ver = !mesmaConta ? (atrasadas ? ['atrasadas', 'Ver atrasadas'] : ['abertas', 'Ver em aberto'])
                : atrasadas ? ['atrasadas', atrasadas === 1 ? 'Ver a atrasada' : `Ver as ${_pnNum(atrasadas)} atrasadas`]
                : ['abertas', abertas.length === 1 ? 'Ver na lista' : `Ver as ${_pnNum(abertas.length)} em aberto`];
            const ordem = todas ? 'Por prioridade e dias úteis de atraso' : alguma ? 'Por prioridade. Em laranja, o tempo de atraso' : 'Por prioridade e tempo que falta para vencer';
            el.hidden = !abertas.length;
            el.innerHTML = `
                <div class="pn-topo"><h3 class="pn-titulo">Resolver primeiro</h3>${_pnPrimeiraAbaDemandas() ? `<button type="button" class="pn-link" onclick="painelVerLista('${ver[0]}')">${ver[1]}</button>` : ''}</div>
                <p class="pn-desc">${ordem}</p>
                <div class="pz-itens">${itens}</div>`;
            _pzCaber();
        }
        // Cinco na lista; em tela larga, até oito, enquanto couber na altura do gráfico ao lado
        function _pzCaber() {
            const fila = document.getElementById('pz-fila'), g = document.getElementById('pz-grafico'), itens = [...fila.querySelectorAll('.pz-item')];
            itens.forEach((b, i) => { b.hidden = i >= 5; });
            if (fila.offsetTop > g.offsetTop) return;   // tela estreita: a lista fica embaixo do gráfico
            const limite = g.getBoundingClientRect().bottom;
            for (const b of itens.slice(5)) { b.hidden = false; if (b.getBoundingClientRect().bottom > limite) { b.hidden = true; break; } }
        }

        // ════════════════════════════════════════════════════════════════
        // DESEMPENHO — números do período escolhido, mês a mês e por serviço
        // ════════════════════════════════════════════════════════════════
        function _pzNumeros(medidas, mes) {
            const el = document.getElementById('pz-numeros'); if (!el) return;
            const hoje = _pnHoje(), atual = _pnChaveMes(hoje);
            const r = _pnResumir(mes ? medidas.filter(m => m.mes === mes) : medidas);
            const concluidas = mes ? medidas.filter(m => m.mesFim === mes).length : r.total - r.abertas;
            const antes = mes ? _pnMesAnterior(mes) : '', nomeAntes = antes ? _pnNomeMes(antes, false).toLowerCase() : '';
            const doAnterior = antes ? medidas.filter(m => m.mes === antes) : [];
            let entraramSub = '', concluidasSub, slaSub = r.medidas ? `medido em ${_pnNum(r.medidas)} ${r.medidas === 1 ? 'concluída' : 'concluídas'}` : 'nenhuma concluída para medir';
            if (!mes) {
                const primeiro = medidas.reduce((a, m) => /^\d{4}-\d{2}$/.test(m.mes) && (!a || m.mes < a) ? m.mes : a, '');
                entraramSub = primeiro ? 'desde ' + _pnNomeMes(primeiro).toLowerCase() : '';
                concluidasSub = r.abertas ? `${_pnNum(r.abertas)} ainda em aberto` : 'nenhuma em aberto';
            } else {
                if (doAnterior.length) {
                    // Mês em andamento: compara com o mesmo pedaço do mês anterior
                    const dia = String(hoje.getDate()).padStart(2, '0');
                    entraramSub = mes === atual ? `${_pnNum(doAnterior.filter(m => m.d.data.slice(8, 10) <= dia).length)} em ${nomeAntes}, até o dia ${hoje.getDate()}` : `${_pnNum(doAnterior.length)} em ${nomeAntes}`;
                    const s = _pnResumir(doAnterior).sla;
                    if (s != null && r.medidas) slaSub += `; ${nomeAntes} teve ${s}%`;
                }
                const dif = concluidas - r.total;
                concluidasSub = dif === 0 ? 'o mesmo que entrou' : `${_pnNum(Math.abs(dif))} a ${dif > 0 ? 'mais' : 'menos'} do que entraram`;
            }
            const [tm, tmU] = _pnDuracao(r.media), [md, mdU] = _pnDuracao(r.mediana);
            const cel = (rot, val, un, sub) => `<div><span class="pz-n-rot">${rot}</span><span class="pz-n-val">${val}${un ? `<small>${un}</small>` : ''}</span><span class="pz-n-sub">${sub}</span></div>`;
            el.innerHTML = cel('Entraram', _pnNum(r.total), '', entraramSub)
                + cel('Concluídas', _pnNum(concluidas), '', concluidasSub)
                + cel('SLA cumprido', r.sla == null ? '—' : r.sla + '%', '', slaSub)
                + cel('Tempo médio', tm, tmU, r.medidas ? `metade sai em até ${md} ${mdU}` : 'da abertura à conclusão');
        }

        let _pzDadosMeses = [];
        function _pzMeses(medidas, mes) {
            const el = document.getElementById('pz-meses'); if (!el) return;
            const hoje = _pnHoje(), atual = _pnChaveMes(hoje);
            const porMes = {}; medidas.forEach(m => { (porMes[m.mes] = porMes[m.mes] || []).push(m); });
            // Últimos 12 meses, sem os que vêm antes do primeiro registro
            let meses = []; for (let i = 11; i >= 0; i--) meses.push(_pnChaveMes(new Date(hoje.getFullYear(), hoje.getMonth() - i, 1)));
            const ini = meses.findIndex(k => porMes[k]); meses = ini < 0 ? [] : meses.slice(ini);
            if (!meses.length) { el.innerHTML = ''; return; }
            const dados = _pzDadosMeses = meses.map(k => Object.assign({ k }, _pnResumir(porMes[k] || [])));
            const max = Math.max(1, ...dados.map(x => x.total));
            const colunas = dados.map(x => {
                const curto = _PN_MESES[parseInt(x.k.slice(5), 10) - 1].slice(0, 3);
                const desc = `${_pnNomeMes(x.k)}: ${_pnNum(x.total)} ${x.total === 1 ? 'entrou' : 'entraram'}, ${_pnNum(x.passaram)} ${x.passaram === 1 ? 'passou' : 'passaram'} do prazo${x.sla == null ? '' : `, SLA cumprido de ${x.sla}%`}`;
                return `<button type="button" class="pz-mes${x.k === mes ? ' escolhido' : ''}" data-mes="${x.k}" aria-pressed="${x.k === mes}" aria-label="${desc}">
                    <span class="pz-mes-area"><span class="pz-mes-n">${_pnNum(x.total)}</span><span class="pz-mes-col" style="--p:${(x.total / max).toFixed(4)}">${x.passaram ? `<i style="height:${(x.passaram * 100 / x.total).toFixed(2)}%"></i>` : ''}</span></span>
                    <span class="pz-mes-rot">${curto}</span><span class="pz-mes-sla">${x.sla == null ? '—' : x.sla + '<i>%</i>'}</span>
                </button>`;
            }).join('');
            el.innerHTML = `
                <div class="pz-sub-topo"><h4>Entradas por mês</h4><ul class="pz-legenda"><li><i class="pz-chave barra" aria-hidden="true"></i>no prazo</li><li><i class="pz-chave barra atrasada" aria-hidden="true"></i>passaram do prazo</li></ul></div>
                <div class="pz-meses${mes && meses.includes(mes) ? ' tem-escolha' : ''}" style="--n:${meses.length}">${colunas}</div>
                <p class="pn-nota">Embaixo de cada mês, o percentual de SLA cumprido das demandas abertas nele. ${_pnNomeMes(atual, false)} conta até o dia ${hoje.getDate()}.</p>`;
        }

        function _pzServicos(medidas, mes) {
            const el = document.getElementById('pz-servicos'); if (!el) return;
            const umaArea = _pzUmaArea(), grupos = {};
            medidas.forEach(m => {
                if (mes && m.mes !== mes) return;
                const nome = umaArea ? m.d.prioridade || 'Sem prioridade' : _PN_SERVICOS[(m.d.contratada || '').trim().toUpperCase()] || 'Outros';
                (grupos[nome] = grupos[nome] || []).push(m);
            });
            // Oito nomes no máximo: os menores entram em Outros
            Object.keys(grupos).filter(n => n !== 'Outros').sort((a, b) => grupos[b].length - grupos[a].length).slice(8).forEach(n => {
                grupos.Outros = (grupos.Outros || []).concat(grupos[n]); delete grupos[n];
            });
            const linhas = Object.entries(grupos).map(([nome, l]) => Object.assign({ nome }, _pnResumir(l)))
                .sort((a, b) => umaArea ? (_PESO_PRIORIDADE[a.nome] ?? 3) - (_PESO_PRIORIDADE[b.nome] ?? 3) : (a.nome === 'Outros') - (b.nome === 'Outros') || b.total - a.total);
            // Com uma linha só, a tabela repetiria os números de cima
            el.hidden = linhas.length < 2;
            el.innerHTML = linhas.length < 2 ? '' : `
                <div class="pz-sub-topo"><h4>${umaArea ? 'Por prioridade' : 'Por serviço'}</h4></div>
                <table class="pz-tab"><thead><tr><th scope="col">${umaArea ? 'Prioridade' : 'Serviço'}</th><th scope="col" class="pz-so-largo">Entraram</th><th scope="col">Tempo médio</th><td class="pz-tab-barra"></td><th scope="col">SLA</th></tr></thead>
                <tbody>${linhas.map(x => `<tr><th scope="row">${esc(x.nome)}</th><td class="pz-so-largo">${_pnNum(x.total)}</td><td>${formatarDuracao(x.media)}</td>
                    <td class="pz-tab-barra">${x.sla == null ? '' : `<span aria-hidden="true">${x.sla ? `<i style="width:${x.sla}%"></i>` : ''}${x.sla < 100 ? `<i class="fora" style="width:${100 - x.sla}%"></i>` : ''}</span>`}</td><td class="pz-tab-sla">${x.sla == null ? '—' : x.sla + '%'}</td></tr>`).join('')}</tbody></table>`;
        }

        // Contadores de demandas em aberto no menu lateral
        window._atualizarContadoresMenu = function() {
            if (typeof demandas === 'undefined' || !currentUserData) return;
            const abertas = demandas.filter(d => d.status !== 'Concluído');
            const porCat = {}; abertas.forEach(d => { const c = getCategoriaCached(d); porCat[c] = (porCat[c] || 0) + 1; });
            const pinta = (aba, n) => {
                const btn = document.getElementById('tab-' + aba); if (!btn) return;
                let b = btn.querySelector('.tab-contador');
                if (!n) { if (b) b.remove(); return; }
                if (!b) { b = document.createElement('span'); b.className = 'tab-contador'; btn.appendChild(b); }
                b.textContent = n > 999 ? '999+' : n;
                b.setAttribute('aria-label', n + ' em aberto');
            };
            pinta('demandas', abertas.length);
            pinta('predial', porCat.PREDIAL || 0);
            pinta('ar', porCat.AR || 0);
            pinta('limpeza', porCat.LIMPEZA || 0);
        };

        async function renderizarDashboard() {
            atualizarTodosKPIs();
            const quadro = document.getElementById('pz-quadro'); if (!quadro) return;
            aplicarEscopoDashboardUI();
            const uniSel = (document.getElementById('dash-filtro-unidade') || {}).value || '';
            const lista = (demandasEscopoDash() || []).filter(d => !uniSel || unidadeDe(d) === uniSel);
            const mes = _pnPreencherMeses(lista);
            const btnNova = document.getElementById('pn-btn-nova');
            if (btnNova) btnNova.style.display = _pnAbaNovaDemanda() ? '' : 'none';
            const sub = document.getElementById('pn-subtitulo');
            if (sub) {
                const cats = dashCategoriasPermitidas();
                sub.textContent = cats === null ? (uniSel ? 'Unidade ' + uniSel : 'Sede e demais unidades')
                    : 'Somente ' + (cats.length ? cats.map(c => (_PN_CATS.find(x => x.cat === c) || {}).nome).join(', ').toLowerCase() : 'as áreas liberadas para você') + (uniSel ? `, unidade ${uniSel}` : '');
            }
            // Sem dados na mão o Painel diz isso, em vez de mostrar "0 em aberto" como se fosse verdade
            const aviso = document.getElementById('pz-aviso'), temDados = _dadosCarregados && lista.length > 0;
            aviso.hidden = temDados;
            aviso.textContent = temDados ? '' : !_dadosCarregados ? 'Carregando as demandas...'
                : uniSel ? `Nenhuma demanda registrada na unidade ${uniSel}.`
                : dashCategoriasPermitidas() !== null ? 'Nenhuma demanda nas áreas liberadas para você.'
                : 'Nenhuma demanda para mostrar. Se você esperava ver dados aqui, atualize a página.';
            document.getElementById('pz-agora').hidden = document.getElementById('pz-periodo').hidden = !temDados;
            if (!temDados) return;
            const medidas = lista.map(_pnMedir), abertas = medidas.filter(m => m.aberta);
            _pzResumo(abertas, medidas);
            _pzGrafico(abertas);
            _pzFila(abertas);
            _pzNumeros(medidas, mes);
            _pzMeses(medidas, mes);
            _pzServicos(medidas, mes);
            // Só no papel, onde os filtros não aparecem
            document.getElementById('pz-periodo-papel').textContent = mes ? _pnNomeMes(mes) : 'Todo o período';
            document.getElementById('pz-papel-data').textContent = 'Situação em ' + new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
            // O PDF sai com o mesmo período escolhido aqui
            const pdfMes = document.getElementById('pn-pdf-mes');
            if (pdfMes) { pdfMes.hidden = !mes; pdfMes.textContent = mes ? 'de ' + _pnNomeMes(mes, false).toLowerCase() : ''; }
        }

        // ── Ações do Painel ──
        window.painelNovaDemanda = function() {
            const aba = _pnAbaNovaDemanda(); if (!aba) return;
            switchTab(aba);
            setTimeout(() => novoRegistro(aba), 0);
        };
        // Abre a lista na visão pedida, sem filtros esquecidos e na unidade escolhida aqui: a conta de lá bate com a daqui
        window.painelVerLista = function(visao) {
            const aba = _pnPrimeiraAbaDemandas(); if (!aba) return;
            const sufixo = aba === 'demandas' ? 'demanda' : aba, unidade = _valor('dash-filtro-unidade');
            ['texto', 'busca', 'servico', 'prioridade', 'origem', 'unidade', 'status', 'mes', 'dia'].forEach(k => {
                const el = document.getElementById(`filtro-${k}-${sufixo}`);
                if (el) el.value = k === 'unidade' ? unidade : '';
            });
            _estadoLista(aba).visao = visao;
            switchTab(aba);
        };
        window.painelAbrirDemanda = function(id) {
            const d = demandas.find(x => x.id == id); if (!d) return;
            const aba = _pnAbaDe(d); if (!aba) return;
            if (window.matchMedia('(max-width: 900px)').matches && window.abrirDetalheDemanda) { abrirDetalheDemanda(d.id, aba === 'demandas' ? undefined : aba); return; }
            switchTab(aba);
            editarDemanda(d.id, aba === 'demandas' ? undefined : aba);
        };

        // ── Interação do quadro: ligada uma vez, o miolo é que se redesenha ──
        (function () {
            const g = document.getElementById('pz-grafico'); if (!g) return;
            let toque = false;
            g.addEventListener('pointerdown', (e) => { toque = e.pointerType === 'touch'; });
            g.addEventListener('pointermove', (e) => {
                if (e.pointerType === 'touch') return;
                const i = _pzPerto(e, 16);
                g.classList.toggle('mira', !!i);
                _pzMostrarDica(i ? i.d.id : null);
            });
            g.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') { g.classList.remove('mira'); _pzEsconderDica(); } });
            g.addEventListener('click', (e) => {
                if (e.target.closest('.pz-dica')) return;
                const i = _pzPerto(e, toque ? 30 : 16);
                // No toque, primeiro mostra qual é: os pontos são pequenos para acertar de primeira
                if (toque) _pzMostrarDica(i ? i.d.id : null, true);
                else if (i) painelAbrirDemanda(i.d.id);
            });
            g.addEventListener('focusin', (e) => { const m = e.target.closest('.pz-m'); if (m && !toque) _pzMostrarDica(m.dataset.id); });
            g.addEventListener('focusout', (e) => { if (!toque && !g.contains(e.relatedTarget)) _pzEsconderDica(); });
            // Setas: esquerda e direita dentro da faixa, cima e baixo entre as faixas
            g.addEventListener('keydown', (e) => {
                const m = e.target.closest('.pz-m'); if (!m) return;
                const atual = _pzItens.find(i => i.d.id == m.dataset.id); if (!atual) return;
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); painelAbrirDemanda(atual.d.id); return; }
                if (e.key === 'Escape') { _pzEsconderDica(); return; }
                const mesma = _pzItens.filter(i => i.faixa === atual.faixa).sort((a, b) => a.x - b.x || a.y - b.y);
                let alvo = null;
                if (e.key === 'ArrowRight') alvo = mesma[mesma.indexOf(atual) + 1];
                else if (e.key === 'ArrowLeft') alvo = mesma[mesma.indexOf(atual) - 1];
                else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    const lado = e.key === 'ArrowDown' ? 1 : -1;
                    const outras = _pzItens.filter(i => i.faixa !== atual.faixa && (i.y - atual.y) * lado > 0);
                    const perto = Math.min(...outras.map(i => Math.abs(i.y - atual.y)));
                    const faixa = (outras.find(i => Math.abs(i.y - atual.y) === perto) || {}).faixa;
                    alvo = outras.filter(i => i.faixa === faixa).sort((a, b) => Math.abs(a.x - atual.x) - Math.abs(b.x - atual.x))[0];
                } else return;
                e.preventDefault();
                if (!alvo) return;
                m.setAttribute('tabindex', '-1');
                const novo = g.querySelector(`.pz-m[data-id="${alvo.d.id}"]`);
                novo.setAttribute('tabindex', '0'); novo.focus();
            });
            document.addEventListener('pointerdown', (e) => { if (!g.contains(e.target)) _pzEsconderDica(); });

            // A linha da lista e o ponto do gráfico se acendem juntos
            const fila = document.getElementById('pz-fila');
            const marcar = (e) => {
                const b = e.target.closest('.pz-item'); _pzEsconderDica();
                if (b) document.querySelectorAll(`#pz-quadro [data-id="${b.dataset.id}"]`).forEach(m => m.classList.add('vista'));
            };
            fila.addEventListener('pointerover', marcar); fila.addEventListener('focusin', marcar);
            fila.addEventListener('pointerleave', _pzEsconderDica); fila.addEventListener('focusout', _pzEsconderDica);

            // Clicar num mês escolhe o período; clicar de novo volta para todo o período
            const meses = document.getElementById('pz-meses');
            meses.addEventListener('click', (e) => {
                const b = e.target.closest('.pz-mes'), sel = document.getElementById('dash-filtro-mes'); if (!b || !sel) return;
                const mes = b.dataset.mes;
                sel.value = sel.value === mes ? '' : mes; sel.dataset.escolhido = '1';
                renderizarDashboard();
                document.querySelector(`.pz-mes[data-mes="${mes}"]`)?.focus();
                _pzEsconderDica();
            });

            const dicaMes = (e) => {
                const b = e.target.closest('.pz-mes'); _pzEsconderDica();
                const x = b && _pzDadosMeses.find(m => m.k === b.dataset.mes);
                // O mês escolhido já está nos números de cima, e a dica os cobriria
                if (!x || e.pointerType === 'touch' || b.classList.contains('escolhido')) return;
                const [t, u] = _pnDuracao(x.media), q = b.getBoundingClientRect(), p = meses.getBoundingClientRect(), n = b.querySelector('.pz-mes-n').getBoundingClientRect();
                _pzDica(meses, [['pz-dica-tit', _pnNomeMes(x.k)],
                    ['', `${_pnNum(x.total)} ${x.total === 1 ? 'entrou' : 'entraram'}${x.abertas ? `, ${_pnNum(x.abertas)} ainda em aberto` : ''}`],
                    [x.passaram ? 'pz-dica-prazo atrasada' : '', x.passaram ? `${_pnNum(x.passaram)} ${x.passaram === 1 ? 'passou' : 'passaram'} do prazo` : 'Nenhuma passou do prazo'],
                    ['', x.sla == null ? '' : `SLA cumprido em ${x.sla}% das concluídas`], ['', x.media == null ? '' : `Tempo médio de ${t} ${u}`]], q.left - p.left + q.width / 2, n.top - p.top, 8);
            };
            meses.addEventListener('pointerover', dicaMes); meses.addEventListener('focusin', dicaMes);
            meses.addEventListener('pointerleave', _pzEsconderDica); meses.addEventListener('focusout', _pzEsconderDica);

            // "Atrasada" depende do relógio: com o Painel à vista, refaz as contas a cada 5 minutos e ao voltar
            // para a janela, sem atrapalhar quem está lendo uma dica ou navegando pelo teclado
            let refeito = Date.now();
            const refazer = () => {
                if (document.hidden || !_dadosCarregados || Date.now() - refeito < 290000) return;
                if (!document.getElementById('dashboard').classList.contains('active')) return;
                if (document.querySelector('#pz-quadro .pz-dica:not([hidden]), #pz-quadro :focus-visible')) return;
                refeito = Date.now(); renderizarDashboard();
            };
            setInterval(refazer, 300000);
            document.addEventListener('visibilitychange', refazer);

            // Largura nova (janela, menu recolhido, celular girado): reposiciona os pontos
            if (window.ResizeObserver) new ResizeObserver(() => { if (Math.abs(Math.floor(g.clientWidth) - _pzLargura) > 1) requestAnimationFrame(_pzDesenhar); }).observe(g);
        })();
