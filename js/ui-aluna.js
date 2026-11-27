/* --- Treino da semana (a aluna marca os exercícios; a carga é do personal) --- */
function setDiaA(d){ diaA = d; renderAluna(); }

function treinoHTML(a){
  const sem = semanaAtual(a);
  const lista = a.dias[diaA] || [];
  const { total, feitos, pct } = pctFeitos(lista);
  const liberado = podeSalvarTreino(lista);
  const faltam = Math.max(0, Math.ceil(total * MIN_PCT / 100) - feitos);
  const seletor = `<div class="dias" role="group" aria-label="Dias da semana">${DIAS.map(([k,l]) =>
    `<button class="dia ${diaA===k?'on':''} ${k===DIA_HOJE?'hoje':''}" onclick="setDiaA('${k}')">${l}</button>`).join('')}</div>`;
  const linhas = lista.map((e,i) => {
    const s = e.semanas[sem-1];
    return `
      <div class="ex ${e.feito?'done':''}">
        <div class="nomewrap">
          <label class="nome"><input type="checkbox" ${e.feito?'checked':''} onchange="toggleFeito(${i})"><strong>${esc(e.nome)}</strong></label>
          ${videoBtn(e)}
        </div>
        <span class="c">${esc(s.series)}</span>
        <span class="c">${esc(s.reps)}</span>
        <span class="c">${esc(s.carga) || '—'}</span>
      </div>`;
  }).join('');
  return `
    <p class="eyebrow">Semana ${sem} de 4 · ${esc(rotuloCiclo(a))}</p>
    <div class="card-title"><h2>${DIA_NOME[diaA]}${diaA === DIA_HOJE ? ' · hoje' : ''}</h2></div>
    ${seletor}
    <div class="progresso"><span class="muted small">${feitos} de ${total} exercícios concluídos</span><strong class="small">${pct}%</strong></div>
    <div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
    ${total ? `<div class="exh"><span>Exercício</span><span>Séries</span><span>Reps</span><span>Carga (kg)</span></div>` : ''}
    ${linhas || '<p class="muted small">Nenhum treino cadastrado para este dia. Aproveite para descansar ou fale com o seu personal.</p>'}
    ${total ? `<div class="salvar">
      <p class="small ${liberado?'ok-txt':'muted'}">${liberado ? 'Treino pronto para salvar.' : `Marque pelo menos ${MIN_PCT}% dos exercícios para salvar. Faltam ${faltam}.`}</p>
      <button class="btn" ${liberado?'':'disabled'} onclick="salvarTreino()">Concluir e salvar treino</button>
    </div>` : ''}`;
}
function toggleFeito(i){
  const a = alunaAtual(); const ex = a.dias[diaA][i];
  ex.feito = !ex.feito; renderAluna();
}
async function salvarTreino(){
  const a = alunaAtual();
  const lista = a.dias[diaA] || [];
  if (!lista.length){ toast('Não há exercícios neste dia'); return; }
  if (!podeSalvarTreino(lista)){ toast(`Marque pelo menos ${MIN_PCT}% dos exercícios para salvar`); return; }
  const marcados = lista.filter(e => e.feito && e.id).map(e => e.id);
  const { error } = await sb.rpc('salvar_treino', { p_dia: diaA, p_semana: semanaAtual(a), p_marcados: marcados });
  if (error){ toast('Não foi possível salvar o treino. Tente de novo.'); console.error(error); return; }
  await recarregar();
  toast('Treino salvo no seu histórico');
}

/* --- Histórico (somente leitura para a aluna) --- */
function historicoHTML(a){
  const r = contarTreinos(a);
  const resumo = `
    <div class="kpis">
      <div class="kpi"><span>Treinos nesta semana</span><strong>${r.semana}</strong></div>
      <div class="kpi"><span>Treinos neste mês</span><strong>${r.mes}</strong></div>
    </div>`;
  if (!a.historico.length) return `<p class="eyebrow">Seu progresso</p><h2>Histórico de treinos</h2>${resumo}
    <p class="muted small">Nenhum treino salvo ainda. Ao concluir um treino, toque em "Concluir e salvar treino".</p>`;
  return `<p class="eyebrow">Seu progresso</p><h2>Histórico de treinos</h2>${resumo}
    <div class="lista">${a.historico.map(h => `
      <div class="item"><div class="info"><strong>${esc(h.data)} · ${esc(DIA_NOME[h.dia] || '')}</strong>
        <span class="muted small">Semana ${h.semana} · ${h.feitos} de ${h.total} exercícios concluídos</span></div>
        <div class="chips">${h.itens.map(i => `<span class="chip ${i.feito?'ok':''}">${esc(i.nome)}${i.carga ? ' · ' + esc(i.carga) + ' kg' : ''}</span>`).join('')}</div>
      </div>`).join('')}</div>`;
}

