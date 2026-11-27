/* =====================================================
   PAINEL DO PERSONAL
   ===================================================== */
function setTabP(t){ tabP = t; renderPersonal(); }

function loginPersonalHTML(){
  return `
    <div class="card login">
      <img src="logo.png" alt="Márcio Chagas Personal Trainer">
      <p class="eyebrow">Acesso do personal</p>
      <h2>Entrar</h2>
      <p class="muted small">Use o e-mail e a senha do painel.</p>
      <form class="stack" onsubmit="entrarPersonal(event)">
        <label>E-mail<input name="email" type="email" required autocomplete="username"></label>
        <label>Senha<input name="senha" type="password" required autocomplete="current-password"></label>
        <p class="erro" id="erroP" role="alert"></p>
        <button class="btn block" type="submit">Entrar</button>
      </form>
    </div>`;
}
async function entrarPersonal(ev){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = ev.target.querySelector('button[type=submit]');
  botao.disabled = true;
  try {
    await entrarComSenha(String(f.get('email')).trim().toLowerCase(), String(f.get('senha')), 'personal');
    tabP = 'visao'; render();
  } catch(err){
    document.getElementById('erroP').textContent = err.message || 'Não foi possível entrar.';
  } finally { botao.disabled = false; }
}
async function sairPersonal(){ await encerrarSessao(); render(); toast('Você saiu do painel'); }

function renderPersonal(){ comRolagem('view-personal', renderPersonalBase); }
function renderPersonalBase(){
  const el = document.getElementById('view-personal');
  if (!db.sessaoPersonal){ el.innerHTML = loginPersonalHTML(); return; }
  const tabs = [['visao','Visão geral'],['alunas','Alunas'],['treinos','Treinos'],['agenda','Agenda'],['fin','Financeiro'],['evo','Evolução'],['msgs','Mensagens'],['rel','Relatório']];
  const conteudo = { visao: visaoHTML, alunas: alunasHTML, ficha: fichaHTML, treinos: treinosHTML, agenda: agendaPersonalHTML,
    fin: finHTML, evo: evoPersonalHTML, msgs: mensagensPersonalHTML, rel: relatorioHTML }[tabP]();

  el.innerHTML = `
    <div class="panel-top">
      <div><p class="eyebrow">Painel do personal</p><h1>Márcio Chagas</h1></div>
      <div class="acoes-topo">${botaoAvisosHTML()}<button class="btn ghost sm" onclick="sairPersonal()">Sair</button></div>
    </div>
    ${tabsHTML(tabs, tabP, 'setTabP')}
    <div class="card">${conteudo}</div>`;
}

/* --- Visão geral (indicadores só aqui) --- */
function kpisHTML(){
  const recebido = db.alunas.filter(a => a.status === 'Pago').reduce((s,a) => s + a.valor, 0);
  const atrasos = db.alunas.filter(a => a.status === 'Atrasado').length;
  const aVencer = db.alunas.filter(a => a.status === 'Pendente' && diasAte(a.venc) <= 7).length;
  const confirmadas = db.agenda.filter(x => x.status === 'Confirmada').length;
  const aguardando = db.agenda.filter(x => x.status === 'Pendente').length;
  const treinosSemana = db.alunas.reduce((s,a) => s + contarTreinos(a).semana, 0);
  return `
    <div class="kpis">
      <div class="kpi"><span>Alunas ativas</span><strong>${db.alunas.length}</strong></div>
      <div class="kpi"><span>Recebido no mês</span><strong>${brl(recebido)}</strong></div>
      <div class="kpi"><span>Em atraso</span><strong class="red">${atrasos}</strong></div>
      <div class="kpi"><span>A vencer em 7 dias</span><strong>${aVencer}</strong></div>
      <div class="kpi"><span>Aulas confirmadas</span><strong>${confirmadas}</strong><small class="muted">${aguardando} aguardando</small></div>
      <div class="kpi"><span>Treinos na semana</span><strong>${treinosSemana}</strong></div>
    </div>`;
}
function visaoHTML(){
  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
  const aulas = db.agenda.filter(x => x.status !== 'Cancelada').slice(0,5).map(x => `
    <div class="item"><div class="info"><strong>${esc(x.dia)} · ${esc(x.hora)}</strong><span class="muted small">${esc(nomeAluna(x.aluna))}</span></div><div>${pillAgenda(x.status)}</div></div>`).join('');
  const cobrancas = db.alunas.filter(a => a.status !== 'Pago')
    .sort((x, y) => diasAte(x.venc) - diasAte(y.venc))
    .map(a => `<div class="item"><div class="info"><strong>${esc(a.nome)}</strong><span class="muted small">Vence ${textoPrazo(diasAte(a.venc))} · ${brl(a.valor)}</span></div>
      <div class="actions">${pill(a.status)}<a class="btn ghost sm" href="${linkWhats(a)}" target="_blank" rel="noopener">WhatsApp</a><button class="btn sm" onclick="marcarPago(${a.id})">Marcar pago</button></div></div>`).join('');
  const progresso = db.alunas.map(a => {
    const p = pctFeitos(Object.values(a.dias).flat());
    return `<div class="item"><div class="info"><strong>${esc(a.nome)}</strong><span class="muted small">Ciclo semana ${semanaAtual(a)} · ${p.feitos} de ${p.total} exercícios</span></div>
      <div class="barra" aria-label="${p.pct}% concluído"><span style="width:${p.pct}%"></span></div></div>`;
  }).join('');
  const mensagens = db.alunas
    .filter(a => a.mensagens.length && a.mensagens[a.mensagens.length - 1].de === 'aluna')
    .slice(0,4)
    .map(a => { const m = a.mensagens[a.mensagens.length - 1]; return `<div class="item"><div class="info"><strong>${esc(a.nome)}</strong><span class="muted small">${esc(m.texto)}</span></div><span class="muted small">${esc(m.data)} ${esc(m.hora)}</span></div>`; }).join('');
  return `
    <p class="muted small" style="text-transform:capitalize;margin-bottom:10px">${hoje}</p>
    ${kpisHTML()}
    <div class="atalhos">
      <button class="atalho" onclick="abrirCadastro()">+ Nova aluna</button>
      <button class="atalho" onclick="abrirAgenda()">+ Nova aula</button>
      <button class="atalho" onclick="setTabP('fin')">Financeiro</button>
      <button class="atalho" onclick="setTabP('treinos')">Treinos</button>
      <button class="atalho" onclick="setTabP('msgs')">Mensagens</button>
      <button class="atalho" onclick="setTabP('agenda')">Agenda</button>
    </div>
    <div class="two">
      <div>
        <div class="toolbar"><h2>Próximas aulas</h2><div class="actions"><button class="link" onclick="setTabP('agenda')">Ver agenda</button></div></div>
        <div class="lista">${aulas || '<div class="item muted">Nenhuma aula agendada.</div>'}</div>
      </div>
      <div>
        <div class="toolbar"><h2>Cobranças em aberto</h2><div class="actions"><button class="link" onclick="setTabP('fin')">Ver financeiro</button></div></div>
        <div class="lista">${cobrancas || '<div class="item muted">Nenhuma mensalidade pendente.</div>'}</div>
      </div>
      <div>
        <div class="toolbar"><h2>Progresso dos treinos</h2></div>
        <div class="lista">${progresso || '<div class="item muted">Nenhuma aluna cadastrada.</div>'}</div>
      </div>
      <div>
        <div class="toolbar"><h2>Mensagens recentes</h2><div class="actions"><button class="link" onclick="setTabP('msgs')">Abrir mensagens</button></div></div>
        <div class="lista">${mensagens || '<div class="item muted">Nenhuma mensagem nova das alunas.</div>'}</div>
      </div>
    </div>`;
}

