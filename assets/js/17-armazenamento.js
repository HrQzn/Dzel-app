        // ════════════════════════════════════════════════════════════════
        // ARMAZENAMENTO (administrador): quanto do espaço gratuito do R2 está em uso
        // e a limpeza do que não precisa mais ficar. A limpeza apaga só o arquivo; o
        // registro continua. Contratos e projetos nunca entram.
        // ════════════════════════════════════════════════════════════════
        (function () {
            const AVISO = 0.8;               // avisa a partir de 80% do limite
            const BANCO_LIMITE = 500000000;  // 500 MB, plano gratuito do Supabase
            const AREAS = { demandas: 'Demandas', ocorrencias: 'Ocorrências', visitantes: 'Visitantes', projetos: 'Projetos', contratos: 'Contratos' };
            const PRAZOS = [[30, '30 dias'], [90, '3 meses'], [180, '6 meses'], [365, '1 ano']];
            const LIMPEZAS = [
                { alvo: 'sem_registro', nome: 'Arquivos sem registro', desc: 'Sobraram de registros excluídos ou de fotos trocadas. Enviados há mais de 2 horas.',
                  aviso: 'Se um registro excluído for recuperado pela cópia diária, ele volta sem o arquivo.' },
                { alvo: 'visitantes', nome: 'Fotos de visitantes', desc: 'De quem já saiu há mais de', prazo: 30, aviso: 'Os visitantes continuam na lista, sem a foto.' },
                { alvo: 'demandas', nome: 'Fotos de demandas concluídas', desc: 'Concluídas há mais de', prazo: 180, aviso: 'As demandas continuam na lista, sem a foto.' },
                { alvo: 'ocorrencias', nome: 'Anexos de ocorrências encerradas', desc: 'Encerradas há mais de', prazo: 365, aviso: 'As ocorrências continuam na lista, sem os anexos.' }
            ];
            const tam = (b) => { const [v, u] = b >= 1e9 ? [b / 1e9, 'GB'] : b >= 1e6 ? [b / 1e6, 'MB'] : [b / 1e3, 'KB']; return v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 }) + ' ' + u; };
            const arquivos = (n) => n === 1 ? '1 arquivo' : `${n.toLocaleString('pt-BR')} arquivos`;
            const linha = (alvo) => document.querySelector(`#arm-conteudo [data-alvo="${alvo}"]`);
            const diasDe = (li) => Number(li.querySelector('select')?.value || 1);
            let ocupado = false;

            async function resumo() {
                const { data, error } = await sb.rpc('arquivos_resumo');
                if (error) throw error;
                return data;
            }

            window.avisarEspaco = async function () {
                try {
                    const r = await resumo(), p = r.usado / r.limite;
                    if (p >= AVISO) showToast(`O espaço de arquivos está ${Math.floor(p * 100)}% cheio. Faça uma limpeza em Armazenamento.`, 'warning', 9000);
                } catch (e) { console.warn('avisarEspaco:', e.message); }
            };

            async function previa(li) {
                const alvo = li.dataset.alvo, dias = diasDe(li), txt = li.querySelector('.arm-previa'), btn = li.querySelector('button');
                btn.disabled = true; txt.textContent = 'Calculando...';
                const { data, error } = await sb.rpc('arquivos_limpeza_previa', { alvo, dias });
                if (!li.isConnected || diasDe(li) !== dias) return; // o prazo mudou enquanto calculava
                if (error) { txt.textContent = 'Não foi possível calcular.'; return; }
                li.dataset.n = data.n;
                txt.textContent = data.n ? `${arquivos(data.n)}, ${tam(data.bytes)}` : 'Nada para limpar';
                btn.disabled = !data.n || ocupado;
            }

            window.renderizarArmazenamento = async function () {
                const box = document.getElementById('arm-conteudo'); if (!box || !currentUserData?.isAdmin || !ARQUIVOS_URL) return;
                let r;
                try { r = await resumo(); }
                catch (e) { box.innerHTML = '<p class="pn-vazio">Não foi possível consultar o espaço. Verifique a conexão e abra a tela de novo.</p>'; return; }
                const p = r.usado / r.limite, tom = p >= 0.95 ? 'cheio' : p >= AVISO ? 'alerta' : '';
                const pct = p > 0 && p < 0.01 ? 'menos de 1%' : Math.floor(p * 100) + '%';
                box.innerHTML = `
                    <article class="pn-card">
                        <div class="pn-topo"><h3 class="pn-titulo">${tam(r.usado)} de ${tam(r.limite)}</h3><span class="pn-desc">${pct} em uso</span></div>
                        <div class="pn-barra arm-barra ${tom}" role="img" aria-label="${pct} do espaço em uso"><span style="width:${Math.min(100, p * 100)}%"></span></div>
                        ${tom ? `<p class="arm-aviso">${tom === 'cheio' ? 'O espaço está no fim: novos arquivos serão recusados quando acabar.' : 'O espaço está acabando.'} Faça uma limpeza abaixo.</p>` : ''}
                        <div class="pn-legenda">${Object.entries(AREAS).map(([k, n]) => `<span>${n}: ${r.areas[k] ? `${tam(r.areas[k].bytes)} (${arquivos(r.areas[k].n)})` : 'nenhum'}</span>`).join('')}</div>
                        <p class="pn-nota">O Cloudflare R2 dá 10 GB grátis. O Dzel para em ${tam(r.limite)} para não gerar cobrança. Dados e textos ficam no Supabase: ${tam(r.banco)} de ${tam(BANCO_LIMITE)}.</p>
                    </article>
                    <article class="pn-card">
                        <h3 class="pn-titulo">Limpeza</h3>
                        <p class="pn-desc">Apaga só os arquivos, sem volta. Os registros continuam. Contratos e documentos de projetos não entram.</p>
                        <ul class="arm-lista">${LIMPEZAS.map(l => `<li data-alvo="${l.alvo}">
                            <div><b>${l.nome}</b><span class="arm-desc">${l.desc}${l.prazo ? ` <select aria-label="Prazo: ${l.nome}">${PRAZOS.map(([d, t]) => `<option value="${d}" ${d === l.prazo ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}</span></div>
                            <span class="arm-previa"></span><button type="button" class="btn-sec" disabled aria-label="Limpar: ${l.nome}">Limpar</button></li>`).join('')}</ul>
                    </article>`;
                LIMPEZAS.forEach(l => previa(linha(l.alvo)));
            };

            async function limpar(li) {
                const l = LIMPEZAS.find(x => x.alvo === li.dataset.alvo), dias = diasDe(li);
                if (ocupado || !confirm(`${l.nome}: apagar ${arquivos(Number(li.dataset.n))}? Não tem volta.\n\n${l.aviso}`)) return;
                ocupado = true;
                document.querySelectorAll('#arm-conteudo button, #arm-conteudo select').forEach(b => { b.disabled = true; });
                let total = 0, erro = null;
                try {
                    for (let continua = true; continua;) {
                        const r = await pedirArquivos('/limpar', { alvo: l.alvo, dias });
                        total += r.apagados; continua = r.continua;
                        const txt = linha(l.alvo)?.querySelector('.arm-previa'); if (txt) txt.textContent = `Apagando... ${total}`;
                    }
                } catch (e) { erro = e; }
                ocupado = false;
                if (total) { registrarLog('Exclusão', 'Armazenamento', `Limpeza, ${l.nome.toLowerCase()}: ${arquivos(total)}`); carregarDados(); }
                if (erro) showToast(`A limpeza parou depois de ${arquivos(total)}: ${erro.message}`, 'error', 8000);
                else showToast(`Limpeza concluída: ${arquivos(total)}.`, 'success');
                renderizarArmazenamento();
            }

            document.addEventListener('change', (e) => { const li = e.target.closest('#arm-conteudo [data-alvo]'); if (li) previa(li); });
            document.addEventListener('click', (e) => { const b = e.target.closest('#arm-conteudo [data-alvo] button'); if (b) limpar(b.closest('[data-alvo]')); });
        })();