/* --- Agenda (somente leitura para a aluna) --- */
function agendaAlunaHTML(a){
  const itens = db.agenda.filter(x => x.aluna === a.id);
  if (!itens.length) return '<p class="eyebrow">Atendimentos</p><h2>Agenda</h2><p class="muted small" style="margin-top:8px">Nenhuma aula agendada.</p>';
  return `<p class="eyebrow">Atendimentos</p><h2>Próximas aulas</h2>
    <p class="muted small" style="margin-top:4px">Para alterar um horário, envie uma mensagem ao seu personal.</p>
    <div class="lista" style="margin-top:10px">${itens.map(x => `
      <div class="item">
        <div class="info"><strong>${esc(x.dia)} · ${esc(x.hora)}</strong><span class="muted small">Treino presencial</span></div>
        <div class="acoes">${pillAgenda(x.status)}</div>
      </div>`).join('')}</div>`;
}

/* --- Pagamento (a aluna paga pelo app; plano e vencimento só para leitura) --- */
function pagHTML(a){
  const pago = a.status === 'Pago';
  return `
    <p class="eyebrow">Financeiro</p>
    <h2>Mensalidade</h2>
    <div class="lista" style="margin-top:10px">
      <div class="item"><div class="info"><strong>Plano ${esc(a.plano)}</strong><span class="muted small">${a.recorrente ? 'Renovação automática' : 'Renovação manual'}</span></div></div>
      <div class="item"><div class="info"><strong>${brl(a.valor)}</strong><span class="muted small">Vencimento dia ${diaDoVenc(a.venc)} · ${pago ? 'quitada' : textoPrazo(diasAte(a.venc))}</span></div><div>${pill(a.status)}</div></div>
    </div>
    <div style="margin-top:14px">${pago
      ? '<p class="ok-txt">Mensalidade paga. Obrigada!</p>'
      : '<button class="btn" onclick="abrirPagamento()">Pagar mensalidade</button>'}</div>`;
}
function abrirPagamento(){
  const a = alunaAtual();
  openModal(`
    <h3>Pagar mensalidade</h3>
    <p class="muted">Valor: ${brl(a.valor)}</p>
    <p class="muted small">Pague pelo link da InfinitePay, com cartão, Google Pay ou Apple Pay. Depois de pagar, volte aqui e clique em "Já paguei".</p>
    <div class="actions" style="margin-top:14px;flex-direction:column;align-items:stretch">
      <a class="btn" href="${LINK_INFINITEPAY}" target="_blank" rel="noopener" onclick="toast('Conclua o pagamento na InfinitePay e volte para registrar')">Pagar com InfinitePay</a>
      <button class="btn sm" type="button" onclick="confirmarPagamento()">Já paguei</button>
      <button class="btn ghost sm" type="button" onclick="closeModal()">Cancelar</button>
    </div>
    <p class="muted small" style="margin-top:10px">O pagamento só é registrado quando você clica em "Já paguei".</p>`);
}
async function confirmarPagamento(){
  const { error } = await sb.rpc('aluna_informa_pagamento');
  if (error){ toast('Não foi possível registrar o pagamento. Tente de novo.'); console.error(error); return; }
  closeModal();
  await recarregar();
  toast('Pagamento informado ao personal');
}

