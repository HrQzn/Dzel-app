        // ════════════════════════════════════════════════════════════════
        // PAINEL — cartões calculados no navegador com o que já está
        // carregado. No alto, os números do período (visitantes, garagem, eventos,
        // participantes, demandas e SLA); cada um escolhe o que o gráfico mês a
        // mês mostra. No meio, o detalhe de cada assunto. Por último, as
        // demandas em aberto agora. O período e a unidade valem para tudo,
        // menos para o que é de agora. Cada pessoa só vê os módulos liberados
        // para ela (e, nas demandas, o escopo de demandasEscopoDash). Usa só
        // HTML, SVG e as variáveis do tema, então muda de cor junto com ele e
        // não depende do Chart.js.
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
            return { d, aberta, h, meta, passou: h != null && h > meta, ini: _parseAbertura(d), fim, dia: d.data || '', mes: (d.data || '').slice(0, 7), mesFim: fim ? _pnChaveMes(fim) : '' };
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

        // ── Seletor de período: do mês atual até o primeiro mês com registro ──
        function _pnPreencherMeses(primeiro) {
            const sel = document.getElementById('dash-filtro-mes');
            if (!sel) return '';
            const opcoes = [];
            let [y, m] = _pnChaveMes(_pnHoje()).split('-').map(Number);
            for (let i = 0; i < 60; i++) {
                const k = y + '-' + String(m).padStart(2, '0');
                opcoes.push(k);
                if (!primeiro || k <= primeiro) break;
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
        // DADOS — só os módulos liberados para a pessoa e a unidade escolhida
        // ════════════════════════════════════════════════════════════════
        const _PZ_NUMEROS = [
            { id: 'visitantes',    nome: 'Visitantes',    un: 'visitantes',    modulo: 'visitantes' },
            { id: 'garagem',       nome: 'Garagem',       un: 'veículos',      modulo: 'veiculos', titulo: 'Veículos' },
            { id: 'eventos',       nome: 'Eventos',       un: 'eventos',       modulo: 'eventos' },
            { id: 'participantes', nome: 'Participantes', un: 'participantes', modulo: 'eventos' },
            { id: 'demandas',      nome: 'Demandas',      un: 'demandas',      modulo: 'demandas' },
            { id: 'sla',           nome: 'SLA cumprido',  un: '',              modulo: 'demandas' }
        ];
        const _pzNumero = id => _PZ_NUMEROS.find(n => n.id === id);
        const _PZ_ESPACOS = { teatro: 'Teatro', nobre: 'Salão Nobre', juntos: 'Teatro e Salão Nobre', outros: 'Outros espaços' };
        const _PZ_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
        let _pzDados = null;        // o que foi lido no último desenho
        let _pzEscolha = '';        // número escolhido para o gráfico ('' = o padrão)
        let _pzVista = 'grafico';   // ou 'tabela'
        let _pzNoGrafico = null;    // número que está no gráfico
        let _pzAbriu = false;       // a animação da linha roda uma vez por acesso

        // Dia e hora de Brasília. Conta na mão porque toLocaleString é lento para milhares de entradas
        // (o horário de verão acabou em 2019, antes do primeiro registro)
        function _pzLocal(iso) { const t = Date.parse(iso || ''); return isNaN(t) ? '' : new Date(t - 10800000).toISOString(); }
        // O local do evento é texto livre: separa os dois espaços principais e as reservas que usam ambos
        function _pzEspaco(local) {
            const s = _pnNorm(local), teatro = /TEATRO/.test(s), nobre = /NOBRE/.test(s);
            return teatro && nobre ? 'juntos' : teatro ? 'teatro' : nobre ? 'nobre' : 'outros';
        }
        function _pzMenorMes(a, k) { return /^\d{4}-\d{2}$/.test(k) && (!a || k < a) ? k : a; }
        function _pzPublico(lista) { return lista.reduce((s, x) => s + x.publico, 0); }

        // Uma entrada, de pessoa ou de veículo, no horário de Brasília. Fica sem hora quando a planilha importada só tinha
        // a data (meia-noite em ponto) e sem tempo quando a saída é de outro dia: quase sempre foi esquecida e distorceria a média
        function _pzEntrada(entrada, saida) {
            const q = _pzLocal(entrada), dia = q.slice(0, 10), t = Date.parse(saida || '') - Date.parse(entrada || '');
            return { dia, mes: q.slice(0, 7), hora: q.slice(11, 16) === '00:00' ? '' : q.slice(11, 13), tempo: t > 0 && _pzLocal(saida).startsWith(dia) ? t : 0 };
        }

        function _pzColher() {
            const unidade = _valor('dash-filtro-unidade'), cats = dashCategoriasPermitidas(), agora = _pnHoje();
            const hoje = _pnChaveMes(agora) + '-' + String(agora.getDate()).padStart(2, '0');
            const vDem = cats === null || cats.length > 0, vVis = pode('visitantes', 'ver'), vGar = pode('veiculos', 'ver'), vEv = pode('eventos', 'ver'), vCr = pode('crachas', 'ver');
            const dems = vDem ? demandasEscopoDash() || [] : [];
            const visitas = (vVis ? visitantes : []).map(v => Object.assign({ v }, _pzEntrada(v.entrada, v.saida)));
            const carros = (vGar ? frota : []).map(v => Object.assign({ v }, _pzEntrada(v.hora_inicial, v.hora_final)));
            const evs = (vEv ? eventos : []).map(e => ({ e, dia: e.data || '', mes: (e.data || '').slice(0, 7), publico: parseInt(e.publico, 10) || 0, espaco: _pzEspaco(e.local) }));
            const pedidos = (vCr ? crachas : []).map(c => ({ c, mes: (c.data_solicitacao || '').slice(0, 7) }));
            // O começo do período vem de tudo que a pessoa vê: trocar de unidade não muda a lista de meses
            let primeiro = dems.reduce((a, d) => _pzMenorMes(a, (d.data || '').slice(0, 7)), '');
            [visitas, carros, evs, pedidos].forEach(l => { primeiro = l.reduce((a, x) => _pzMenorMes(a, x.mes), primeiro); });

            // Eventos e crachás não têm unidade no cadastro: são todos da Sede
            const sede = !unidade || unidade === 'Sede', daUnidade = x => !unidade || (x.v.unidade || 'Sede') === unidade;
            const D = {
                unidade, primeiro, hoje, ve: { demandas: vDem, visitantes: vVis, veiculos: vGar, eventos: vEv && sede, crachas: vCr && sede },
                medidas: dems.filter(d => !unidade || unidadeDe(d) === unidade).map(_pnMedir),
                visitas: visitas.filter(daUnidade), carros: carros.filter(daUnidade),
                // Evento marcado para depois de hoje ainda não tem participantes de verdade: fica fora das somas
                evs: sede ? evs.filter(x => x.dia <= hoje) : [], marcados: sede ? evs.filter(x => x.dia > hoje) : [], pedidos: sede ? pedidos : []
            };
            const porMes = {}, linha = k => porMes[k] = porMes[k] || { visitantes: 0, garagem: 0, eventos: 0, participantes: 0, medidas: [] };
            D.visitas.forEach(x => { linha(x.mes).visitantes++; });
            D.carros.forEach(x => { linha(x.mes).garagem++; });
            D.evs.forEach(x => { const l = linha(x.mes); l.eventos++; l.participantes += x.publico; });
            D.medidas.forEach(m => { linha(m.mes).medidas.push(m); });
            Object.values(porMes).forEach(l => { const r = _pnResumir(l.medidas); l.demandas = r.total; l.sla = r.sla; });
            // Antes do primeiro registro de cada número não havia controle: é "sem dado", não zero
            D.inicio = {};
            _PZ_NUMEROS.forEach(({ id }) => { D.inicio[id] = Object.keys(porMes).reduce((a, k) => porMes[k][id] ? _pzMenorMes(a, k) : a, ''); });
            D.valor = (id, k) => !D.inicio[id] || k < D.inicio[id] ? null : porMes[k] ? porMes[k][id] : id === 'sla' ? null : 0;
            return D;
        }

        // ════════════════════════════════════════════════════════════════
        // NÚMEROS DO PERÍODO — cada um é também o botão que escolhe o gráfico
        // ════════════════════════════════════════════════════════════════
        function _pzFaixa(D, mes, numeros, escolhido) {
            const el = document.getElementById('pz-numeros'), hoje = _pnHoje(), dia = hoje.getDate(), atual = _pnChaveMes(hoje);
            const antes = mes ? _pnMesAnterior(mes) : '', nomeAntes = antes ? _pnNomeMes(antes, false).toLowerCase() : '';
            const doMes = lista => mes ? lista.filter(x => x.mes === mes) : lista;
            // Mês em andamento: compara com o mesmo pedaço do mês anterior
            const pedaco = mes === atual && dia < new Date(hoje.getFullYear(), hoje.getMonth(), 0).getDate();
            const compara = (id, lista, conta, escreve = _pnNum) => mes === D.inicio[id] ? 'primeiro mês com registro'
                : `${escreve(conta(lista.filter(x => x.mes === antes && (!pedaco || parseInt(x.dia.slice(8), 10) <= dia))))} ${pedaco ? `até ${dia} de` : 'em'} ${nomeAntes}`;
            const quantos = l => l.length;

            const conta = {
                visitantes() {
                    return [_pnNum(doMes(D.visitas).length), mes ? compara('visitantes', D.visitas, quantos) : 'desde ' + _pnNomeMes(D.inicio.visitantes).toLowerCase()];
                },
                garagem() {
                    const num = _pzNumero('garagem'), n = doMes(D.carros).length;
                    return [_pnNum(n), mes ? compara('garagem', D.carros, quantos, v => _pzComUnidade(num, v)) : `${_pzUnidade(num, n)} desde ${_pnNomeMes(D.inicio.garagem).toLowerCase()}`];
                },
                eventos() {
                    const l = doMes(D.evs), marcados = doMes(D.marcados).length, media = _pzMediaMensal(D, _pzNumero('eventos'), _pzJanela(D, ''));
                    return [_pnNum(l.length), marcados ? `mais ${_pnNum(marcados)} ${marcados === 1 ? 'marcado' : 'marcados'}`
                        : mes ? compara('eventos', D.evs, quantos) : media ? `média de ${_pnNum(media)} por mês` : ''];
                },
                participantes() {
                    const l = doMes(D.evs), p = _pzPublico(l);
                    return [_pnNum(p), mes ? compara('participantes', D.evs, _pzPublico) : l.length ? `média de ${_pnNum(Math.round(p / l.length))} por evento` : ''];
                },
                demandas() {
                    const r = _pnResumir(doMes(D.medidas)), atrasadas = D.medidas.filter(m => m.aberta && m.passou).length;
                    return [_pnNum(r.total), mes ? compara('demandas', D.medidas, quantos) : r.abertas ? `<span class="pz-junto">${_pnNum(r.abertas)} em aberto${atrasadas ? `,</span> <span class="pz-junto">${_pnNum(atrasadas)} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}` : ''}</span>` : 'nenhuma em aberto'];
                },
                sla() {
                    const r = _pnResumir(doMes(D.medidas)), a = mes ? D.valor('sla', antes) : null;
                    return [r.sla == null ? '—' : r.sla + '%', !r.medidas ? 'nenhuma concluída para medir' : a != null ? `${a}% em ${nomeAntes}` : `de ${_pnNum(r.medidas)} ${r.medidas === 1 ? 'concluída' : 'concluídas'}`];
                }
            };
            const nunca = { visitantes: 'sem registros na Recepção', garagem: 'sem registros na Garagem', eventos: D.marcados.length ? '' : 'sem eventos registrados', participantes: 'sem participantes informados' };
            el.style.setProperty('--n', numeros.length); el.classList.toggle('seis', numeros.length === 6);
            el.innerHTML = numeros.map(n => {
                const [valor, sub] = !D.inicio[n.id] && nunca[n.id] ? ['—', nunca[n.id]]
                    : mes && nunca[n.id] != null && mes < D.inicio[n.id] ? ['—', 'sem registro nesse mês'] : conta[n.id]();
                const miolo = `<span class="pz-n-rot">${n.nome}</span><span class="pz-n-val">${valor}</span><span class="pz-n-sub">${sub}</span>`;
                const classe = 'pz-num' + (valor === '—' ? ' sem' : '');
                return numeros.length < 2 ? `<div class="${classe}">${miolo}</div>`
                    : `<button type="button" class="${classe}" data-num="${n.id}" data-foco="num-${n.id}" aria-pressed="${n === escolhido}" title="Ver mês a mês no gráfico">${miolo}</button>`;
            }).join('');
        }

        // ════════════════════════════════════════════════════════════════
        // MÊS A MÊS — linha do número escolhido, ou a tabela com todos eles
        // ════════════════════════════════════════════════════════════════
        // Escala com números redondos, de 3 a 5 divisões
        function _pzEscala(max) {
            const m = Math.max(1, max), base = 10 ** Math.floor(Math.log10(m / 5));
            const passo = Math.max(1, [1, 2, 5, 10].map(n => n * base).find(p => p >= m / 5));
            return { passo, topo: Math.ceil(m / passo) * passo };
        }
        // Curva que passa por todos os meses sem inventar picos entre eles (cúbica monotônica): um trecho por par de meses
        function _pzCurva(p) {
            const n = p.length, f = v => v.toFixed(2), m = [];
            for (let i = 0; i < n - 1; i++) m[i] = (p[i + 1].y - p[i].y) / (p[i + 1].x - p[i].x);
            const t = p.map((_, i) => i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : 2 * m[i - 1] * m[i] / (m[i - 1] + m[i]));
            return m.map((_, i) => { const a = p[i], b = p[i + 1], d = (b.x - a.x) / 3; return `C${f(a.x + d)} ${f(a.y + t[i] * d)} ${f(b.x - d)} ${f(b.y - t[i + 1] * d)} ${f(b.x)} ${f(b.y)}`; });
        }
        // Os últimos 12 meses, ou 12 a partir do escolhido quando ele é mais antigo. Sem os que vêm antes do primeiro registro
        function _pzJanela(D, mes) {
            const soma = (k, n) => { const [y, m] = k.split('-').map(Number); return _pnChaveMes(new Date(y, m - 1 + n, 1)); };
            const ano = soma(_pnChaveMes(_pnHoje()), -11), ini = mes && mes < ano ? mes : ano;
            const meses = Array.from({ length: 12 }, (_, i) => soma(ini, i));
            return meses.filter(k => k >= D.primeiro);
        }
        function _pzValor(num, v) { return v == null ? '—' : num.id === 'sla' ? v + '%' : _pnNum(v); }
        function _pzUnidade(num, v) { return v === 1 ? num.un.slice(0, -1) : num.un; }
        function _pzComUnidade(num, v) { return num.id === 'sla' ? (v == null ? 'SLA sem medição' : `SLA de ${v}%`) : `${_pnNum(v)} ${_pzUnidade(num, v)}`; }
        // Média por mês, a mesma no número do alto e no gráfico: só meses fechados, desde o primeiro registro
        function _pzMediaMensal(D, num, meses) {
            const atual = _pnChaveMes(_pnHoje()), v = meses.filter(k => k !== atual).map(k => D.valor(num.id, k)).filter(x => x != null);
            return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null;
        }

        // 'Março de 2026'; o mês em andamento diz até onde conta
        function _pzMesEAte(k) { const h = _pnHoje(); return _pnNomeMes(k) + (k === _pnChaveMes(h) ? `, até o dia ${h.getDate()}` : ''); }

        function _pzTendencia(D, mes, numeros, num) {
            const el = document.getElementById('pz-tendencia'), tabela = _pzVista === 'tabela';
            el.classList.toggle('abre', !_pzAbriu); _pzAbriu = true;   // a linha se desenha na primeira vez; depois só troca
            const vista = (id, nome) => `<button type="button" data-vista="${id}" data-foco="vista-${id}" aria-pressed="${_pzVista === id}">${nome}</button>`;
            el.innerHTML = `
                <div class="pn-topo"><h3 class="pn-titulo">${tabela ? 'Mês a mês' : (num.titulo || num.nome) + ' por mês'}</h3>
                    <div class="pz-vistas" role="group" aria-label="Ver os meses em">${vista('grafico', 'Gráfico')}${vista('tabela', 'Tabela')}</div></div>
                ${tabela ? _pzTabela(D, mes, numeros) : _pzLinha(D, mes, num)}`;
        }

        function _pzTabela(D, mes, numeros) {
            const meses = (document.getElementById('dash-filtro-mes').dataset.opcoes || '').split(',');
            const total = { visitantes: D.inicio.visitantes ? D.visitas.length : null, garagem: D.inicio.garagem ? D.carros.length : null, eventos: D.evs.length, participantes: _pzPublico(D.evs), demandas: D.medidas.length, sla: _pnResumir(D.medidas).sla };
            // O nome curto aparece onde o cartão é estreito, para a tabela caber sem rolar de lado
            const linha = (nome, curto, valor, classe) => `<tr${classe ? ` class="${classe}"` : ''}><th scope="row"><span class="pz-longo">${nome}</span><span class="pz-curto">${curto}</span></th>${numeros.map(n => `<td>${_pzValor(n, valor(n.id))}</td>`).join('')}</tr>`;
            return `<div class="pz-rolagem" tabindex="0" role="region" aria-label="Tabela com os números de cada mês" data-foco="tabela">
                <table class="pz-tab"><thead><tr><th scope="col">Mês</th>${numeros.map(n => `<th scope="col">${n.id === 'sla' ? 'SLA' : n.nome}</th>`).join('')}</tr></thead>
                <tbody>${meses.map(k => linha(_pnNomeMes(k), `${_pnNomeMes(k, false).slice(0, 3)} ${k.slice(0, 4)}`, id => D.valor(id, k), k === mes ? 'escolhido' : '')).join('')}</tbody>
                <tfoot>${linha('Todo o período', 'Total', id => total[id])}</tfoot></table></div>`;
        }

        function _pzLinha(D, mes, num) {
            const hoje = _pnHoje(), atual = _pnChaveMes(hoje), sla = num.id === 'sla', meses = _pzJanela(D, mes);
            const pontos = meses.map((k, i) => ({ k, i, v: D.valor(num.id, k), x: (i + 0.5) * 100 / meses.length }));
            const comDado = pontos.filter(p => p.v != null);
            if (!comDado.length) return `<p class="pz-vazio">${{ visitantes: 'O gráfico aparece quando houver entradas registradas na Recepção.', garagem: 'O gráfico aparece quando houver veículos registrados na Garagem.' }[num.id] || 'Ainda não há dados para este gráfico.'}</p>`;

            const { passo, topo } = sla ? { passo: 25, topo: 100 } : _pzEscala(Math.max(...comDado.map(p => p.v)));
            comDado.forEach(p => { p.y = 100 - p.v * 100 / topo; });
            const marcas = Array.from({ length: Math.round(topo / passo) + 1 }, (_, i) => i * passo);

            // Um traço por sequência de meses com dado. O mês em andamento entra tracejado, porque ainda vai crescer
            const seguidos = [];
            comDado.forEach(p => { const u = seguidos[seguidos.length - 1]; if (u && u[u.length - 1].i === p.i - 1) u.push(p); else seguidos.push([p]); });
            const em = p => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
            const tracos = seguidos.map(s => {
                const c = _pzCurva(s), fim = s[s.length - 1], aberto = fim.k === atual && c.length ? c.pop() : '';
                return `<path class="pz-area" d="M${s[0].x.toFixed(2)} 100L${em(s[0])}${c.join('')}${aberto}L${fim.x.toFixed(2)} 100Z"/>`
                    + (c.length ? `<path class="pz-fio" d="M${em(s[0])}${c.join('')}"/>` : '')
                    + (aberto ? `<path class="pz-fio aberto" d="M${em(s[s.length - 2])}${aberto}"/>` : '');
            }).join('');

            // A chamada aponta o mês escolhido ou, no período todo, o maior mês
            const alvo = mes ? comDado.find(p => p.k === mes) : comDado.reduce((a, p) => p.v && (!a || p.v > a.v) ? p : a, null);
            const lado = !alvo ? '' : alvo.i < 2 ? 'ini' : alvo.i > meses.length - 3 ? 'fim' : '';
            const chamada = !alvo ? '' : `<div class="pz-chamada ${lado}" style="left:${alvo.x.toFixed(2)}%;--y:${alvo.y.toFixed(2)}%" aria-hidden="true"><i></i><span><b>${_pzValor(num, alvo.v)}</b> em ${_pnNomeMes(alvo.k, false).toLowerCase()}</span></div>`;
            const faixas = pontos.map(p => {
                const curto = _PN_MESES[parseInt(p.k.slice(5), 10) - 1].slice(0, 3), ano = !p.i || p.k.endsWith('-01') ? `<small>${p.k.slice(0, 4)}</small>` : '';
                return `<button type="button" class="pz-banda" data-mes="${p.k}" data-foco="mes-${p.k}" aria-pressed="${p.k === mes}" aria-label="${_pzMesEAte(p.k)}: ${p.v == null ? 'sem registro' : _pzComUnidade(num, p.v)}">
                    ${p.v == null ? '' : `<i style="--y:${p.y.toFixed(2)}%"></i>`}<span>${curto}${ano}</span></button>`;
            }).join('');

            // Rodapé: a média dos meses fechados ou, com um mês escolhido, ele ao lado da média
            const ateHoje = `até o dia ${hoje.getDate()}`;
            const media = sla ? _pnResumir(D.medidas.filter(m => m.mes >= meses[0] && m.mes <= meses[meses.length - 1])).sla : _pzMediaMensal(D, num, meses);
            const doMes = mes ? D.valor(num.id, mes) : media == null ? comDado[comDado.length - 1].v : media, un = sla ? 'das concluídas no prazo' : _pzUnidade(num, doMes);
            const [texto, nota] = mes
                ? [`${doMes == null ? 'sem registro' : un} em ${_pnNomeMes(mes, false).toLowerCase()}${mes === atual ? ', ' + ateHoje : ''}`, media == null ? '' : sla ? `${media}% em ${meses.length} meses` : `média mensal de ${_pnNum(media)}`]
                : [media == null ? `${un} até agora` : sla ? `${un}, em ${meses.length} meses` : `${un} por mês, em média`, `${_pnNomeMes(atual, false)} conta ${ateHoje}`];
            return `
                <div class="pz-graf" style="--eixo:${sla ? 4.6 : _pnNum(topo).length}">
                    <div class="pz-escala" aria-hidden="true">${marcas.map(v => `<i style="bottom:${v * 100 / topo}%"><b>${_pzValor(num, v)}</b></i>`).join('')}</div>
                    <div class="pz-plot" style="--n:${meses.length}">
                        <svg class="pz-traco" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="pz-brilho" x2="0" y2="1"><stop class="pz-b1" offset="0"/><stop class="pz-b2" offset="1"/></linearGradient></defs>${tracos}</svg>
                        ${chamada}<div class="pz-bandas" role="group" aria-label="${num.titulo || num.nome} por mês. Escolha um mês para ver só ele.">${faixas}</div>
                    </div>
                </div>
                <p class="pz-graf-pe"><b>${_pzValor(num, doMes)}</b> <span>${texto}</span>${nota ? `<small>${nota}</small>` : ''}</p>`;
        }

        // Faixa de números e gráfico. Trocar só o número ou a vista não refaz as contas do resto
        function _pzAlto() {
            const D = _pzDados, mes = _valor('dash-filtro-mes'), numeros = _PZ_NUMEROS.filter(n => D.ve[n.modulo]);
            const num = numeros.find(n => n.id === _pzEscolha) || numeros.find(n => n.id === 'participantes' && D.inicio[n.id]) || numeros.find(n => D.inicio[n.id]) || numeros[0];
            document.getElementById('pz-numeros').hidden = document.getElementById('pz-tendencia').hidden = !num;
            _pzNoGrafico = num || null;
            if (!num) return;
            _pzFaixa(D, mes, numeros, num);
            _pzTendencia(D, mes, numeros, num);
        }

        // ════════════════════════════════════════════════════════════════
        // CARTÕES — espaços, maiores eventos, atendimento, acesso, garagem
        // ════════════════════════════════════════════════════════════════
        function _pzTopo(titulo, link, acao) {
            return `<div class="pn-topo"><h3 class="pn-titulo">${titulo}</h3>${link ? `<button type="button" class="pn-link" data-foco="${acao}" onclick="painelVerAba('${acao}')">${link}</button>` : ''}</div>`;
        }
        function _pzQuando(mes) { return mes ? 'em ' + _pnNomeMes(mes, false).toLowerCase() : 'no período'; }
        // Barra dividida entre os grupos; a parte pequena fica sem o número, que não caberia
        function _pzPilha(grupos) {
            const total = grupos.reduce((s, g) => s + g.p, 0);
            return !total ? '' : `<div class="pz-pilha" aria-hidden="true">${grupos.filter(g => g.p).map(g => { const parte = g.p * 100 / total; return `<i class="${g.cor}" style="flex-grow:${parte.toFixed(3)}">${parte >= 12 ? Math.round(parte) + '%' : ''}</i>`; }).join('')}</div>`;
        }

        function _pzEspacos(D, mes) {
            const lista = D.evs.filter(x => !mes || x.mes === mes), cores = { teatro: 'pz-cor1', nobre: 'pz-cor2', juntos: 'pz-cor3', outros: 'pz-cor0' };
            const grupos = Object.entries(_PZ_ESPACOS).map(([id, nome]) => { const l = lista.filter(x => x.espaco === id); return { cor: cores[id], nome, n: l.length, p: _pzPublico(l) }; }).filter(g => g.n);
            const cartoes = grupos.map(g => `<li><h4><i class="${g.cor}" aria-hidden="true"></i>${g.nome}</h4>
                    <p><b>${_pnNum(g.p)}</b> ${g.p === 1 ? 'participante' : 'participantes'}</p>
                    <p><b>${_pnNum(g.n)}</b> ${g.n === 1 ? 'evento' : `eventos, <span class="pz-junto">média de ${_pnNum(Math.round(g.p / g.n))}</span>`}</p></li>`).join('');
            document.getElementById('pz-espacos').innerHTML = _pzTopo('Participantes por espaço') + (!lista.length ? `<p class="pz-vazio">Nenhum evento ${_pzQuando(mes)}.</p>`
                : `${_pzPilha(grupos)}<ul class="pz-esp${grupos.length < 3 ? ' largo' : ''}">${cartoes}</ul>`);
        }

        function _pzEventos(D, mes) {
            const lista = D.evs.filter(x => !mes || x.mes === mes);
            const maiores = lista.filter(x => x.publico > 0).sort((a, b) => b.publico - a.publico || b.dia.localeCompare(a.dia)).slice(0, 5);
            const ano = String(_pnHoje().getFullYear());
            const itens = maiores.map(({ e, dia, publico, espaco }) => {
                const quando = /^\d{4}-\d{2}-\d{2}$/.test(dia) ? `<span class="pz-junto">${parseInt(dia.slice(8), 10)} de ${_PN_MESES[parseInt(dia.slice(5, 7), 10) - 1]}${dia.slice(0, 4) === ano ? '' : ' de ' + dia.slice(0, 4)}</span>` : '';
                const nome = esc(e.nome || 'Sem nome');
                return `<li><b title="${nome}">${nome}</b><strong>${_pnNum(publico)}<span class="sr-only"> ${publico === 1 ? 'participante' : 'participantes'}</span></strong>
                    <span>${[espaco === 'outros' ? esc(e.local || '') : _PZ_ESPACOS[espaco], quando].filter(Boolean).join(', ')}</span>${e.tipo ? `<i class="pz-tipo${e.tipo === 'Externo' ? ' externo' : ''}">${esc(e.tipo)}</i>` : ''}</li>`;
            }).join('');
            const externos = lista.filter(x => x.e.tipo === 'Externo').length, internos = lista.length - externos, cafe = lista.filter(x => x.e.coffee).length;
            document.getElementById('pz-eventos').innerHTML = _pzTopo('Maiores eventos', 'Ver eventos', 'eventos') + (!lista.length ? `<p class="pz-vazio">Nenhum evento ${_pzQuando(mes)}.</p>`
                : (itens ? `<p class="pn-desc">Por número de participantes</p><ol class="pz-lista">${itens}</ol>` : '<p class="pz-vazio">Nenhum evento com o número de participantes informado.</p>')
                + `<ul class="pz-destaque trio">${[[internos, internos === 1 ? 'interno' : 'internos'], [externos, externos === 1 ? 'externo' : 'externos'], [cafe, 'com coffee break']].map(([n, nome]) => `<li><b>${_pnNum(n)}</b><span>${nome}</span></li>`).join('')}</ul>`);
        }

        function _pzSla(D, mes) {
            const lista = D.medidas.filter(m => !mes || m.mes === mes), r = _pnResumir(lista);
            const concluidas = mes ? D.medidas.filter(m => m.mesFim === mes).length : 0;   // no mês, inclusive as que entraram antes dele
            const umaArea = _pzUmaArea(), grupos = {};
            lista.forEach(m => {
                const nome = umaArea ? m.d.prioridade || 'Sem prioridade' : _PN_SERVICOS[(m.d.contratada || '').trim().toUpperCase()] || 'Outros';
                (grupos[nome] = grupos[nome] || []).push(m);
            });
            // Cinco linhas no máximo: os serviços menores entram em Outros
            if (Object.keys(grupos).length > 5) Object.keys(grupos).filter(n => n !== 'Outros').sort((a, b) => grupos[b].length - grupos[a].length).slice(4).forEach(n => {
                grupos.Outros = (grupos.Outros || []).concat(grupos[n]); delete grupos[n];
            });
            const linhas = Object.entries(grupos).map(([nome, l]) => Object.assign({ nome }, _pnResumir(l)))
                .sort((a, b) => umaArea ? (_PESO_PRIORIDADE[a.nome] ?? 3) - (_PESO_PRIORIDADE[b.nome] ?? 3) : (a.nome === 'Outros') - (b.nome === 'Outros') || b.total - a.total);
            const [tm, tmU] = _pnDuracao(r.media), [md, mdU] = _pnDuracao(r.mediana);
            const arco = 'M17 100A83 83 0 0 1 183 100';
            // Com uma linha só, a tabela repetiria o arco
            const tabela = linhas.length < 2 ? '' : `
                <table class="pz-tab pz-tab-sla"><thead><tr><th scope="col">${umaArea ? 'Prioridade' : 'Serviço'}</th><th scope="col">Total</th><th scope="col">Tempo</th><th scope="col">SLA</th></tr></thead>
                <tbody>${linhas.map(x => `<tr><th scope="row">${esc(x.nome)}</th><td>${_pnNum(x.total)}</td><td>${formatarDuracao(x.media)}</td><td>${x.sla == null ? '—' : x.sla + '%'}</td></tr>
                    <tr class="pz-medidor" aria-hidden="true"><td colspan="4"><span><i style="width:${x.sla || 0}%"></i></span></td></tr>`).join('')}</tbody></table>`;
            document.getElementById('pz-sla').innerHTML = _pzTopo('Atendimento das demandas') + (!lista.length ? `<p class="pz-vazio">Nenhuma demanda ${_pzQuando(mes)}.</p>` : `
                <div class="pz-arco" role="img" aria-label="${r.sla == null ? 'Nenhuma demanda concluída para medir o SLA' : `SLA cumprido em ${r.sla}% ${r.medidas === 1 ? 'da única demanda concluída' : `das ${_pnNum(r.medidas)} demandas concluídas`}`}">
                    <svg viewBox="0 0 200 110" aria-hidden="true"><path class="pz-arco-trilho" d="${arco}"/>${r.sla ? `<path class="pz-arco-valor" d="${arco}" pathLength="100" stroke-dasharray="${r.sla} 200"/>` : ''}<text x="100" y="97" text-anchor="middle">${r.sla == null ? '—' : r.sla + '%'}</text></svg>
                    <p>${r.sla == null ? 'nenhuma concluída para medir' : r.medidas === 1 ? 'da única concluída no prazo' : `das ${_pnNum(r.medidas)} concluídas saíram no prazo`}</p>
                </div>${tabela}
                <div class="pz-destaque"><b>${tm} <small>${tmU}</small></b><span>da abertura à conclusão, em média</span>
                    <span>${[r.medidas ? `metade sai em até ${md} ${mdU}` : '', mes ? `<span class="pz-junto">${_pnNum(concluidas)} ${concluidas === 1 ? 'concluída' : 'concluídas'} ${_pzQuando(mes)}</span>` : ''].filter(Boolean).join('; ')}</span></div>`);
        }

        // Tempo de permanência, em horas corridas: '45 min', '1h40'
        function _pzEstada(ms) { const m = Math.round(ms / 60000), h = Math.floor(m / 60); return h ? `${h}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`; }
        // O movimento de uma lista de entradas: os dias da semana, a média por dia, o horário de pico e a permanência
        function _pzMovimento(entradas) {
            const lista = entradas.filter(x => x.dia), porDia = {}, porHora = {}, tempos = lista.filter(x => x.tempo);
            if (!lista.length) return { semana: '', porDia: '', pico: '', tempo: '' };
            lista.forEach(x => { porDia[x.dia] = (porDia[x.dia] || 0) + 1; if (x.hora) porHora[x.hora] = (porHora[x.hora] || 0) + 1; });
            const dias = Object.keys(porDia), pico = Object.keys(porHora).sort((a, b) => porHora[b] - porHora[a] || a - b)[0];
            // Média, e não total, porque um mês pode ter cinco terças e quatro segundas. Fim de semana só entra se teve movimento
            const semana = _PZ_SEMANA.map((nome, i) => { const d = dias.filter(k => new Date(k + 'T12:00:00').getDay() === i); return { nome, i, tem: d.length, media: d.length ? d.reduce((s, k) => s + porDia[k], 0) / d.length : 0 }; }).filter(s => s.tem || (s.i > 0 && s.i < 6));
            const maior = Math.max(...semana.map(s => s.media));
            return {
                semana: `<h4 class="pz-sub">Média por dia da semana</h4>
                    <ul class="pz-barras">${semana.map(s => `<li${s.media === maior ? ' class="maior"' : ''}><span>${s.nome}</span><i aria-hidden="true"><i style="width:${(s.media * 100 / maior).toFixed(1)}%"></i></i><b>${_pnNum(Math.round(s.media))}</b></li>`).join('')}</ul>`,
                porDia: _pnNum(Math.round(lista.length / dias.length)),
                pico: pico ? `${Number(pico)}h às ${Number(pico) + 1}h` : '',
                tempo: tempos.length ? _pzEstada(tempos.reduce((s, x) => s + x.tempo, 0) / tempos.length) : ''
            };
        }
        function _pzPares(pares) { return `<dl class="pz-pares">${pares.filter(p => p[1]).map(([nome, valor]) => `<div><dt>${nome}</dt><dd>${valor}</dd></div>`).join('')}</dl>`; }
        // Aba ainda sem registro: diz o que vai aparecer ali e leva direto ao cadastro ou à importação
        function _pzConvite(aba, titulo, texto, novo) {
            const importa = currentUserData.isAdmin === true, botoes = [pode(aba, 'editar') && ['novo', novo, `'${aba}'`], importa && ['importar', 'Importar planilha', `'${aba}', true`]].filter(Boolean);
            return `<div class="pz-vazio convite"><div><b>${titulo}${_valor('dash-filtro-unidade') ? ' nesta unidade' : ''}</b><p>${texto}${importa ? ' ou quando você importar uma planilha' : ''}.</p></div>
                ${botoes.length ? `<div class="pz-botoes">${botoes.map(([id, nome, args]) => `<button type="button" class="btn-sec" data-foco="${id}-${aba}" onclick="painelRegistrar(${args})">${nome}</button>`).join('')}</div>` : ''}</div>`;
        }

        function _pzAcesso(D, mes) {
            const blocos = [];
            if (D.ve.visitantes) {
                const m = _pzMovimento(D.visitas.filter(x => !mes || x.mes === mes));
                blocos.push(_pzTopo('Acesso de visitantes', 'Ver Recepção', 'visitantes') + (!D.visitas.length
                    ? _pzConvite('visitantes', 'Nenhuma entrada registrada', 'Os dias e horários de maior movimento aparecem aqui quando a Recepção registrar as entradas', 'Novo visitante')
                    : (m.semana || `<p class="pz-vazio">Nenhuma entrada ${_pzQuando(mes)}.</p>`) + _pzPares([
                        ['Por dia, em média', m.porDia], ['Horário de pico', m.pico], ['Tempo médio de visita', m.tempo],
                        ['No prédio agora', _pnNum(D.visitas.filter(x => x.v.status === 'Ativo' && x.dia === D.hoje).length)]])));
            }
            if (D.ve.crachas) {
                const lista = D.pedidos.filter(x => !mes || x.mes === mes);
                const situacoes = [['Entregue', 'Entregues'], ['Confeccionado', 'Prontos, a entregar'], ['Solicitado', 'A confeccionar']].map(([st, nome]) => ({ nome, n: lista.filter(x => x.c.status === st).length }));
                blocos.push(_pzTopo('Crachás', 'Ver crachás', 'crachas') + (!lista.length ? `<p class="pz-vazio">Nenhum pedido de crachá ${_pzQuando(mes)}.</p>`
                    : `<p class="pn-desc">${_pnNum(lista.length)} ${lista.length === 1 ? 'pedido' : 'pedidos'} ${_pzQuando(mes)}</p>
                    <ul class="pz-barras pilulas">${situacoes.map(s => `<li><span>${s.nome}</span><i aria-hidden="true"><i style="width:${(s.n * 100 / lista.length).toFixed(1)}%"></i></i><b>${_pnNum(s.n)}</b></li>`).join('')}</ul>`));
            }
            document.getElementById('pz-acesso').innerHTML = blocos.map(b => `<div>${b}</div>`).join('');
        }

        // Faixa da largura toda: de quem são os veículos, os dias de maior movimento e o dia a dia
        function _pzGaragem(D, mes) {
            const lista = D.carros.filter(x => !mes || x.mes === mes), n = lista.length, m = _pzMovimento(lista);
            // Veículo pode passar a noite: conta todos os que ainda não saíram, como a aba Garagem
            const agora = ['Estacionados agora', _pnNum(D.carros.filter(x => x.v.status === 'Aberto').length)];
            const servidores = lista.filter(x => x.v.tipo === 'servidor').length;
            const grupos = [{ cor: 'pz-cor1', nome: 'Servidores', p: servidores }, { cor: 'pz-cor2', nome: 'Visitantes', p: n - servidores }].filter(g => g.p);
            document.getElementById('pz-garagem').innerHTML = _pzTopo('Acesso à garagem', 'Ver Garagem', 'veiculos') + (!D.carros.length
                ? _pzConvite('veiculos', 'Nenhum veículo registrado', 'Os acessos de servidores e visitantes e os horários de maior movimento aparecem aqui quando a Garagem registrar as entradas', 'Nova entrada')
                : !n ? `<p class="pz-vazio">Nenhum veículo ${_pzQuando(mes)}.</p>${_pzPares([agora])}`
                : `<div class="pz-partes">
                    <div><h4 class="pz-sub">${_pnNum(n)} ${n === 1 ? 'veículo' : 'veículos'} ${_pzQuando(mes)}</h4>${_pzPilha(grupos)}
                        <ul class="pz-esp">${grupos.map(g => `<li><h4><i class="${g.cor}" aria-hidden="true"></i>${g.nome}</h4><p><b>${_pnNum(g.p)}</b> ${g.p === 1 ? 'veículo' : 'veículos'}</p></li>`).join('')}</ul></div>
                    <div>${m.semana}</div>
                    <div>${_pzPares([['Por dia, em média', m.porDia], ['Horário de pico', m.pico], ['Permanência média', m.tempo], agora])}</div>
                </div>`);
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
                return `<g class="pz-m ${i.estado}" data-id="${Number(i.d.id)}" transform="translate(${i.x.toFixed(1)} ${i.y.toFixed(1)})" role="button" tabindex="-1" aria-label="${esc(nome)}"><circle class="pz-foco" r="${r + 4}"/><circle class="pz-ponto" r="${i.estado === 'perto' ? r - 1 : r}"/></g>`;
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

        // Redesenhar troca os botões dos cartões: devolve o foco a quem estava com ele
        function _pzMantendoFoco(desenhar) {
            const a = document.activeElement, chave = a && a.closest('#pz-quadro') ? a.dataset.foco : '';
            desenhar();
            if (chave) document.querySelector(`#pz-quadro [data-foco="${chave}"]`)?.focus({ preventScroll: true });
        }

        async function renderizarDashboard() {
            atualizarTodosKPIs();
            const quadro = document.getElementById('pz-quadro'); if (!quadro) return;
            aplicarEscopoDashboardUI();
            const D = _pzDados = _pzColher(), mes = _pnPreencherMeses(D.primeiro), cats = dashCategoriasPermitidas();
            const btnNova = document.getElementById('pn-btn-nova');
            if (btnNova) btnNova.style.display = _pnAbaNovaDemanda() ? '' : 'none';
            const sub = document.getElementById('pn-subtitulo');
            if (sub) {
                sub.textContent = cats === null ? (D.unidade ? 'Unidade ' + D.unidade : 'Sede e demais unidades')
                    : 'Somente ' + (cats.length ? cats.map(c => (_PN_CATS.find(x => x.cat === c) || {}).nome).join(', ').toLowerCase() : 'as áreas liberadas para você') + (D.unidade ? `, unidade ${D.unidade}` : '');
            }
            // O PDF sai com o mesmo período escolhido aqui
            const pdfMes = document.getElementById('pn-pdf-mes');
            if (pdfMes) { pdfMes.hidden = !mes; pdfMes.textContent = mes ? 'de ' + _pnNomeMes(mes, false).toLowerCase() : ''; }

            // Sem dados na mão o Painel diz isso, em vez de mostrar zeros como se fossem verdade
            const aviso = document.getElementById('pz-aviso'), temDados = _dadosCarregados && [D.medidas, D.visitas, D.carros, D.evs, D.marcados, D.pedidos].some(l => l.length);
            [...quadro.children].forEach(c => { c.hidden = c === aviso ? temDados : !temDados; });
            aviso.textContent = temDados ? '' : !_dadosCarregados ? 'Carregando os dados...'
                : D.unidade ? `Nenhum registro na unidade ${D.unidade}.`
                : cats !== null ? 'Nenhum registro nas áreas liberadas para você.'
                : 'Nenhum registro para mostrar. Se você esperava ver dados aqui, atualize a página.';
            if (!temDados) return;

            _pzMantendoFoco(() => {
                _pzAlto();
                // O primeiro cartão fica ao lado do gráfico e os outros dividem a linha de baixo
                const grafico = document.getElementById('pz-tendencia');
                const cartoes = [['pz-espacos', D.ve.eventos, _pzEspacos], ['pz-eventos', D.ve.eventos, _pzEventos], ['pz-sla', D.ve.demandas, _pzSla], ['pz-acesso', D.ve.visitantes || D.ve.crachas, _pzAcesso]]
                    .filter(([id, ve]) => { document.getElementById(id).hidden = !ve; return ve; });
                const aoLado = grafico.hidden || !cartoes.length ? 0 : 1, embaixo = cartoes.length - aoLado;
                grafico.style.setProperty('--c', aoLado ? 7 : 12);
                cartoes.forEach(([id, , desenhar], i) => {
                    const el = document.getElementById(id);
                    el.style.setProperty('--c', i < aoLado ? 5 : 12 / embaixo);
                    el.style.setProperty('--m', i === cartoes.length - 1 && cartoes.length % 2 ? 12 : 6);   // tela média: dois por linha
                    desenhar(D, mes);
                });
                document.getElementById('pz-garagem').hidden = !D.ve.veiculos;
                if (D.ve.veiculos) _pzGaragem(D, mes);
            });
            const abertas = D.medidas.filter(m => m.aberta);
            document.getElementById('pz-agora').hidden = !D.medidas.length;
            if (D.medidas.length) { _pzResumo(abertas, D.medidas); _pzGrafico(abertas); _pzFila(abertas); }

            const fontes = [[D.ve.visitantes, 'Recepção'], [D.ve.veiculos, 'Garagem'], [D.ve.eventos, 'Eventos'], [D.ve.crachas, 'Crachás'], [D.ve.demandas, 'Demandas']].filter(([ve]) => ve).map(([, nome]) => nome);
            const prazo = p => _uteis(SLA_METAS[p]);
            document.getElementById('pz-rodape').textContent = [
                `Calculado com os registros de ${new Intl.ListFormat('pt-BR').format(fontes)}.`,
                D.ve.demandas ? `Prazos do SLA: ${prazo('Alta')} na prioridade alta, ${prazo('Média')} na média e ${prazo('Baixa')} na baixa.` : '',
                D.unidade && D.unidade !== 'Sede' && (pode('eventos', 'ver') || pode('crachas', 'ver')) ? 'Eventos e crachás são da Sede e não entram nesta unidade.' : ''
            ].filter(Boolean).join(' ');
            // Só no papel, onde os filtros não aparecem
            document.getElementById('pz-papel-data').textContent = (mes ? _pnNomeMes(mes) : 'Todo o período') + '. Situação em ' + new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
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

        // Abre a aba do assunto no mês escolhido aqui e sem outros filtros: a conta de lá bate com a daqui
        // (menos com uma unidade escolhida, porque nessas abas não há filtro de unidade)
        window.painelVerAba = function(aba) {
            const sufixo = { visitantes: 'vis', veiculos: 'frota', eventos: 'evento', crachas: 'cracha' }[aba];
            ['busca', 'mes', 'dia', 'status'].forEach(k => {
                const el = document.getElementById(`filtro-${k}-${sufixo}`);
                if (el) el.value = k === 'mes' ? _valor('dash-filtro-mes') : '';
            });
            switchTab(aba);
        };
        // Do aviso de nenhum registro: abre a Recepção ou a Garagem já no cadastro ou na importação
        window.painelRegistrar = function(aba, importar) {
            switchTab(aba);
            setTimeout(() => importar ? abrirImportGenerico(aba === 'veiculos' ? 'frota' : aba) : novoRegistro(aba), 0);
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

            // Os números do alto escolhem o que o gráfico mostra
            document.getElementById('pz-numeros').addEventListener('click', (e) => {
                const b = e.target.closest('[data-num]'); if (!b) return;
                _pzEscolha = b.dataset.num; _pzVista = 'grafico';
                _pzMantendoFoco(_pzAlto);
            });

            // Clicar num mês escolhe o período; clicar de novo volta para todo o período
            const tendencia = document.getElementById('pz-tendencia');
            tendencia.addEventListener('click', (e) => {
                const vista = e.target.closest('[data-vista]'), b = e.target.closest('.pz-banda'), sel = document.getElementById('dash-filtro-mes');
                if (vista) { _pzVista = vista.dataset.vista; _pzMantendoFoco(_pzAlto); return; }
                if (!b || !sel) return;
                sel.value = sel.value === b.dataset.mes ? '' : b.dataset.mes; sel.dataset.escolhido = '1';
                renderizarDashboard();
            });

            const dicaMes = (e) => {
                const b = e.target.closest('.pz-banda'); _pzEsconderDica();
                // No toque e depois do clique a chamada do gráfico já mostra o mês; a dica a cobriria
                if (!b || e.pointerType === 'touch' || (e.type === 'focusin' && !b.matches(':focus-visible'))) return;
                const D = _pzDados, k = b.dataset.mes, plot = b.parentElement.parentElement, ponto = b.querySelector('i');
                const outros = _PZ_NUMEROS.filter(n => n !== _pzNoGrafico && D.ve[n.modulo] && D.valor(n.id, k) != null).map(n => _pzComUnidade(n, D.valor(n.id, k)));
                _pzDica(plot, [
                    ['pz-dica-tit', ponto ? _pzComUnidade(_pzNoGrafico, D.valor(_pzNoGrafico.id, k)) : 'Sem registro'],
                    ['pz-dica-prazo', _pzMesEAte(k)], ['', outros.join(', ')]
                ], b.offsetLeft + b.offsetWidth / 2, ponto ? ponto.offsetTop : plot.clientHeight / 2, 16);
            };
            tendencia.addEventListener('pointerover', dicaMes); tendencia.addEventListener('focusin', dicaMes);
            tendencia.addEventListener('pointerleave', _pzEsconderDica); tendencia.addEventListener('focusout', _pzEsconderDica);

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
