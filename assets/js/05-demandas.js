        async function iniciarCamera() {
            const video = document.getElementById('webcam-video');
            const imgPreview = document.getElementById('vis-preview');
            const btnCapturar = document.getElementById('btn-capturar-cam');
            const btnIniciar = document.getElementById('btn-iniciar-cam');
            try {
                streamGeral = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
                video.srcObject = streamGeral; video.style.display = "block"; imgPreview.style.display = "none"; btnCapturar.style.display = "inline-block"; btnIniciar.style.display = "none";
            } catch (err) { alert("Erro ao acessar câmera: " + err.message); }
        }

        function capturarFoto() {
            const video = document.getElementById('webcam-video');
            const canvas = document.getElementById('webcam-canvas');
            const imgPreview = document.getElementById('vis-preview');
            canvas.width = video.videoWidth; canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d'); ctx.translate(canvas.width, 0); ctx.scale(-1, 1); ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
            document.getElementById('vis-foto-base64').value = dataUrl; imgPreview.src = dataUrl; pararCamera();
        }

        function pararCamera() {
            const video = document.getElementById('webcam-video');
            const imgPreview = document.getElementById('vis-preview');
            const btnCapturar = document.getElementById('btn-capturar-cam');
            const btnIniciar = document.getElementById('btn-iniciar-cam');
            if(streamGeral) { streamGeral.getTracks().forEach(track => track.stop()); streamGeral = null; }
            video.style.display = "none"; imgPreview.style.display = "block"; btnCapturar.style.display = "none"; btnIniciar.style.display = "inline-block";
        }

        // ── Formatação de datas para exportação (PT-BR) ──
        // Data pura "YYYY-MM-DD"            → "DD/MM/AAAA"
        // Timestamp ISO "…T…+00:00" (UTC)  → "DD/MM/AAAA HH:MM" no horário de Brasília
        // Qualquer outro valor              → devolvido intacto (preserva números/texto)
        const _reDataPuraExp = /^\d{4}-\d{2}-\d{2}$/;
        const _reISOExp      = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
        function fmtDataExport(valor) {
            if (valor == null || valor === '') return valor;
            const s = String(valor);
            if (_reDataPuraExp.test(s)) { const [a, m, d] = s.split('-'); return `${d}/${m}/${a}`; }
            if (_reISOExp.test(s)) {
                const dt = new Date(s);
                if (!isNaN(dt.getTime())) {
                    return dt.toLocaleString('pt-BR', {
                        timeZone: 'America/Sao_Paulo',
                        day: '2-digit', month: '2-digit', year: 'numeric',
                        hour: '2-digit', minute: '2-digit'
                    }).replace(',', '');
                }
            }
            return valor;
        }

        // Divide um timestamp ISO (UTC) em { data:'DD/MM/AAAA', hora:'HH:MM' } no
        // horário de Brasília — usado na exportação para separar data e hora do
        // encerramento em duas colunas (igual ao par abertura/hora).
        function fmtDataHoraBRT(iso) {
            if (!iso) return { data: '', hora: '' };
            const dt = new Date(iso);
            if (isNaN(dt.getTime())) return { data: String(iso), hora: '' };
            const opts = { timeZone: 'America/Sao_Paulo' };
            return {
                data: dt.toLocaleDateString('pt-BR', { ...opts, day: '2-digit', month: '2-digit', year: 'numeric' }),
                hora: dt.toLocaleTimeString('pt-BR', { ...opts, hour: '2-digit', minute: '2-digit' })
            };
        }

        // A aba "Garagem" usa a tabela `frota`, mas o módulo de permissão dela
        // chama-se `veiculos` (é assim na tela de Usuários e em pode()). Sem esse
        // de-para, exportarExcel('frota') consultava um módulo inexistente e
        // bloqueava a exportação para todo usuário não-admin, mesmo com a
        // permissão "Exportar" de Frota/Veículos marcada.
        const _MODULO_PERMISSAO = { frota: 'veiculos' };

        async function exportarExcel(tipo, somente) {
            const moduloPerm = _MODULO_PERMISSAO[tipo] || tipo;
            if (!pode(moduloPerm, 'exportar')) { alert('Você não tem permissão para exportar estes dados.'); return; }
            await ensureXLSX(); // Carrega SheetJS sob demanda (~500KB)
            let data = []; let nomeArquivo = "";
            if (tipo === 'demandas') { data = demandas; nomeArquivo = "Relatorio_Demandas_Geral.xlsx"; }
            else if (tipo === 'predial') { data = demandas.filter(d => getCategoriaDemanda(d) === 'PREDIAL'); nomeArquivo = "Relatorio_Predial.xlsx"; }
            else if (tipo === 'ar') { data = demandas.filter(d => getCategoriaDemanda(d) === 'AR'); nomeArquivo = "Relatorio_ArCondicionado.xlsx"; }
            else if (tipo === 'limpeza') { data = demandas.filter(d => getCategoriaDemanda(d) === 'LIMPEZA'); nomeArquivo = "Relatorio_Limpeza.xlsx"; }
            else if (tipo === 'visitantes') { data = visitantes; nomeArquivo = "Relatorio_Visitantes.xlsx"; }
            else if (tipo === 'frota') { data = frota; nomeArquivo = "Relatorio_Frota.xlsx"; }
            else if (tipo === 'eventos') { data = eventos; nomeArquivo = "Relatorio_Eventos.xlsx"; }
            else if (tipo === 'crachas') { data = crachas; nomeArquivo = "Relatorio_Crachas.xlsx"; }
            else if (tipo === 'ocorrencias') { data = ocorrencias; nomeArquivo = "Relatorio_Ocorrencias.xlsx"; }
            if (Array.isArray(somente)) data = somente;   // seleção em lote: só os itens escolhidos
            if(data.length === 0) return alert("Não há dados para exportar.");
            if (['demandas', 'predial', 'ar', 'limpeza'].includes(tipo)) {
                data = data.map(d => {
                    const ini = fmtDataHoraBRT(d.data_inicio_atendimento); // saída de "Pendente"
                    const fim = fmtDataHoraBRT(d.data_fim);                 // encerramento
                    return {
                        ID: d.id, NUMERO_OS: d.numero_os, TITULO: d.titulo, SETOR: d.setor,
                        SOLICITANTE: d.solicitante, CONTRATADA: d.contratada, PRIORIDADE: d.prioridade,
                        DATA_ABERTURA: fmtDataExport(d.data), HORA_ABERTURA: d.hora,
                        DATA_INICIO_ATEND: ini.data, HORA_INICIO_ATEND: ini.hora,
                        STATUS: d.status,
                        DATA_FIM: fim.data, HORA_FIM: fim.hora,
                        // Duração (abertura → conclusão; nas abertas, tempo decorrido até agora),
                        // mesma lógica/valor da coluna "Tempo" da tabela.
                        DURACAO: calcularTempoDecorrido(d.data, d.hora, d.data_fim)
                    };
                });
            } else if (tipo === 'ocorrencias') {
                // Mesmo formato aplicado às demandas: abertura/encerramento em
                // colunas separadas de data e hora (BRT) + duração do atendimento.
                data = data.map(o => {
                    const abertura     = fmtDataHoraBRT(o.data_hora);
                    const encerramento = fmtDataHoraBRT(o.data_encerramento);
                    return {
                        ID: o.id, NUMERO: o.numero, CATEGORIA: o.categoria, GRAVIDADE: o.gravidade,
                        UNIDADE: o.unidade, LOCAL: o.local, CONTRATADA: o.contratada,
                        RESPONSAVEL: o.responsavel, DESCRICAO: o.descricao, STATUS: o.status,
                        DATA_ABERTURA: abertura.data, HORA_ABERTURA: abertura.hora,
                        DATA_ENCERRAMENTO: encerramento.data, HORA_ENCERRAMENTO: encerramento.hora,
                        // Duração (abertura → encerramento; nas abertas, tempo decorrido até
                        // agora), mesma lógica/valor da coluna "Tempo" da tabela.
                        DURACAO: calcularTempoOco(o.data_hora, o.data_encerramento)
                    };
                });
            } else {
                // Formata datas/timestamps (entrada, saída, data_hora, etc.) em PT-BR
                data = data.map(item => {
                    const novo = {...item};
                    if(novo.foto) novo.foto = "(Imagem Salva)";
                    for (const k in novo) novo[k] = fmtDataExport(novo[k]);
                    return novo;
                });
            }
            const ws = XLSX.utils.json_to_sheet(data);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Dados");
            XLSX.writeFile(wb, nomeArquivo);
            registrarLog('Exportação', tipo, 'Gerou relatório Excel');
        }

        async function salvarDemandaEspecifica(prefixo, contratadaFixa) {
            const idEdicao = document.getElementById(`${prefixo}-id-edit`).value;
            const numero_os = document.getElementById(`${prefixo}-numero-os`).value.toUpperCase();
            const titulo = document.getElementById(`${prefixo}-titulo`).value.toUpperCase();
            const setor = document.getElementById(`${prefixo}-setor`).value.toUpperCase();
            const solicitante = document.getElementById(`${prefixo}-solicitante`).value.toUpperCase();
            const prioridade = document.getElementById(`${prefixo}-prioridade`).value;
            const dataInput = document.getElementById(`${prefixo}-data`).value;
            const horaInput = document.getElementById(`${prefixo}-hora`).value;

            // ── EDIÇÃO (na própria aba, sem ir para a aba geral) ──
            if (idEdicao) {
                const itemAntigo = demandas.find(d => d.id == idEdicao);
                const novoStatus = document.getElementById(`${prefixo}-status-edit`).value;
                const upd = {
                    numero_os, titulo, setor, solicitante, prioridade,
                    data: dataInput, hora: horaInput, status: novoStatus,
                    // a aba não edita contratada — preserva a original
                    contratada: (itemAntigo && itemAntigo.contratada) ? itemAntigo.contratada : contratadaFixa.toUpperCase(),
                    data_inicio_atendimento: (itemAntigo && itemAntigo.data_inicio_atendimento) || null,
                    data_fim: null
                };
                if (!upd.data_inicio_atendimento && (novoStatus === 'Em Andamento' || novoStatus === 'Concluído')) {
                    upd.data_inicio_atendimento = DateUtils.getNowDatabaseISO();
                }
                if (novoStatus === 'Concluído') {
                    const dataFimManual = document.getElementById(`${prefixo}-data-fim`).value;
                    if (dataFimManual) {
                        // Usuário escolheu o horário do encerramento — converter para ISO UTC
                        upd.data_fim = DateUtils.toDatabaseISO(dataFimManual);
                    } else if (itemAntigo && itemAntigo.status === 'Concluído' && itemAntigo.data_fim) {
                        upd.data_fim = itemAntigo.data_fim;
                    } else {
                        upd.data_fim = DateUtils.getNowDatabaseISO();
                    }
                }
                Object.assign(upd, await extrasDe(prefixo, itemAntigo));
                const { error } = await sb.from('demandas').update(upd).eq('id', idEdicao);
                if (error) { alert('Erro: ' + error.message); return; }
                const nomeAba = prefixo === 'predial' ? 'Predial' : prefixo === 'ar' ? 'Ar Condicionado' : 'Limpeza';
                registrarLog('Edição', nomeAba, `Alterou demanda ID: ${idEdicao}`);
                syncSheets('demandas', 'upsert', { ...(itemAntigo || {}), ...upd, id: Number(idEdicao) });
                cancelarEdicaoDemandaEspecifica(prefixo);
                carregarDados();
                fecharPainel({ salvo: true });
                return;
            }

            const novaDemanda = { numero_os, titulo, setor, solicitante, contratada: contratadaFixa.toUpperCase(), prioridade, data: dataInput, hora: horaInput, status: 'Pendente', data_fim: null };
            Object.assign(novaDemanda, await extrasDe(prefixo));
            const { data: insertData, error } = await sb.from('demandas').insert(novaDemanda).select().single();
            if(error) alert('Erro: ' + error.message);
            else {
                const nomeAba = prefixo === 'predial' ? 'Predial' : prefixo === 'ar' ? 'Ar Condicionado' : 'Limpeza';
                registrarLog('Criação', nomeAba, `Nova O.S. registrada: ${titulo} (${contratadaFixa})`);
                syncSheets('demandas', 'insert', insertData || novaDemanda);
                showToast('Solicitação registrada com sucesso!', 'success');
                document.getElementById(`form-${prefixo}`).reset();
                const brt = DateUtils.getToInput();
                document.getElementById(`${prefixo}-data`).value = brt.slice(0, 10);
                document.getElementById(`${prefixo}-hora`).value = brt.slice(11, 16);
                carregarDados();
                fecharPainel({ salvo: true });
            }
        }

        document.getElementById('form-predial').addEventListener('submit', (e) => { e.preventDefault(); salvarDemandaEspecifica('predial', 'MANUTENÇÃO PREDIAL'); });
        document.getElementById('form-ar').addEventListener('submit', (e) => { e.preventDefault(); salvarDemandaEspecifica('ar', 'AR CONDICIONADO'); });
        document.getElementById('form-limpeza').addEventListener('submit', (e) => { e.preventDefault(); salvarDemandaEspecifica('limpeza', 'LIMPEZA'); });

        // ── Edição de demanda DENTRO da aba técnica (predial/ar/limpeza) ──
        function editarDemandaEspecifica(d, prefixo) {
            document.getElementById(`${prefixo}-id-edit`).value = d.id;
            document.getElementById(`${prefixo}-numero-os`).value = d.numero_os || '';
            document.getElementById(`${prefixo}-titulo`).value = d.titulo;
            document.getElementById(`${prefixo}-setor`).value = d.setor;
            document.getElementById(`${prefixo}-solicitante`).value = d.solicitante;
            document.getElementById(`${prefixo}-prioridade`).value = d.prioridade;
            document.getElementById(`${prefixo}-data`).value = d.data;
            document.getElementById(`${prefixo}-hora`).value = d.hora || '00:00';
            const sel = document.getElementById(`${prefixo}-status-edit`);
            sel.style.display = 'block'; sel.value = d.status;
            // Encerramento: mostrar se Concluído e preencher com data_fim existente
            const wrapEnc = document.getElementById(`${prefixo}-encerramento-wrap`);
            const inputFim = document.getElementById(`${prefixo}-data-fim`);
            if (d.status === 'Concluído') {
                wrapEnc.style.display = 'block';
                inputFim.value = d.data_fim ? DateUtils.isoParaInputBRT(d.data_fim) : '';
            } else { wrapEnc.style.display = 'none'; inputFim.value = ''; }
            const tit = document.getElementById(`titulo-form-${prefixo}`);
            if (tit) { if (!tit.dataset.original) tit.dataset.original = tit.innerHTML; tit.innerHTML = '<i class="fas fa-edit"></i> Editando O.S. ' + d.id; }
            const btn = document.getElementById(`btn-submit-${prefixo}`);
            if (btn) {
                if (!btn.dataset.originalText) { btn.dataset.originalText = btn.innerText; btn.dataset.originalBg = btn.style.background; }
                btn.innerText = 'Salvar Alterações';
                btn.style.background = 'linear-gradient(135deg, var(--edit), #C2410C)';
            }
            document.getElementById(`btn-cancel-${prefixo}`).style.display = 'inline-flex';
            preencherExtras(prefixo, d);
            abrirPainel(prefixo);
        }

        // Mostra/esconde o campo de hora de encerramento conforme o status escolhido
        window.toggleEncerramentoEspecifico = function(prefixo) {
            const sel  = document.getElementById(`${prefixo}-status-edit`);
            const wrap = document.getElementById(`${prefixo}-encerramento-wrap`);
            if (wrap) wrap.style.display = (sel.value === 'Concluído' && sel.style.display !== 'none') ? 'block' : 'none';
        }

        // ── Modal "Concluir Demanda" (abas técnicas) — data/hora editável ──
        function abrirModalConcluir(id) {
            const d = demandas.find(i => i.id == id); if (!d) return;
            document.getElementById('concluir-demanda-id').value = id;
            document.getElementById('concluir-info-demanda').innerHTML =
                `<strong>${esc(d.titulo)}</strong>${d.numero_os ? ' — O.S. ' + esc(d.numero_os) : ''}<br><small style="color:var(--text-muted)">Aberta em: ${formatarData(d.data)} ${esc(d.hora)}</small>`;
            document.getElementById('concluir-hora').value = DateUtils.getToInput();
            document.getElementById('modal-concluir-demanda').style.display = 'flex';
        }
        window.fecharModalConcluir = function() {
            document.getElementById('modal-concluir-demanda').style.display = 'none';
        }
        window.confirmarConclusaoDemanda = async function() {
            const id = document.getElementById('concluir-demanda-id').value;
            const horaLocal = document.getElementById('concluir-hora').value;
            if (!horaLocal) { alert('Informe a data e hora do encerramento.'); return; }
            const item = demandas.find(d => d.id == id); if (!item) return;
            const upd = { status: 'Concluído', data_fim: DateUtils.toDatabaseISO(horaLocal) };
            const { error } = await sb.from('demandas').update(upd).eq('id', id);
            if (error) { alert('Erro: ' + error.message); return; }
            registrarLog('Edição', 'Demandas', `Concluiu demanda ID: ${id}`);
            syncSheets('demandas', 'upsert', { ...item, ...upd });
            fecharModalConcluir();
            carregarDados();
        }

        window.cancelarEdicaoDemandaEspecifica = function(prefixo) {
            document.getElementById(`${prefixo}-id-edit`).value = '';
            document.getElementById(`form-${prefixo}`).reset();
            const brt = DateUtils.getToInput();
            document.getElementById(`${prefixo}-data`).value = brt.slice(0, 10);
            document.getElementById(`${prefixo}-hora`).value = brt.slice(11, 16);
            document.getElementById(`${prefixo}-status-edit`).style.display = 'none';
            const wrapEnc = document.getElementById(`${prefixo}-encerramento-wrap`);
            if (wrapEnc) { wrapEnc.style.display = 'none'; document.getElementById(`${prefixo}-data-fim`).value = ''; }
            const tit = document.getElementById(`titulo-form-${prefixo}`);
            if (tit && tit.dataset.original) tit.innerHTML = tit.dataset.original;
            const btn = document.getElementById(`btn-submit-${prefixo}`);
            if (btn && btn.dataset.originalText) { btn.innerText = btn.dataset.originalText; btn.style.background = btn.dataset.originalBg; }
            document.getElementById(`btn-cancel-${prefixo}`).style.display = 'none';
        }

        const formDemanda = document.getElementById('form-demanda');
        formDemanda.addEventListener('submit', async (e) => {
            e.preventDefault();
            const idEdicao = document.getElementById('demanda-id-edit').value;
            const novaDemanda = {
                numero_os: document.getElementById('demanda-numero-os').value.toUpperCase(),
                titulo: document.getElementById('demanda-titulo').value.toUpperCase(),
                setor: document.getElementById('demanda-setor').value.toUpperCase(),
                solicitante: document.getElementById('demanda-solicitante').value.toUpperCase(),
                contratada: document.getElementById('demanda-contratada').value.toUpperCase(),
                prioridade: document.getElementById('demanda-prioridade').value,
                data: document.getElementById('demanda-data').value,
                hora: document.getElementById('demanda-hora').value,
                status: idEdicao ? document.getElementById('demanda-status-edit').value : 'Pendente',
                data_fim: null
            };
            let error = null;
            if(idEdicao) {
                const itemAntigo = demandas.find(d => d.id == idEdicao);
                const dataFimManual = document.getElementById('demanda-data-fim').value;
                // ── Carimbo de 1ª resposta (data_inicio_atendimento) ──
                // Preserva o que já existir; senão grava agora ao sair de Pendente.
                novaDemanda.data_inicio_atendimento = (itemAntigo && itemAntigo.data_inicio_atendimento) || null;
                if (!novaDemanda.data_inicio_atendimento &&
                    (novaDemanda.status === 'Em Andamento' || novaDemanda.status === 'Concluído')) {
                    novaDemanda.data_inicio_atendimento = DateUtils.getNowDatabaseISO();
                }
                if (novaDemanda.status === 'Concluído') {
                    if (dataFimManual) {
                        // Usuário preencheu horário manual — converter para ISO UTC
                        novaDemanda.data_fim = DateUtils.toDatabaseISO(dataFimManual);
                    } else if (!itemAntigo || itemAntigo.status !== 'Concluído') {
                        // Primeira vez concluindo sem horário manual — usar agora
                        novaDemanda.data_fim = DateUtils.getNowDatabaseISO();
                    } else if (itemAntigo && itemAntigo.data_fim) {
                        // Já estava concluído — manter data_fim existente
                        novaDemanda.data_fim = itemAntigo.data_fim;
                    }
                }
                // Reabrir uma demanda (sair de "Concluído") limpa a conclusão —
                // manter o data_fim antigo fazia a O.S. e a planilha exportada
                // mostrarem data de encerramento em demanda ainda aberta.
                // (É o mesmo comportamento já aplicado nas abas técnicas.)
                Object.assign(novaDemanda, await extrasDe('demandas', itemAntigo));
                const res = await sb.from('demandas').update(novaDemanda).eq('id', idEdicao); error = res.error;
                // Log só depois de confirmar a gravação — registrar antes criava
                // entrada de auditoria para edição que podia ter falhado.
                if(!error) {
                    registrarLog('Edição', 'Demandas', `Alterou demanda ID: ${idEdicao}`);
                    // upsert no Sheets precisa do id para localizar a linha existente
                    syncSheets('demandas', 'upsert', { ...(itemAntigo || {}), ...novaDemanda, id: Number(idEdicao) });
                }
            } else {
                Object.assign(novaDemanda, await extrasDe('demandas'));
                const res = await sb.from('demandas').insert(novaDemanda); error = res.error;
                if(!error) { registrarLog('Criação', 'Demandas', `Nova O.S. Gerada`); syncSheets('demandas', 'insert', novaDemanda); }
            }
            if(error) alert('Erro: ' + error.message); else { cancelarEdicaoDemanda(); carregarDados(); fecharPainel({ salvo: true }); }
        });

        window.editarDemanda = function(id, origem) {
            const d = demandas.find(item => item.id == id); if (!d) return;
            // Edição vinda das abas técnicas acontece na própria aba — não leva
            // o usuário à aba geral (que exporia demandas de outras áreas)
            if (origem === 'predial' || origem === 'ar' || origem === 'limpeza') { editarDemandaEspecifica(d, origem); return; }
            if(!document.getElementById('demandas').classList.contains('active')) { switchTab('demandas'); }
            document.getElementById('demanda-id-edit').value = d.id;
            document.getElementById('demanda-numero-os').value = d.numero_os || '';
            document.getElementById('demanda-titulo').value = d.titulo;
            document.getElementById('demanda-setor').value = d.setor;
            document.getElementById('demanda-solicitante').value = d.solicitante;
            document.getElementById('demanda-contratada').value = d.contratada || '';
            document.getElementById('demanda-prioridade').value = d.prioridade;
            document.getElementById('demanda-data').value = d.data;
            document.getElementById('demanda-hora').value = d.hora || '00:00';
            document.getElementById('titulo-form-demanda').innerHTML = '<i class="fas fa-edit"></i> Editando O.S. ' + d.id;
            const btn = document.getElementById('btn-submit-demanda'); btn.innerText = "Salvar"; btn.style.background = "linear-gradient(135deg, var(--edit), #C2410C)";
            document.getElementById('btn-cancel-demanda').style.display = "block";
            const selStatus = document.getElementById('demanda-status-edit'); selStatus.style.display = "block"; selStatus.value = d.status;
            // Encerramento: mostrar se Concluído e preencher com data_fim existente
            const wrapEnc = document.getElementById('demanda-encerramento-wrap');
            const inputFim = document.getElementById('demanda-data-fim');
            if (d.status === 'Concluído') {
                wrapEnc.style.display = 'block';
                inputFim.value = d.data_fim ? DateUtils.isoParaInputBRT(d.data_fim) : '';
            } else { wrapEnc.style.display = 'none'; inputFim.value = ''; }
            preencherExtras('demandas', d);
            abrirPainel('demandas');
        }

        window.cancelarEdicaoDemanda = function() {
            document.getElementById('demanda-id-edit').value = ""; formDemanda.reset();
            document.getElementById('demanda-data').value = DateUtils.getToInput().slice(0, 10);
            document.getElementById('demanda-hora').value = new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute:'2-digit'});
            document.getElementById('titulo-form-demanda').innerHTML = '<i class="fas fa-plus-circle"></i> Nova Solicitação (Geral)';
            const btn = document.getElementById('btn-submit-demanda'); btn.innerText = "Registrar Demanda"; btn.style.background = "linear-gradient(135deg, var(--accent), #6366f1)";
            document.getElementById('btn-cancel-demanda').style.display = "none"; document.getElementById('demanda-status-edit').style.display = "none";
            document.getElementById('demanda-encerramento-wrap').style.display = "none";
            document.getElementById('demanda-data-fim').value = "";
        }

        window.toggleEncerramento = function() {
            const status = document.getElementById('demanda-status-edit').value;
            const wrap = document.getElementById('demanda-encerramento-wrap');
            wrap.style.display = (status === 'Concluído') ? 'block' : 'none';
            if (status !== 'Concluído') document.getElementById('demanda-data-fim').value = "";
        }

        /* =====================================================
           IMPRESSÃO DE O.S. — COMPATÍVEL COM MOBILE (Android/iOS)
           Estratégia dupla:
           1. Tenta window.open com URL absoluta para imagens (Android Chrome)
           2. Fallback: overlay full-screen + window.print() (iOS Safari)
        ===================================================== */
        window.abrirModalImpressao = function(id) {
            osPrintAtualId = id;
            document.getElementById('print-input-descricao').value = "";
            document.getElementById('print-input-materiais').value = "";
            document.getElementById('modal-print').style.display = "flex";
        }

        window.fecharModalImpressao = function() {
            document.getElementById('modal-print').style.display = "none";
        }

        window.executarAcaoOS = async function(modo) {
            const desc = document.getElementById('print-input-descricao').value;
            const mat  = document.getElementById('print-input-materiais').value;
            if (modo === 'pdf') {
                await gerarPDFOS(osPrintAtualId, desc, mat);
            } else {
                fecharModalImpressao();
                // A janela abre já no clique; depois de esperar as fotos, o navegador bloquearia
                const id = osPrintAtualId;
                const pw = window.open('', '_blank');
                if (pw) pw.document.write('<title>O.S.</title><p style="font:16px Arial,sans-serif;padding:24px">Preparando a O.S....</p>');
                const html = gerarHTMLOS(id, desc, mat, await fotosParaOS(id));
                if (pw && !pw.closed) {
                    pw.document.open();
                    pw.document.write(html);
                    pw.document.close();
                } else {
                    imprimirViaOverlay(html);
                }
            }
        }

        /* Mantém compatibilidade */
        window.executarImpressao = function() { executarAcaoOS('print'); }

        /* ================================================================
           GERAÇÃO DE PDF — jsPDF puro (sem html2canvas)
           Desenha a O.S. com coordenadas explícitas → layout perfeito
           em qualquer dispositivo (Android, iOS, Desktop).
        ================================================================ */