/* --- Alunas (lista e kanban) --- */
function alunasHTML(){
  const cabecalho = `
    <div class="toolbar">
      <h2>Alunas</h2>
      <div class="actions">${viewToggle('alunas')}<button class="btn sm" onclick="abrirCadastro()">Nova aluna</button></div>
    </div>
    <input type="search" class="busca-aluna" placeholder="Buscar aluna por nome, e-mail ou telefone" aria-label="Buscar aluna" value="${esc(modo.busca || '')}" oninput="filtrarAlunas(this.value)" style="width:100%;margin:0 0 12px">`;
  return cabecalho + `<div id="corpoAlunas">${corpoAlunas()}</div>`;
}
function filtrarAlunas(v){
  modo.busca = v;
  document.getElementById('corpoAlunas').innerHTML = corpoAlunas();
}
function corpoAlunas(){
  const q = (modo.busca || '').trim().toLowerCase();
  const lista = db.alunas.filter(a => !q || [a.nome, a.email, a.telefone].some(c => String(c || '').toLowerCase().includes(q)));
  if (!db.alunas.length) return '<p class="muted small">Nenhuma aluna cadastrada ainda.</p>';
  if (!lista.length) return `<p class="muted small">Nenhuma aluna encontrada para "${esc(modo.busca)}".</p>`;
  if (modo.alunas === 'kanban'){
    const colunas = [['Em dia', a => a.status === 'Pago'], ['Pendente', a => a.status === 'Pendente'], ['Atrasado', a => a.status === 'Atrasado']];
    return `<div class="kanban">${colunas.map(([titulo, filtro]) => {
      const itens = lista.filter(filtro);
      return `<div class="kcol"><div class="kcol-h"><span>${titulo}</span><span class="kcount">${itens.length}</span></div>
        ${itens.map(a => `
          <div class="kcard"><strong>${esc(a.nome)}</strong>
            <span class="muted small">${esc(a.plano)} · ${brl(a.valor)} · vence ${textoPrazo(diasAte(a.venc))}</span>
            <div class="acoes">
              <button class="btn ghost sm" onclick="abrirFicha(${a.id})">Ficha</button>
              <button class="btn ghost sm" onclick="abrirCadastro(${a.id})">Editar</button>
              ${a.telefone ? `<a class="btn wpp sm" href="${esc(linkWhats(a))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
            </div></div>`).join('') || '<p class="kvazio">Ninguém nesta coluna.</p>'}
      </div>`;
    }).join('')}</div>`;
  }
  return `<div class="lista">${lista.map(a => `
    <div class="item">
      <div class="info"><strong>${esc(a.nome)}</strong><span class="muted small">${esc(a.email)} · ${esc(a.plano)} · ${brl(a.valor)}</span>
        <div style="margin-top:4px">${pill(a.status)}</div></div>
      <div class="acoes">
        <button class="btn ghost sm" onclick="abrirFicha(${a.id})">Ficha</button>
        <button class="btn ghost sm" onclick="abrirAnamnese(${a.id})">Anamnese</button>
        <button class="btn ghost sm" onclick="abrirCadastro(${a.id})">Editar</button>
        ${a.telefone ? `<a class="btn wpp sm" href="${esc(linkWhats(a))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        <button class="btn danger sm" onclick="confirmarExcluirAluna(${a.id})">Excluir</button>
      </div>
    </div>`).join('')}</div>`;
}

/* --- Cadastro completo da aluna (novo e edição) --- */
function abrirCadastro(id){
  const a = id ? db.alunas.find(x => x.id === id) : null;
  const v = (k) => a && a[k] != null ? esc(a[k]) : '';
  const sel = (lista, atual) => lista.map(o => `<option ${o === atual ? 'selected' : ''}>${o}</option>`).join('');
  openModal(`
    <h3>${a ? 'Editar aluna' : 'Nova aluna'}</h3>
    <form class="form" onsubmit="salvarCadastro(event, ${a ? a.id : 'null'})">
      <label class="fl full">Nome completo<input name="nome" required value="${v('nome')}" placeholder="Nome completo"></label>
      <label class="fl">E-mail de acesso<input name="email" type="email" required value="${v('email')}" placeholder="email@exemplo.com" ${a ? 'readonly' : ''}></label>
      ${a ? '' : `<label class="fl">Senha inicial<input name="senha" type="text" required minlength="8" placeholder="Mín. 8 caracteres"></label>`}
      <label class="fl">WhatsApp<input name="telefone" type="tel" value="${v('telefone')}" placeholder="(11) 98765-4321"></label>
      <label class="fl">Data de nascimento<input name="nasc" type="date" value="${v('nasc')}"></label>
      <label class="fl">Objetivo<select name="objetivo">${sel(OBJETIVOS, a ? a.objetivo : '')}</select></label>
      <label class="fl">Plano<select name="plano">${sel(PLANOS, a ? a.plano : 'Mensal')}</select></label>
      <label class="fl">Valor (R$)<input name="valor" type="number" step="0.01" min="0" required value="${a ? a.valor : ''}" placeholder="0,00"></label>
      <label class="fl">Dia do vencimento (1 a 31)<input name="venc" type="number" min="1" max="31" required value="${a ? diaDoVenc(a.venc) : ''}" placeholder="Ex.: 10"></label>
      <label class="fl full">Observações<textarea name="obs" placeholder="Informações gerais sobre a aluna">${v('obs')}</textarea></label>
      <label class="check"><input type="checkbox" name="recorrente" ${a && a.recorrente ? 'checked' : ''}> Mensalidade automática (renova para o próximo mês ao pagar)</label>
      <div class="form-actions">
        <button class="btn ghost sm" type="button" onclick="closeModal()">Cancelar</button>
        <button class="btn sm" type="submit">Salvar</button>
      </div>
    </form>`);
}
const ERROS_CADASTRO = {
  email_ja_cadastrado: 'Já existe uma aluna com este e-mail',
  senha_curta: 'A senha precisa ter pelo menos 8 caracteres',
  email_invalido: 'Informe um e-mail válido',
  nome_obrigatorio: 'Informe o nome da aluna',
  somente_personal: 'Somente o personal pode cadastrar alunas',
  nao_autorizado: 'Sua sessão expirou. Entre de novo.'
};
async function motivoErroFuncao(error, data){
  let cod = data && data.erro;
  if (!cod && error && error.context && typeof error.context.json === 'function'){
    try { cod = (await error.context.json()).erro; } catch(_){}
  }
  return ERROS_CADASTRO[cod] || 'Não foi possível cadastrar a aluna. Tente de novo.';
}
async function salvarCadastro(ev, id){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const nome = String(f.get('nome')).trim();
  const email = String(f.get('email')).trim().toLowerCase();
  const dia = Number(f.get('venc'));
  const valor = Number(f.get('valor'));
  if (!(Number.isInteger(dia) && dia >= 1 && dia <= 31)){ toast('Informe o dia do vencimento (de 1 a 31)'); return; }
  const atual = id ? db.alunas.find(x => x.id === id) : null;
  const venc = atual && diaDoVenc(atual.venc) === dia ? atual.venc : proximoVenc(dia);
  if (!(valor >= 0)){ toast('Informe um valor válido'); return; }
  const dados = {
    nome, telefone: String(f.get('telefone') || '').trim(), nasc: f.get('nasc') || null,
    objetivo: f.get('objetivo') || '', plano: f.get('plano'), valor, venc,
    recorrente: !!f.get('recorrente'), obs: String(f.get('obs') || '').trim()
  };
  if (id){
    const { error } = await sb.from('alunas').update(dados).eq('id', id);
    if (error){ toast('Não foi possível salvar o cadastro'); console.error(error); return; }
    closeModal(); await recarregar(); toast('Cadastro atualizado');
  } else {
    const senha = String(f.get('senha') || '');
    if (senha.length < 8){ toast('A senha precisa ter pelo menos 8 caracteres'); return; }
    const { data, error } = await sb.functions.invoke('criar-aluna', { body: { ...dados, email, senha } });
    if (error || !data || !data.ok){ toast(await motivoErroFuncao(error, data)); return; }
    closeModal(); await recarregar();
    abrirFicha(data.aluna_id);
    toast('Aluna cadastrada. Envie a ela o e-mail e a senha.');
  }
}
function confirmarExcluirAluna(id){
  const a = db.alunas.find(x => x.id === id);
  confirmar(`Excluir ${a.nome}? Treinos, medidas, mensagens e agenda dela serão apagados.`, 'Excluir', () => excluirAluna(id));
}
async function excluirAluna(id){
  const { error } = await sb.from('alunas').delete().eq('id', id);
  if (error){ toast('Não foi possível excluir a aluna'); console.error(error); return; }
  if (db.editId === id) db.editId = null;
  await recarregar();
  toast('Aluna excluída');
}

/* --- Anamnese (preenchida pelo personal) --- */
function anamneseView(an){
  return `
    <div class="campo"><span>Objetivo</span><p>${esc(an.objetivo) || '—'}</p></div>
    <div class="campo"><span>Histórico de lesões</span><p>${esc(an.lesoes) || '—'}</p></div>
    <div class="campo"><span>Cirurgias</span><p>${esc(an.cirurgias) || '—'}</p></div>
    <div class="campo"><span>Medicamentos em uso</span><p>${esc(an.medicamentos) || '—'}</p></div>
    <div class="campo"><span>Restrições para exercícios</span><p>${esc(an.restricoes) || '—'}</p></div>
    <div class="campo"><span>Nível de atividade</span><p>${esc(an.atividade) || '—'}</p></div>
    <div class="campo"><span>Observações</span><p>${esc(an.observacoes) || '—'}</p></div>`;
}
function abrirAnamnese(id, editar=false){
  const a = db.alunas.find(x => x.id === id);
  const an = a.anamnese;
  if (an && !editar){
    openModal(`
      <h3>Anamnese · ${esc(a.nome)}</h3>
      <p class="muted small" style="margin-bottom:12px">Preenchida em ${esc(an.data)}</p>
      ${anamneseView(an)}
      <div class="actions" style="margin-top:14px">
        <button class="btn danger sm" onclick="confirmarExcluirAnamnese(${id})">Excluir</button>
        <button class="btn ghost sm" onclick="closeModal()">Fechar</button>
        <button class="btn sm" onclick="abrirAnamnese(${id}, true)">Editar</button>
      </div>`);
    return;
  }
  const v = k => an ? esc(an[k]) : '';
  openModal(`
    <h3>${an ? 'Editar anamnese' : 'Nova anamnese'} · ${esc(a.nome)}</h3>
    <form class="form" onsubmit="salvarAnamnese(event, ${id})">
      <label class="fl full">Objetivo<select name="objetivo">${OBJETIVOS.map(o => `<option ${an && an.objetivo === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
      <label class="fl full">Histórico de lesões<textarea name="lesoes">${v('lesoes')}</textarea></label>
      <label class="fl full">Cirurgias<textarea name="cirurgias">${v('cirurgias')}</textarea></label>
      <label class="fl full">Medicamentos em uso<textarea name="medicamentos">${v('medicamentos')}</textarea></label>
      <label class="fl full">Restrições para exercícios<textarea name="restricoes">${v('restricoes')}</textarea></label>
      <label class="fl full">Nível de atividade<select name="atividade">${ATIVIDADE.map(o => `<option ${an && an.atividade === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
      <label class="fl full">Observações<textarea name="observacoes">${v('observacoes')}</textarea></label>
      <div class="form-actions">
        <button class="btn ghost sm" type="button" onclick="${an ? `abrirAnamnese(${id})` : 'closeModal()'}">Cancelar</button>
        <button class="btn sm" type="submit">Salvar</button>
      </div>
    </form>`);
}
async function salvarAnamnese(ev, id){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const t = k => String(f.get(k) || '').trim();
  const anamnese = { data: hojeBR(), objetivo: f.get('objetivo'), lesoes: t('lesoes'), cirurgias: t('cirurgias'),
    medicamentos: t('medicamentos'), restricoes: t('restricoes'), atividade: f.get('atividade'), observacoes: t('observacoes') };
  const { error } = await sb.from('alunas').update({ anamnese }).eq('id', id);
  if (error){ toast('Não foi possível salvar a anamnese'); return; }
  await recarregar();
  abrirAnamnese(id);
  toast('Anamnese salva');
}
function confirmarExcluirAnamnese(id){
  confirmar('Excluir a anamnese desta aluna?', 'Excluir', async () => {
    const { error } = await sb.from('alunas').update({ anamnese: null }).eq('id', id);
    if (error){ toast('Não foi possível excluir a anamnese'); return; }
    await recarregar(); toast('Anamnese excluída');
  });
}

/* --- Meta de peso --- */
function editarMeta(id){
  const a = db.alunas.find(x => x.id === id);
  const m = a.meta || {};
  openModal(`
    <h3>Meta de peso · ${esc(a.nome)}</h3>
    <form class="form" onsubmit="salvarMeta(event, ${id})">
      <label class="fl">Peso alvo (kg)<input name="peso" type="number" step="0.1" min="30" value="${m.peso ?? ''}" required></label>
      <label class="fl">Prazo<input name="prazo" type="date" value="${esc(m.prazo || '')}" required></label>
      <div class="form-actions">
        <button class="btn ghost sm" type="button" onclick="closeModal()">Cancelar</button>
        <button class="btn sm" type="submit">Salvar meta</button>
      </div>
    </form>`);
}
async function salvarMeta(ev, id){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const meta = { peso: Number(f.get('peso')), prazo: String(f.get('prazo')) };
  const { error } = await sb.from('alunas').update({ meta }).eq('id', id);
  if (error){ toast('Não foi possível salvar a meta'); return; }
  closeModal(); await recarregar(); toast('Meta salva');
}

/* --- Treinos (ficha semanal, ciclo, biblioteca e kanban) --- */
function setDiaP(d){ diaP = d; renderPersonal(); }
function setSemP(n){ semP = n; renderPersonal(); }
function trocarAluna(id){ db.editId = Number(id); renderPersonal(); }
function abrirTreinosDe(id){ abrirFicha(id, 'treino'); }
// Ficha da aluna: tudo dela em subabas (dados, treino, anamnese, agenda e financeiro).
function abrirFicha(id, aba='dados'){ db.editId = id; modo.ficha = aba; modo.treinos = 'lista'; tabP = 'ficha'; renderPersonal(); }
function setFicha(aba){ modo.ficha = aba; renderPersonal(); }
function fichaHTML(){
  const a = db.alunas.find(x => x.id === db.editId);
  if (!a){ tabP = 'alunas'; return alunasHTML(); }
  const abas = [['dados','Dados'],['treino','Treino'],['anamnese','Anamnese'],['agenda','Agenda'],['fin','Financeiro']];
  const aba = modo.ficha || 'dados';
  const corpo = { dados: () => fichaDadosHTML(a), treino: () => treinosHTML(), anamnese: () => fichaAnamneseHTML(a),
    agenda: () => fichaAgendaHTML(a), fin: () => fichaFinHTML(a) }[aba]();
  return `
    <div class="toolbar">
      <div><button class="link" onclick="setTabP('alunas')">← Voltar para alunas</button>
        <h2 style="margin-top:4px">${esc(a.nome)}</h2></div>
      <div class="actions">${pill(a.status)}</div>
    </div>
    ${tabsHTML(abas, aba, 'setFicha')}
    <div style="margin-top:14px">${corpo}</div>`;
}
function fichaDadosHTML(a){
  const linha = (rot, val) => `<div class="campo"><span>${rot}</span><p>${val}</p></div>`;
  const nasc = a.nasc ? a.nasc.split('-').reverse().join('/') : '';
  const meta = a.meta ? `${esc(a.meta.peso)} kg até ${esc(a.meta.prazo.split('-').reverse().join('/'))}` : '';
  return `
    <div class="actions" style="margin-bottom:12px">
      <button class="btn sm" onclick="abrirCadastro(${a.id})">Editar cadastro</button>
      <button class="btn ghost sm" onclick="editarMeta(${a.id})">Meta de peso</button>
    </div>
    ${linha('E-mail de acesso', esc(a.email) || '—')}
    ${linha('Telefone', a.telefone ? `<a href="${esc(linkWhats(a))}" target="_blank" rel="noopener">${esc(a.telefone)}</a>` : '—')}
    ${linha('Data de nascimento', nasc || '—')}
    ${linha('Objetivo', esc(a.objetivo) || '—')}
    ${linha('Plano', esc(a.plano) || '—')}
    ${linha('Valor da mensalidade', brl(a.valor))}
    ${linha('Dia do vencimento', a.venc ? `Dia ${diaDoVenc(a.venc)}` : '—')}
    ${linha('Início do ciclo', a.inicioCiclo ? a.inicioCiclo.split('-').reverse().join('/') : '—')}
    ${linha('Meta de peso', meta || '—')}
    ${linha('Observações', esc(a.obs) || '—')}`;
}
function fichaAnamneseHTML(a){
  if (!a.anamnese) return `
    <p class="muted small">Esta aluna ainda não tem anamnese.</p>
    <div class="actions" style="margin-top:10px"><button class="btn sm" onclick="abrirAnamnese(${a.id})">Preencher anamnese</button></div>`;
  return `
    <p class="muted small">Preenchida em ${esc(a.anamnese.data)}</p>
    <div style="margin-top:8px">${anamneseView(a.anamnese)}</div>
    <div class="actions" style="margin-top:12px">
      <button class="btn danger sm" onclick="confirmarExcluirAnamnese(${a.id})">Excluir</button>
      <button class="btn sm" onclick="abrirAnamnese(${a.id}, true)">Editar</button>
    </div>`;
}
function fichaAgendaHTML(a){
  const aulas = db.agenda.filter(x => x.aluna === a.id);
  return `
    <div class="toolbar"><h2>Aulas de ${esc(a.nome)}</h2><div class="actions"><button class="btn sm" onclick="abrirAgenda(null, ${a.id})">Nova aula</button></div></div>
    <div class="lista">${aulas.map(x => `
      <div class="item">
        <div class="info"><strong>${esc(x.dia)} · ${esc(x.hora)}</strong></div>
        <div class="acoes">${pillAgenda(x.status)}${botoesAgenda(x)}</div>
      </div>`).join('') || '<div class="item muted">Nenhuma aula agendada para esta aluna.</div>'}</div>`;
}
function fichaFinHTML(a){
  return `
    <div class="lista"><div class="item">
      <div class="info"><strong>${brl(a.valor)} · ${esc(a.plano)}</strong>
        <span class="muted small">Vence dia ${diaDoVenc(a.venc)} (${a.status === 'Pago' ? 'quitada' : textoPrazo(diasAte(a.venc))}) · ${a.recorrente ? 'renovação automática' : 'renovação manual'}</span></div>
      <div>${pill(a.status)}</div>
    </div></div>
    <div class="actions" style="margin-top:10px">${botoesFin(a)}</div>`;
}
async function salvarInicioCiclo(){
  const a = db.alunas.find(x => x.id === db.editId);
  const valor = document.getElementById('inicioCicloInp').value || null;
  const { error } = await sb.from('alunas').update({ inicio_ciclo: valor }).eq('id', a.id);
  if (error){ toast('Não foi possível salvar o início do ciclo'); return; }
  await recarregar(); toast('Início do ciclo salvo');
}
// Grava o dia inteiro da ficha (exercícios, séries, reps e cargas).
async function salvarAlteracoesTreino(){
  const a = db.alunas.find(x => x.id === db.editId);
  const { error } = await gravarDia(a.id, diaP);
  if (error){ toast('Não foi possível salvar o treino'); console.error(error); return; }
  await recarregar(); toast('Treino salvo');
}
function treinosHTML(){
  const naFicha = tabP === 'ficha';
  const cabecalho = `<div class="toolbar"><h2>${naFicha ? 'Treino da semana' : 'Treinos'}</h2>${naFicha ? '' : `<div class="actions">${viewToggle('treinos')}</div>`}</div>`;
  if (modo.treinos === 'kanban' && !naFicha) return cabecalho + treinosKanban();
  const a = db.alunas.find(x => x.id === db.editId) || db.alunas[0];
  if (!a) return cabecalho + '<p class="muted small">Cadastre uma aluna para montar treinos.</p>';
  const lista = a.dias[diaP] || [];
  const r = contarTreinos(a);
  const diasTabs = `<div class="dias" role="group" aria-label="Dias da semana">${DIAS.map(([k,l]) =>
    `<button class="dia ${diaP===k?'on':''}" onclick="setDiaP('${k}')">${l}</button>`).join('')}</div>`;
  const semanasTabs = `<div class="dias" role="group" aria-label="Semanas do ciclo">${[1,2,3,4].map(n =>
    `<button class="dia ${semP===n?'on':''}" onclick="setSemP(${n})">Semana ${n}</button>`).join('')}</div>`;
  const linhas = lista.map((e,i) => {
    const s = e.semanas[semP-1];
    return `
      <div class="ex adm">
        <div class="nomewrap"><strong>${esc(e.nome)}</strong>${videoBtn(e)}</div>
        <input type="number" min="1" max="10" value="${s.series}" aria-label="Séries de ${esc(e.nome)}" onchange="editarSerie(${i},'series',this.value)">
        <input type="text" value="${esc(s.reps)}" aria-label="Repetições de ${esc(e.nome)}" onchange="editarSerie(${i},'reps',this.value)">
        <input type="text" value="${esc(s.carga)}" placeholder="kg" aria-label="Carga de ${esc(e.nome)} (kg)" onchange="editarSerie(${i},'carga',this.value)">
        <button class="btn danger sm" onclick="removerExercicio(${i})">Excluir</button>
      </div>`;
  }).join('');
  const ultimos = a.historico.slice(0,5).map(h => `
    <div class="item"><div class="info"><strong>${esc(h.data)} · ${esc(DIA_NOME[h.dia] || '')}</strong><span class="muted small">Semana ${h.semana} · ${h.feitos} de ${h.total} exercícios concluídos</span></div>
      <div class="acoes"><button class="btn danger sm" onclick="confirmarExcluirHistorico(${h.id})">Excluir</button></div></div>`).join('')
    || '<p class="muted small">A aluna ainda não salvou nenhum treino.</p>';
  const opcoesBib = db.biblioteca.map(it => `<option value="${it.id}">${esc(it.nome)}</option>`).join('');
  return cabecalho + `
    <div class="card-title"><h3>${esc(a.nome)}</h3><span class="muted small">Semana ${semanaAtual(a)} do ciclo</span></div>
    <div class="form" style="margin-top:0">
      ${tabP === 'ficha' ? '' : seletorAluna('trocarAluna')}
      <label class="fl">Início do ciclo<input type="date" id="inicioCicloInp" value="${esc(a.inicioCiclo)}" onchange="salvarInicioCiclo()"></label>
      <div class="actions" style="align-self:end"><button class="btn sm" type="button" onclick="salvarInicioCiclo()">Salvar início</button></div>
    </div>
    <p class="muted small" style="margin-top:8px">Treinos esta semana: ${r.semana} · neste mês: ${r.mes}.</p>
    <h3 style="margin:16px 0 4px">Dia da semana</h3>
    ${diasTabs}
    <h3>Semana do ciclo</h3>
    ${semanasTabs}
    ${lista.length ? `<div class="exh adm-h"><span>Exercício</span><span>Séries</span><span>Reps</span><span>kg</span><span></span></div>` : ''}
    ${linhas || '<p class="muted small">Nenhum exercício neste dia.</p>'}
    ${lista.length ? `<div class="actions" style="margin-top:10px"><button class="btn sm" type="button" onclick="salvarAlteracoesTreino()">Salvar alterações do treino</button></div>` : ''}
    <h3 style="margin:18px 0 4px">Adicionar exercício em ${DIA_NOME[diaP]}</h3>
    <p class="muted small">O exercício entra nas 4 semanas com os mesmos valores. Depois você ajusta cada semana acima.</p>
    <form class="form" onsubmit="addExercicio(event)">
      <label class="fl">Da biblioteca<select name="bibId" onchange="preencherExercicio(this)">
        <option value="">Digitar manualmente</option>${opcoesBib}
      </select></label>
      <label class="fl">Exercício<input name="nome" placeholder="Ex: Supino reto" required></label>
      <label class="fl">Séries<input name="series" type="number" min="1" max="10" placeholder="0" required></label>
      <label class="fl">Repetições<input name="reps" placeholder="Ex: 10-12" required></label>
      <label class="fl">Carga (kg)<input name="carga" placeholder="0"></label>
      <div class="form-actions"><button class="btn sm" type="submit">Adicionar</button></div>
    </form>
    <h3 style="margin:18px 0 6px">Histórico recente</h3>
    <div class="lista">${ultimos}</div>
    ${bibliotecaHTML()}`;
}
function treinosKanban(){
  const semana = inicioSemana();
  const comFicha = a => totalExercicios(a) > 0;
  const feitoNaSemana = a => a.historico.some(h => parseBR(h.data) >= semana);
  const colunas = [
    ['Sem ficha', a => !comFicha(a)],
    ['Com ficha', a => comFicha(a) && !feitoNaSemana(a)],
    ['Treinou nesta semana', a => comFicha(a) && feitoNaSemana(a)]
  ];
  return `<div class="kanban">${colunas.map(([titulo, filtro]) => {
    const itens = db.alunas.filter(filtro);
    return `<div class="kcol"><div class="kcol-h"><span>${titulo}</span><span class="kcount">${itens.length}</span></div>
      ${itens.map(a => `
        <div class="kcard"><strong>${esc(a.nome)}</strong>
          <span class="muted small">${totalExercicios(a)} exercícios na ficha</span>
          <div class="acoes"><button class="btn ghost sm" onclick="abrirTreinosDe(${a.id})">Abrir ficha</button></div>
        </div>`).join('') || '<p class="kvazio">Ninguém nesta coluna.</p>'}
    </div>`;
  }).join('')}</div>`;
}
function confirmarExcluirHistorico(id){
  confirmar('Excluir este treino do histórico da aluna?', 'Excluir', async () => {
    const { error } = await sb.from('treino_historico').delete().eq('id', id);
    if (error){ toast('Não foi possível excluir o treino'); return; }
    await recarregar(); toast('Treino excluído');
  });
}
function preencherExercicio(sel){
  const it = db.biblioteca.find(x => x.id === Number(sel.value));
  if (it) sel.form.nome.value = it.nome;
}
// Séries, reps e cargas são gravadas assim que o campo perde o foco (e também pelo botão).
async function editarSerie(i, campo, v){
  const a = db.alunas.find(x => x.id === db.editId);
  const s = a.dias[diaP][i].semanas[semP-1];
  s[campo] = campo === 'series' ? Number(v) : v;
  const { error } = await gravarDia(a.id, diaP);
  if (error){ toast('Não foi possível salvar a alteração'); console.error(error); return; }
  toast('Salvo');
}
async function addExercicio(ev){
  ev.preventDefault();
  const a = db.alunas.find(x => x.id === db.editId);
  const f = new FormData(ev.target);
  const ex = novoExercicio(String(f.get('nome')).trim(), f.get('series'), f.get('reps'), f.get('carga') || '');
  if (f.get('bibId')) ex.bibId = Number(f.get('bibId'));
  a.dias[diaP].push(ex);
  const { error } = await gravarDia(a.id, diaP);
  if (error){ toast('Não foi possível adicionar o exercício'); console.error(error); return; }
  await recarregar(); toast('Exercício adicionado');
}
async function removerExercicio(i){
  const a = db.alunas.find(x => x.id === db.editId);
  a.dias[diaP].splice(i,1);
  const { error } = await gravarDia(a.id, diaP);
  if (error){ toast('Não foi possível excluir o exercício'); console.error(error); return; }
  await recarregar(); toast('Exercício excluído');
}

/* --- Biblioteca de exercícios (dentro de Treinos) --- */
function bibliotecaHTML(){
  const cards = db.biblioteca.map(it => {
    const tipo = it.temVideo ? 'Vídeo MP4' : (it.youtube ? 'YouTube' : 'Sem vídeo');
    return `
      <div class="kcard">
        <strong>${esc(it.nome)}</strong>
        <span class="muted small">${esc(it.grupo)} · ${tipo}</span>
        ${it.descricao ? `<p class="small">${esc(it.descricao)}</p>` : ''}
        <div class="acoes">
          ${(it.temVideo || it.youtube) ? `<button class="btn ghost sm" onclick="verVideo(${it.id})">Ver vídeo</button>` : ''}
          <button class="btn ghost sm" onclick="abrirEditarBiblio(${it.id})">Editar</button>
          <button class="btn danger sm" onclick="confirmarExcluirBiblio(${it.id})">Excluir</button>
        </div>
      </div>`;
  }).join('');
  return `
    <h3 style="margin:22px 0 4px">Biblioteca de exercícios e vídeos</h3>
    <p class="muted small">Cadastre cada exercício uma vez, com vídeo. Depois, é só escolher na ficha de treino.</p>
    <div class="bib">${cards || '<p class="muted small" style="grid-column:1/-1">Nenhum exercício cadastrado ainda.</p>'}</div>
    <h3 style="margin:18px 0 4px">Cadastrar exercício</h3>
    <form class="form" onsubmit="addBiblioteca(event)">
      <label class="fl">Nome<input name="nome" placeholder="Ex: Supino reto" required></label>
      <label class="fl">Grupo<select name="grupo">${GRUPOS.map(g => `<option>${g}</option>`).join('')}</select></label>
      <label class="fl full">Link do YouTube (opcional)<input name="youtube" type="url" placeholder="https://www.youtube.com/..."></label>
      <label class="fl full">Vídeo MP4 (opcional, até 50 MB)<input name="video" type="file" accept="video/mp4,.mp4"></label>
      <label class="fl full">Descrição (opcional)<textarea name="descricao" placeholder="Como executar, dicas de postura"></textarea></label>
      <div class="form-actions"><button class="btn sm" type="submit">Salvar exercício</button></div>
    </form>`;
}
async function addBiblioteca(ev){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const file = ev.target.querySelector('input[type=file]').files[0];
  const youtube = String(f.get('youtube') || '').trim();
  if (youtube && !/youtube\.com|youtu\.be/i.test(youtube)){ toast('Informe um link do YouTube'); return; }
  if (file && !(/\.mp4$/i.test(file.name) || file.type === 'video/mp4')){ toast('Envie um arquivo MP4'); return; }
  if (file && file.size > 50 * 1024 * 1024){ toast('Vídeo muito grande (máximo de 50 MB)'); return; }
  const { data: linha, error } = await sb.from('biblioteca').insert({
    nome: String(f.get('nome')).trim(), grupo: f.get('grupo'), youtube, descricao: String(f.get('descricao') || '').trim()
  }).select('id').single();
  if (error){ toast('Não foi possível salvar o exercício'); console.error(error); return; }
  if (file){
    const r = await uploadBiblioteca(linha.id, file);
    if (r.error){ toast('Exercício salvo, mas o vídeo não foi enviado. Tente de novo.'); console.error(r.error); }
  }
  ev.target.reset();
  await recarregar();
  toast('Exercício adicionado à biblioteca');
}
function abrirEditarBiblio(id){
  const it = db.biblioteca.find(x => x.id === id);
  openModal(`
    <h3>Editar exercício</h3>
    <form class="form" onsubmit="salvarEditarBiblio(event, ${id})">
      <label class="fl">Nome<input name="nome" required value="${esc(it.nome)}"></label>
      <label class="fl">Grupo<select name="grupo">${GRUPOS.map(g => `<option ${g === it.grupo ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label class="fl full">Link do YouTube<input name="youtube" type="url" value="${esc(it.youtube)}"></label>
      <label class="fl full">Descrição<textarea name="descricao">${esc(it.descricao)}</textarea></label>
      <div class="form-actions">
        <button class="btn ghost sm" type="button" onclick="closeModal()">Cancelar</button>
        <button class="btn sm" type="submit">Salvar</button>
      </div>
    </form>`);
}
async function salvarEditarBiblio(ev, id){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const youtube = String(f.get('youtube') || '').trim();
  if (youtube && !/youtube\.com|youtu\.be/i.test(youtube)){ toast('Informe um link do YouTube'); return; }
  const { error } = await sb.from('biblioteca').update({ nome: String(f.get('nome')).trim(), grupo: f.get('grupo'), youtube, descricao: String(f.get('descricao') || '').trim() }).eq('id', id);
  if (error){ toast('Não foi possível salvar o exercício'); return; }
  closeModal(); await recarregar(); toast('Exercício atualizado');
}
function confirmarExcluirBiblio(id){
  const it = db.biblioteca.find(x => x.id === id);
  confirmar(`Excluir ${it.nome} da biblioteca? Ele também sai das fichas.`, 'Excluir', () => excluirBiblio(id));
}
async function excluirBiblio(id){
  const it = db.biblioteca.find(x => x.id === id);
  await sb.from('treino_exercicios').update({ bib_id: null }).eq('bib_id', id);
  const { error } = await sb.from('biblioteca').delete().eq('id', id);
  if (error){ toast('Não foi possível excluir o exercício'); return; }
  if (it && it.caminho) await sb.storage.from('videos').remove([it.caminho]);
  await recarregar(); toast('Exercício excluído');
}

/* --- Evolução do personal (edita medidas e fotos) --- */
function evoPersonalHTML(){
  const a = db.alunas.find(x => x.id === db.editId) || db.alunas[0];
  if (!a) return '<p class="muted small">Cadastre uma aluna para acompanhar a evolução.</p>';
  return `<div class="form" style="margin-top:0">${seletorAluna('trocarAluna')}</div>${evoHTML(a, true)}`;
}
function dadosMedidas(f){
  const num = k => { const v = f.get(k); return v === '' || v == null ? null : Number(v); };
  return { data: String(f.get('data')).trim(), peso: num('peso'), cintura: num('cintura'), quadril: num('quadril'), braco: num('braco'), coxa: num('coxa'), peito: num('peito') };
}
async function addEvo(ev){
  ev.preventDefault();
  const alunaId = Number(ev.target.dataset.aluna);
  const { error } = await gravarMedida(alunaId, null, dadosMedidas(new FormData(ev.target)));
  if (error){ toast('Não foi possível registrar as medidas'); console.error(error); return; }
  await recarregar(); toast('Medidas registradas');
}
function medidaPorId(id){
  for (const a of db.alunas){ const x = a.evo.find(m => m.id === id); if (x) return { a, x }; }
  return null;
}
function abrirEditarEvo(id){
  const { a, x } = medidaPorId(id);
  openModal(`
    <h3>Editar medidas · ${esc(a.nome)}</h3>
    <form class="form" onsubmit="salvarEditarEvo(event, ${id})">
      <label class="fl">Data<input name="data" required maxlength="5" value="${esc(x.data)}"></label>
      ${MEDIDAS.map(([k,l,u]) => `<label class="fl">${l} (${u})<input name="${k}" type="number" step="0.1" value="${x[k] ?? ''}"></label>`).join('')}
      <div class="form-actions">
        <button class="btn ghost sm" type="button" onclick="closeModal()">Cancelar</button>
        <button class="btn sm" type="submit">Salvar</button>
      </div>
    </form>`);
}
async function salvarEditarEvo(ev, id){
  ev.preventDefault();
  const { error } = await gravarMedida(null, id, dadosMedidas(new FormData(ev.target)));
  if (error){ toast('Não foi possível salvar as medidas'); return; }
  closeModal(); await recarregar(); toast('Medidas atualizadas');
}
function excluirEvo(id){
  confirmar('Excluir este registro de medidas?', 'Excluir', async () => {
    const { error } = await sb.from('medidas').delete().eq('id', id);
    if (error){ toast('Não foi possível excluir o registro'); return; }
    await recarregar(); toast('Registro excluído');
  });
}
// Reduz a foto no navegador antes de enviar (máximo de 600 px).
function reduzirImagem(file, max){
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? res(b) : rej(new Error('sem_imagem')), 'image/jpeg', 0.75);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('imagem_invalida')); };
    img.src = url;
  });
}
async function addFoto(ev){
  ev.preventDefault();
  const file = ev.target.querySelector('input[type=file]').files[0];
  if (!file) return;
  const alunaId = Number(ev.target.dataset.aluna);
  try {
    const blob = await reduzirImagem(file, 600);
    const { error } = await uploadFoto(alunaId, blob);
    if (error) throw error;
  } catch(err){ console.error(err); toast('Não foi possível enviar a foto'); return; }
  ev.target.reset();
  await recarregar(); toast('Foto adicionada');
}
function removerFoto(id){
  confirmar('Excluir esta foto de progresso?', 'Excluir', async () => {
    let caminho = null;
    for (const a of db.alunas){ const f = a.fotos.find(x => x.id === id); if (f) caminho = f.caminho; }
    const { error } = await sb.from('fotos').delete().eq('id', id);
    if (error){ toast('Não foi possível excluir a foto'); return; }
    if (caminho) await sb.storage.from('fotos').remove([caminho]);
    await recarregar(); toast('Foto excluída');
  });
}

/* --- Mensagens do personal (conversa com a aluna) --- */
function mensagensPersonalHTML(){
  const alternar = `<div class="seg" role="group" aria-label="Exibir mensagens">
    <button class="${modo.msgs==='conversa'?'on':''}" onclick="setModoMsgs('conversa')">Conversa</button>
    <button class="${modo.msgs==='historico'?'on':''}" onclick="setModoMsgs('historico')">Histórico</button></div>`;
  if (modo.msgs === 'historico'){
    return `
      <p class="eyebrow">Comunicação</p>
      <div class="card-title"><h2>Histórico de mensagens</h2>${alternar}</div>
      ${historicoMsgsHTML()}`;
  }
  const a = db.alunas.find(x => x.id === db.editId) || db.alunas[0];
  if (!a) return '<p class="muted small">Cadastre uma aluna para enviar mensagens.</p>';
  return `
    <p class="eyebrow">Comunicação</p>
    <div class="card-title"><h2>Mensagens</h2><div class="actions">${a.telefone ? `<a class="btn wpp sm" href="${esc(linkWhats(a))}" target="_blank" rel="noopener">Abrir WhatsApp</a>` : ''}${alternar}</div></div>
    <div class="form" style="margin-top:0">${seletorAluna('trocarAluna')}</div>
    <form class="stack" onsubmit="addMensagem(event)">
      <textarea name="texto" placeholder="Escreva uma orientação ou um aviso para a aluna" required maxlength="500" aria-label="Mensagem"></textarea>
      <div class="actions"><button class="btn sm" type="submit">Enviar mensagem</button></div>
    </form>
    ${listaMensagens(a, true)}`;
}
function setModoMsgs(v){ modo.msgs = v; renderPersonal(); }
function setHistAluna(v){ modo.histAluna = v; renderPersonal(); }
function historicoMsgsHTML(){
  const filtro = modo.histAluna;
  const opcoes = `<option value="todas" ${filtro === 'todas' ? 'selected' : ''}>Todas as alunas</option>` +
    db.alunas.map(x => `<option value="${x.id}" ${String(x.id) === String(filtro) ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
  const lista = db.historicoMsgs
    .filter(h => filtro === 'todas' || String(h.alunaId) === String(filtro))
    .slice().reverse();
  const itens = lista.map(h => `
    <div class="msg ${h.de === 'aluna' ? 'da-aluna' : ''}">
      <div class="card-title" style="margin:0"><small class="muted">${esc(nomeAluna(h.alunaId))} · ${h.de === 'aluna' ? 'Aluna' : 'Personal'} · ${esc(h.data)} às ${esc(h.hora)}</small></div>
      <p>${esc(h.texto)}</p>
    </div>`).join('');
  return `
    <label class="fl" style="margin-top:12px">Aluna<select onchange="setHistAluna(this.value)">${opcoes}</select></label>
    <p class="muted small" style="margin-top:10px">${lista.length} ${lista.length === 1 ? 'mensagem' : 'mensagens'} registradas.</p>
    <div style="margin-top:8px">${itens || '<p class="muted small">Nenhuma mensagem registrada ainda.</p>'}</div>`;
}
async function addMensagem(ev){
  ev.preventDefault();
  const a = db.alunas.find(x => x.id === db.editId);
  const texto = String(new FormData(ev.target).get('texto')).trim();
  if (!texto) return;
  const { error } = await sb.from('mensagens').insert({ aluna_id: a.id, de: 'personal', texto });
  if (error){ toast('Não foi possível enviar a mensagem'); return; }
  notify('aluna:' + a.id, 'Nova mensagem do seu personal: ' + (texto.length > 70 ? texto.slice(0,70) + '…' : texto));
  await recarregar(); toast('Mensagem enviada à aluna');
}
// Não apaga: a mensagem sai da conversa, mas continua no histórico.
function excluirMensagem(id){
  confirmar('Excluir esta mensagem da conversa? Ela continua no histórico.', 'Excluir', async () => {
    const { error } = await sb.from('mensagens').update({ oculta_conversa: true }).eq('id', id);
    if (error){ toast('Não foi possível excluir a mensagem'); return; }
    await recarregar(); toast('Mensagem excluída da conversa');
  });
}

/* --- Agenda do personal (lista e kanban) --- */
function agendaPersonalHTML(){
  const cabecalho = `
    <div class="toolbar"><h2>Agenda</h2>
      <div class="actions">${viewToggle('agenda')}<button class="btn sm" onclick="abrirAgenda()">Nova aula</button></div>
    </div>`;
  if (modo.agenda === 'kanban'){
    const colunas = ['Pendente','Confirmada','Cancelada'];
    return cabecalho + `<div class="kanban">${colunas.map(st => {
      const itens = db.agenda.filter(x => x.status === st);
      return `<div class="kcol"><div class="kcol-h"><span>${st}</span><span class="kcount">${itens.length}</span></div>
        ${itens.map(x => cardAgenda(x)).join('') || '<p class="kvazio">Nenhuma aula.</p>'}
      </div>`;
    }).join('')}</div>`;
  }
  return cabecalho + `<div class="lista">${db.agenda.map(x => `
    <div class="item">
      <div class="info"><strong>${esc(x.dia)} · ${esc(x.hora)}</strong><span class="muted small">${esc(nomeAluna(x.aluna))}</span></div>
      <div class="acoes">${pillAgenda(x.status)}${botoesAgenda(x)}</div>
    </div>`).join('') || '<div class="item muted">Nenhuma aula agendada.</div>'}</div>`;
}
function botoesAgenda(x){
  return `${x.status !== 'Confirmada' ? `<button class="btn sm" onclick="setAgenda(${x.id},'Confirmada')">Confirmar</button>` : ''}
    ${x.status !== 'Cancelada' ? `<button class="btn ghost sm" onclick="setAgenda(${x.id},'Cancelada')">Cancelar</button>` : ''}
    <button class="btn ghost sm" onclick="abrirAgenda(${x.id})">Editar</button>
    <button class="btn danger sm" onclick="confirmarExcluirAgenda(${x.id})">Excluir</button>`;
}
function cardAgenda(x){
  return `<div class="kcard"><strong>${esc(x.dia)} · ${esc(x.hora)}</strong><span class="muted small">${esc(nomeAluna(x.aluna))}</span>
    <div class="acoes">${botoesAgenda(x)}</div></div>`;
}
function abrirAgenda(id, alunaPre){
  const x = id ? db.agenda.find(y => y.id === id) : null;
  const opcoes = db.alunas.map(a => `<option value="${a.id}" ${(x ? x.aluna : alunaPre) === a.id ? 'selected' : ''}>${esc(a.nome)}</option>`).join('');
  openModal(`
    <h3>${x ? 'Editar aula' : 'Nova aula'}</h3>
    <form class="form" onsubmit="salvarAgenda(event, ${x ? x.id : 'null'})">
      <label class="fl">Dia<input name="dia" placeholder="Ex: Ter 01/12" required value="${x ? esc(x.dia) : ''}"></label>
      <label class="fl">Horário<input name="hora" type="time" required value="${x ? esc(x.hora) : ''}"></label>
      <label class="fl full">Aluna<select name="aluna">${opcoes}</select></label>
      <div class="form-actions">
        <button class="btn ghost sm" type="button" onclick="closeModal()">Cancelar</button>
        <button class="btn sm" type="submit">Salvar</button>
      </div>
    </form>`);
}
async function salvarAgenda(ev, id){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const dados = { dia: String(f.get('dia')).trim(), hora: f.get('hora'), aluna_id: Number(f.get('aluna')) };
  const r = id
    ? await sb.from('agenda').update(dados).eq('id', id)
    : await sb.from('agenda').insert({ ...dados, status: 'Pendente' });
  if (r.error){ toast('Não foi possível salvar a aula'); console.error(r.error); return; }
  closeModal(); await recarregar();
  toast(id ? 'Aula atualizada' : 'Horário agendado');
}
function confirmarExcluirAgenda(id){
  confirmar('Excluir esta aula da agenda?', 'Excluir', async () => {
    const { error } = await sb.from('agenda').delete().eq('id', id);
    if (error){ toast('Não foi possível excluir a aula'); return; }
    await recarregar(); toast('Aula excluída');
  });
}
async function setAgenda(id, status){
  const x = db.agenda.find(y => y.id === id);
  if (!x) return;
  const { error } = await sb.from('agenda').update({ status }).eq('id', id);
  if (error){ toast('Não foi possível atualizar a aula'); return; }
  notify('aluna:' + x.aluna, `Sua aula de ${x.dia} às ${x.hora} foi ${status === 'Confirmada' ? 'confirmada' : 'cancelada'} pelo personal.`);
  await recarregar();
  toast(status === 'Confirmada' ? 'Aula confirmada' : 'Aula cancelada');
}

/* --- Financeiro (lista e kanban) --- */
async function toggleRecorrente(id){
  const a = db.alunas.find(x => x.id === id);
  const { error } = await sb.from('alunas').update({ recorrente: !a.recorrente }).eq('id', id);
  if (error){ toast('Não foi possível alterar a mensalidade automática'); return; }
  await recarregar();
  toast(!a.recorrente ? 'Mensalidade automática ativada' : 'Mensalidade automática desativada');
}
function botoesFin(a){
  return `<button class="btn ghost sm" onclick="toggleRecorrente(${a.id})">Automática: ${a.recorrente ? 'sim' : 'não'}</button>
    <button class="btn ghost sm" onclick="abrirCadastro(${a.id})">Editar</button>
    ${a.status === 'Pago' ? '' : `<button class="btn sm" onclick="marcarPago(${a.id})">Marcar pago</button>
    <button class="btn ghost sm" onclick="lembrete(${a.id})">Lembrete</button>`}`;
}
function finHTML(){
  const total = db.alunas.reduce((s,a) => s + a.valor, 0);
  const recebido = db.alunas.filter(a => a.status === 'Pago').reduce((s,a) => s + a.valor, 0);
  const cabecalho = `<div class="toolbar"><h2>Mensalidades</h2><div class="actions">${viewToggle('fin')}</div></div>`;
  let corpo;
  if (modo.fin === 'kanban'){
    const colunas = [['Pendente', a => a.status === 'Pendente'], ['Atrasado', a => a.status === 'Atrasado'], ['Pago', a => a.status === 'Pago']];
    corpo = `<div class="kanban">${colunas.map(([titulo, filtro]) => {
      const itens = db.alunas.filter(filtro);
      return `<div class="kcol"><div class="kcol-h"><span>${titulo}</span><span class="kcount">${itens.length}</span></div>
        ${itens.map(a => `<div class="kcard"><strong>${esc(a.nome)}</strong>
          <span class="muted small">${brl(a.valor)} · vence dia ${diaDoVenc(a.venc)}</span>
          <div class="acoes">${botoesFin(a)}</div></div>`).join('') || '<p class="kvazio">Nenhuma mensalidade.</p>'}
      </div>`;
    }).join('')}</div>`;
  } else {
    corpo = `<div class="lista">${db.alunas.map(a => `
      <div class="item">
        <div class="info"><strong>${esc(a.nome)}</strong>
          <span class="muted small">Vence dia ${diaDoVenc(a.venc)} (${a.status === 'Pago' ? 'quitada' : textoPrazo(diasAte(a.venc))}) · ${brl(a.valor)}</span>
          <div style="margin-top:4px">${pill(a.status)}</div></div>
        <div class="acoes">${botoesFin(a)}</div>
      </div>`).join('') || '<div class="item muted">Nenhuma aluna cadastrada.</div>'}</div>`;
  }
  return `${cabecalho}
    <div class="kpis" style="margin-bottom:12px">
      <div class="kpi"><span>Recebido</span><strong>${brl(recebido)}</strong></div>
      <div class="kpi"><span>Previsto</span><strong>${brl(total)}</strong></div>
    </div>
    ${corpo}`;
}
async function marcarPago(id){
  const a = db.alunas.find(x => x.id === id);
  registrarPagamento(a);
  const { error } = await sb.from('alunas').update({ status: a.status, venc: a.venc }).eq('id', id);
  if (error){ toast('Não foi possível registrar o pagamento'); return; }
  notify('aluna:' + a.id, 'Sua mensalidade foi registrada como paga. Obrigada!');
  await recarregar(); toast(`Pagamento de ${a.nome} registrado`);
}
function lembrete(id){
  const a = db.alunas.find(x => x.id === id);
  notify('aluna:' + a.id, `Lembrete: sua mensalidade de ${brl(a.valor)} vence ${textoPrazo(diasAte(a.venc))}.`);
  toast(`Lembrete enviado para ${a.nome}`);
}

/* --- Relatório mensal (para imprimir) --- */
function setMesRel(v){ mesRel = v; renderPersonal(); }
function relatorioHTML(){
  const a = db.alunas.find(x => x.id === db.editId) || db.alunas[0];
  if (!a) return '<p class="muted small">Cadastre uma aluna para gerar o relatório.</p>';
  const [ano, mes] = mesRel.split('-').map(Number);
  const treinos = treinosDoMes(a, ano, mes);
  const confirmadas = db.agenda.filter(x => x.aluna === a.id && x.status === 'Confirmada').length;
  const evolucao = a.evo.length > 1
    ? MEDIDAS.filter(([k]) => variacao(a.evo, k) != null).map(([k,l,u]) => `<tr><td>${l}</td><td class="num">${fmtVar(variacao(a.evo,k))} ${u}</td></tr>`).join('')
    : '';
  const meta = a.meta ? `${a.meta.peso} kg até ${a.meta.prazo.split('-').reverse().join('/')}` : 'Sem meta definida';
  const nomesMes = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  return `
    <div class="form" style="margin-top:0">
      ${seletorAluna('trocarAluna')}
      <label class="fl">Mês<input type="month" value="${mesRel}" onchange="setMesRel(this.value)"></label>
    </div>
    <div class="actions" style="margin:12px 0 0"><button class="btn sm" onclick="window.print()">Imprimir ou salvar PDF</button></div>
    <p class="muted small" style="margin-top:6px">Ou use Ctrl+P (Cmd+P) no computador. Só o relatório é impresso.</p>
    <div id="relatorio">
      <div class="cab">
        <img src="logo.png" alt="Márcio Chagas Personal Trainer">
        <div style="text-align:right">
          <h2 style="margin:0">Relatório mensal</h2>
          <p class="muted small">${esc(nomesMes[mes-1])} de ${ano}</p>
        </div>
      </div>
      <div class="rel-sec"><h3>Aluna</h3><p><strong>${esc(a.nome)}</strong> · Plano ${esc(a.plano)}</p></div>
      <div class="rel-sec"><h3>Treinos</h3><p>Treinos concluídos no mês: <strong>${treinos}</strong></p><p>Aulas confirmadas: <strong>${confirmadas}</strong></p></div>
      <div class="rel-sec"><h3>Evolução desde o início</h3>
        ${evolucao ? `<table class="tbl"><tbody>${evolucao}</tbody></table>` : '<p class="muted small">Registre pelo menos duas medidas para ver a evolução.</p>'}
      </div>
      <div class="rel-sec"><h3>Meta</h3><p>${esc(meta)}</p></div>
      <div class="rel-sec"><h3>Mensalidade</h3><p>${brl(a.valor)} · vencimento dia ${diaDoVenc(a.venc)} · ${esc(a.status)}${a.recorrente ? ' · automática' : ''}</p></div>
    </div>`;
}

iniciar();