/* --- Mensagens (a aluna pode enviar; as mensagens do personal aparecem para ela) --- */
function mensagensHTML(a){
  return `<p class="eyebrow">Comunicação</p><h2>Mensagens</h2>
    <form class="stack" onsubmit="enviarMensagemAluna(event)">
      <textarea name="texto" placeholder="Escreva uma mensagem para o seu personal" required maxlength="500" aria-label="Mensagem"></textarea>
      <div class="actions"><button class="btn sm" type="submit">Enviar</button></div>
    </form>
    ${listaMensagens(a, false)}`;
}
function listaMensagens(a, podeExcluir){
  const itens = a.mensagens.slice().reverse();
  if (!itens.length) return '<p class="muted small" style="margin-top:12px">Nenhuma mensagem ainda.</p>';
  return `<div style="margin-top:14px">${itens.map(m => `
    <div class="msg ${m.de === 'aluna' ? 'da-aluna' : ''}">
      <div class="card-title" style="margin:0"><small class="muted">${m.de === 'aluna' ? 'Aluna' : 'Personal'} · ${esc(m.data)} às ${esc(m.hora)}</small>
        ${podeExcluir ? `<button class="link" onclick="excluirMensagem(${m.id})">Excluir</button>` : ''}</div>
      <p>${esc(m.texto)}</p>
    </div>`).join('')}</div>`;
}
async function enviarMensagemAluna(ev){
  ev.preventDefault();
  const a = alunaAtual();
  const texto = String(new FormData(ev.target).get('texto')).trim();
  if (!texto) return;
  const { error } = await sb.from('mensagens').insert({ aluna_id: a.id, de: 'aluna', texto });
  if (error){ toast('Não foi possível enviar a mensagem'); return; }
  notify('personal', `${a.nome.split(' ')[0]} enviou uma mensagem: ` + (texto.length > 70 ? texto.slice(0,70) + '…' : texto));
  await recarregar();
  toast('Mensagem enviada ao personal');
}

/* --- Evolução: aluna só vê; o personal edita (usa o mesmo quadro) --- */
function metaHTML(a){
  if (!a.meta) return '';
  const ev = a.evo.filter(x => x.peso != null);
  const [y,m,d] = a.meta.prazo.split('-');
  const prazoBR = `${d}/${m}/${y}`;
  if (!ev.length) return `<div class="meta"><p class="eyebrow">Meta</p><h3>${a.meta.peso} kg até ${prazoBR}</h3><p class="muted small">Ainda não há medidas de peso registradas.</p></div>`;
  const ini = Number(ev[0].peso), atual = Number(ev[ev.length-1].peso), alvo = Number(a.meta.peso);
  const total = ini - alvo;
  const pct = total === 0 ? 100 : Math.max(0, Math.min(100, Math.round((ini - atual) / total * 100)));
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const falta = Math.round((new Date(Number(y), Number(m)-1, Number(d)) - hoje) / 864e5);
  const situacao = pct >= 100 ? 'Meta atingida!' : (falta >= 0 ? `Faltam ${falta} dias.` : 'O prazo já passou.');
  return `<div class="meta">
      <p class="eyebrow">Meta</p>
      <h3>${alvo} kg até ${prazoBR}</h3>
      <p class="muted small">Peso atual: ${atual} kg. ${situacao}</p>
      <div class="bar"><span style="width:${pct}%"></span></div>
      <p class="small">${pct}% da meta</p>
    </div>`;
}
function lineChart(e){
  const W = 600, H = 170, p = 30;
  const vals = e.map(x => Number(x.peso));
  const min = Math.min(...vals) - 1, max = Math.max(...vals) + 1;
  const X = i => p + i * (W - 2*p) / (e.length - 1);
  const Y = v => H - p - (v - min) / (max - min) * (H - 2*p);
  const pts = e.map((x,i) => `${X(i)},${Y(Number(x.peso))}`).join(' ');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico do peso ao longo do tempo">
    <polyline points="${pts}" fill="none" stroke="#d50f1a" stroke-width="3" stroke-linejoin="round"/>
    ${e.map((x,i) => `
      <circle cx="${X(i)}" cy="${Y(Number(x.peso))}" r="4.5" fill="#cdd1d8"/>
      <text class="ax" x="${X(i)}" y="${Y(Number(x.peso)) - 10}" text-anchor="middle">${esc(x.peso)}</text>
      <text class="ax" x="${X(i)}" y="${H - 8}" text-anchor="middle">${esc(x.data)}</text>`).join('')}
  </svg>`;
}
function evoHTML(a, editavel){
  const e = a.evo.filter(x => x.peso != null);
  const grafico = e.length > 1 ? lineChart(e) : '<p class="muted small">Registre pelo menos duas medidas de peso para ver o gráfico.</p>';
  const cab = MEDIDAS.map(([,l]) => `<th class="num">${l}</th>`).join('');
  const linhas = a.evo.length
    ? a.evo.map(x => `<tr><td>${esc(x.data)}</td>${MEDIDAS.map(([k,,u]) => `<td class="num">${x[k] != null ? esc(x[k]) + ' ' + u : '—'}</td>`).join('')}
        ${editavel ? `<td class="num"><button class="link" onclick="abrirEditarEvo(${x.id})">Editar</button> · <button class="link" onclick="excluirEvo(${x.id})">Excluir</button></td>` : ''}</tr>`).join('')
    : `<tr><td colspan="${MEDIDAS.length + (editavel ? 2 : 1)}" class="muted">Sem registros ainda</td></tr>`;
  const variacoes = a.evo.length > 1
    ? `<tfoot><tr><td>Variação</td>${MEDIDAS.map(([k]) => `<td class="num">${fmtVar(variacao(a.evo,k))}</td>`).join('')}${editavel ? '<td></td>' : ''}</tr></tfoot>` : '';
  const fotos = a.fotos.length
    ? `<div class="fotos">${a.fotos.map(f => `
        <figure class="foto">
          <img src="${esc(f.src)}" alt="Foto de progresso de ${esc(f.data)}">
          <figcaption><span>${esc(f.data)}</span>${editavel ? `<button class="link" onclick="removerFoto(${f.id})">Excluir</button>` : ''}</figcaption>
        </figure>`).join('')}</div>`
    : '<p class="muted small">Nenhuma foto de progresso ainda.</p>';
  return `
    <p class="eyebrow">${editavel ? 'Acompanhamento' : 'Seu progresso'}</p>
    <div class="card-title"><h2>Evolução</h2>${editavel ? `<button class="btn ghost sm" onclick="editarMeta(${a.id})">Meta</button>` : ''}</div>
    <div style="margin-top:6px">${metaHTML(a)}</div>
    ${grafico}
    ${editavel ? `
    <form class="form" data-aluna="${a.id}" onsubmit="addEvo(event)">
      <label class="fl">Data<input name="data" placeholder="dd/mm" required maxlength="5"></label>
      <label class="fl">Peso (kg)<input name="peso" type="number" step="0.1" min="30" placeholder="0,0" required></label>
      <label class="fl">Cintura (cm)<input name="cintura" type="number" step="0.1" min="30" placeholder="0,0"></label>
      <label class="fl">Quadril (cm)<input name="quadril" type="number" step="0.1" min="30" placeholder="0,0"></label>
      <label class="fl">Braço (cm)<input name="braco" type="number" step="0.1" min="10" placeholder="0,0"></label>
      <label class="fl">Coxa (cm)<input name="coxa" type="number" step="0.1" min="10" placeholder="0,0"></label>
      <label class="fl">Peito (cm)<input name="peito" type="number" step="0.1" min="30" placeholder="0,0"></label>
      <div class="form-actions"><button class="btn sm" type="submit">Adicionar medidas</button></div>
    </form>` : ''}
    <div class="table-wrap">
      <table class="tbl">
        <thead><tr><th>Data</th>${cab}${editavel ? '<th></th>' : ''}</tr></thead>
        <tbody>${linhas}</tbody>
        ${variacoes}
      </table>
    </div>
    <h3 style="margin:18px 0 8px">Fotos de progresso</h3>
    ${fotos}
    ${editavel ? `
    <form class="form" data-aluna="${a.id}" onsubmit="addFoto(event)">
      <label class="fl full">Foto<input type="file" name="foto" accept="image/*" required></label>
      <div class="form-actions"><button class="btn ghost sm" type="submit">Adicionar foto</button></div>
    </form>` : ''}
    <p class="muted small" style="margin-top:8px">As fotos ficam guardadas de forma privada no sistema, só para você e o seu personal.</p>`;
}
