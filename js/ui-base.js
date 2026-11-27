/* ============ CONSTANTES ============ */
const DIAS = [['seg','Seg'],['ter','Ter'],['qua','Qua'],['qui','Qui'],['sex','Sex'],['sab','Sáb'],['dom','Dom']];
const DIA_NOME = { seg:'Segunda', ter:'Terça', qua:'Quarta', qui:'Quinta', sex:'Sexta', sab:'Sábado', dom:'Domingo' };
const DIA_HOJE = ['dom','seg','ter','qua','qui','sex','sab'][new Date().getDay()];
const GRUPOS = ['Pernas','Glúteos','Costas','Peito','Ombros','Braços','Abdômen','Cardio','Outros'];
const MEDIDAS = [['peso','Peso','kg'],['cintura','Cintura','cm'],['quadril','Quadril','cm'],['braco','Braço','cm'],['coxa','Coxa','cm'],['peito','Peito','cm']];
const OBJETIVOS = ['Emagrecimento','Hipertrofia','Condicionamento','Saúde e bem-estar','Reabilitação','Outro'];
const ATIVIDADE = ['Sedentária','Leve (1 a 2x por semana)','Moderada (3 a 4x por semana)','Intensa (5 ou mais por semana)'];
const PLANOS = ['Mensal','Trimestral','Semestral','Anual'];
const MIN_PCT = 60;                                  // percentual mínimo de exercícios para salvar o treino
const LINK_INFINITEPAY = 'https://www.infinitepay.io';

/* ============ MODELO DE DADOS ============ */
function novoExercicio(nome, series, reps, carga){
  return { nome, feito:false, semanas:[0,1,2,3].map(() => ({ series:Number(series), reps:String(reps), carga:String(carga ?? '') })) };
}
function diasVazios(){ return { seg:[], ter:[], qua:[], qui:[], sex:[], sab:[], dom:[] }; }

/* ============ ESTADO DE TELA ============ */
let tabA = 'treino';
let diaA = DIA_HOJE;
let tabP = 'visao';
let diaP = 'seg';
let semP = 1;
let mesRel = new Date().toISOString().slice(0,7);
let modo = { alunas:'lista', agenda:'lista', fin:'lista', treinos:'lista', msgs:'conversa', histAluna:'todas' };
let acaoConfirmada = null;

/* ============ UTILIDADES ============ */
function esc(s){ return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function brl(v){ return Number(v || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}); }
function hojeBR(){ return new Date().toLocaleDateString('pt-BR'); }
function parseBR(s){ const [d,m,y] = String(s).split('/').map(Number); return new Date(y, m-1, d); }
function parseVenc(v){
  const p = String(v).split('/').map(Number);
  return new Date(p[2] || new Date().getFullYear(), p[1]-1, p[0]);
}
// Mensalidade: a tela mostra só o dia do mês. A data completa (dd/mm/aaaa) fica guardada para cálculos.
function diaDoVenc(v){ return Number(String(v || '').split('/')[0]) || ''; }
function proximoVenc(dia){
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  let y = hoje.getFullYear(), m = hoje.getMonth();
  const dataNoMes = (ano, mes) => new Date(ano, mes, Math.min(dia, new Date(ano, mes + 1, 0).getDate()));
  if (dataNoMes(y, m) < hoje){ m++; if (m > 11){ m = 0; y++; } }
  const d = dataNoMes(y, m);
  return String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0') + '/' + d.getFullYear();
}
function diasAte(v){
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  return Math.round((parseVenc(v) - hoje) / 864e5);
}
function proxMes(v){
  const p = v.split('/').map(Number);
  let d = p[0], m = p[1] + 1, y = p[2] || new Date().getFullYear();
  if (m > 12){ m = 1; y++; }
  d = Math.min(d, new Date(y, m, 0).getDate());
  return String(d).padStart(2,'0') + '/' + String(m).padStart(2,'0') + '/' + y;
}
function textoPrazo(n){
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  if (n < 0) return 'há ' + Math.abs(n) + ' dias';
  return 'em ' + n + ' dias';
}
function inicioSemana(){
  const h = new Date(); h.setHours(0,0,0,0);
  h.setDate(h.getDate() - ((h.getDay() + 6) % 7));
  return h;
}
function semanaAtual(a){
  if (!a.inicioCiclo) return 1;
  const [y,m,d] = a.inicioCiclo.split('-').map(Number);
  const ini = new Date(y, m-1, d);
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const semanas = Math.floor((hoje - ini) / 864e5 / 7);
  if (semanas < 0) return 1;
  return (semanas % 4) + 1;
}
function rotuloCiclo(a){
  return a.inicioCiclo ? 'ciclo iniciado em ' + a.inicioCiclo.split('-').reverse().join('/') : 'ciclo sem data de início';
}
function contarTreinos(a){
  const hoje = new Date(), ini = inicioSemana();
  let semana = 0, mes = 0;
  a.historico.forEach(h => {
    const dt = parseBR(h.data);
    if (dt >= ini) semana++;
    if (dt.getMonth() === hoje.getMonth() && dt.getFullYear() === hoje.getFullYear()) mes++;
  });
  return { semana, mes };
}
function treinosDoMes(a, ano, mes){
  return a.historico.filter(h => { const d = parseBR(h.data); return d.getFullYear() === ano && d.getMonth() + 1 === mes; }).length;
}
function variacao(evo, k){
  const vals = evo.filter(x => x[k] != null && x[k] !== '');
  if (vals.length < 2) return null;
  return Number(vals[vals.length-1][k]) - Number(vals[0][k]);
}
function fmtVar(v){ return v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(1); }
function totalExercicios(a){ return Object.values(a.dias).reduce((s,l) => s + l.length, 0); }
function linkWhats(a){
  let n = String(a.telefone || '').replace(/\D/g, '');
  if (n.length <= 11) n = '55' + n;
  const primeiro = a.nome.split(' ')[0];
  return 'https://wa.me/' + n + '?text=' + encodeURIComponent(`Oi, ${primeiro}! Tudo bem?`);
}
function alunaAtual(){ return db.alunas.find(a => a.id === db.sessao); }
function nomeAluna(id){ const a = db.alunas.find(x => x.id === Number(id)); return a ? a.nome : '—'; }
function pill(status){
  const cls = status === 'Pago' ? 'ok' : status === 'Atrasado' ? 'atr' : status === 'Pendente' ? 'warn' : 'neutral';
  return `<span class="pill ${cls}">${esc(status)}</span>`;
}
function pillAgenda(status){
  const cls = status === 'Confirmada' ? 'ok' : status === 'Cancelada' ? 'atr' : 'warn';
  return `<span class="pill ${cls}">${esc(status)}</span>`;
}
function toast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3000);
}
function openModal(html){
  document.getElementById('box').innerHTML = `<button type="button" class="modal-x" aria-label="Fechar" onclick="closeModal()">×</button>${html}`;
  document.getElementById('modal').hidden = false;
}
function closeModal(){ acaoConfirmada = null; document.getElementById('box').innerHTML = ''; document.getElementById('modal').hidden = true; }
function confirmar(texto, rotulo, fn){
  acaoConfirmada = fn;
  openModal(`<h3>Confirmar</h3><p class="muted">${esc(texto)}</p>
    <div class="actions" style="margin-top:14px"><button class="btn ghost sm" onclick="closeModal()">Cancelar</button>
    <button class="btn sm danger" onclick="executarConfirmada()">${esc(rotulo)}</button></div>`);
}
function executarConfirmada(){ const f = acaoConfirmada; closeModal(); if (f) f(); }
/* Mantém a posição do menu de abas e da página ao trocar de aba (o conteúdo é redesenhado). */
function comRolagem(idView, desenhar){
  const view = document.getElementById(idView);
  const tabsAntes = view && view.querySelector('.tabs');
  const x = tabsAntes ? tabsAntes.scrollLeft : 0;
  const y = window.scrollY;
  desenhar();
  const tabsDepois = view && view.querySelector('.tabs');
  if (tabsDepois){
    tabsDepois.style.scrollBehavior = 'auto';
    tabsDepois.scrollLeft = x;
    tabsDepois.style.scrollBehavior = '';
  }
  window.scrollTo({ top: y, behavior: 'instant' });
}
function tabsHTML(itens, atual, fn){
  return `<div class="tabs-wrap">
    <button class="tab-arrow" aria-label="Rolar o menu para a esquerda" onclick="rolarTabs(this,-1)">‹</button>
    <nav class="tabs" aria-label="Seções">${itens.map(([k,l]) =>
      `<button class="${atual===k?'on':''}" onclick="${fn}('${k}')">${l}</button>`).join('')}</nav>
    <button class="tab-arrow" aria-label="Rolar o menu para a direita" onclick="rolarTabs(this,1)">›</button>
  </div>`;
}
function rolarTabs(btn, dir){
  btn.parentElement.querySelector('.tabs').scrollBy({ left: dir * 160, behavior: 'smooth' });
}
function viewToggle(chave){
  return `<div class="seg" role="group" aria-label="Forma de exibir">
    <button class="${modo[chave]==='lista'?'on':''}" onclick="setModo('${chave}','lista')">Lista</button>
    <button class="${modo[chave]==='kanban'?'on':''}" onclick="setModo('${chave}','kanban')">Kanban</button></div>`;
}
function setModo(chave, v){ modo[chave] = v; renderPersonal(); }
function pctFeitos(lista){
  const total = lista.length, feitos = lista.filter(e => e.feito).length;
  return { total, feitos, pct: total ? Math.round(feitos / total * 100) : 0 };
}
// Mesma regra que o banco usa: pelo menos 60% dos exercícios marcados.
function podeSalvarTreino(lista){
  const total = lista.length, feitos = lista.filter(e => e.feito).length;
  return total > 0 && feitos * 100 >= MIN_PCT * total;
}
function seletorAluna(fn){
  const opcoes = db.alunas.map(x => `<option value="${x.id}" ${x.id === db.editId ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
  return `<label class="fl" style="flex:1 1 200px">Aluna<select onchange="${fn}(this.value)">${opcoes}</select></label>`;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); fecharNotif(); } });
document.addEventListener('click', e => { if (!e.target.closest('.sino-wrap')) fecharNotif(); });

/* ============ STATUS E MENSALIDADE ============ */
function atualizarStatus(a){
  if (a.status === 'Pago') return false;
  const novo = diasAte(a.venc) < 0 ? 'Atrasado' : 'Pendente';
  if (a.status !== novo){ a.status = novo; return true; }
  return false;
}
function registrarPagamento(a){
  if (a.recorrente){
    let v = proxMes(a.venc);
    let limite = 0;
    while (diasAte(v) < 0 && limite++ < 24) v = proxMes(v);
    a.venc = v;
    a.status = 'Pendente';
  } else {
    a.status = 'Pago';
  }
}

/* ============ NOTIFICAÇÕES (só dentro dos painéis) ============ */
// Cada endereço abre uma parte do app: o endereço com "personal" abre só o painel do personal;
// os demais abrem só a área da aluna (o painel do personal não aparece para elas).
const SITE = /personal/i.test(location.hostname) ? 'personal' : 'aluna';
// Nome, ícone e título do app mudam conforme o endereço (aluna ou personal).
(function identidadeDoApp(){
  const p = SITE === 'personal';
  document.title = p ? 'Painel do personal · Márcio Chagas' : 'Aluna · Márcio Chagas';
  const ajustar = (sel, attr, val) => { const el = document.querySelector(sel); if (el) el.setAttribute(attr, val); };
  ajustar('link[rel="manifest"]', 'href', p ? 'manifest-personal.json' : 'manifest.json');
  ajustar('link[rel="apple-touch-icon"]', 'href', p ? 'icon-personal-180.png' : 'icon-180.png');
  ajustar('meta[name="apple-mobile-web-app-title"]', 'content', p ? 'Painel' : 'Aluna');
})();
function areaAtual(){
  if (SITE === 'personal') return 'personal';
  const h = location.hash.replace('#','');
  return h === 'aluna' ? 'aluna' : 'inicio';
}
function papelAtual(){
  if (areaAtual() === 'personal') return 'personal';
  return db.sessao ? 'aluna:' + db.sessao : 'aluna';
}
function logadoNaArea(){
  const area = areaAtual();
  if (area === 'personal') return db.sessaoPersonal;
  if (area === 'aluna') return !!alunaAtual();
  return false;
}
// Grava o aviso no banco. Quem recebe vê no sino do próprio painel.
function notify(para, texto){
  const alunaId = para === 'personal' ? db.sessao : Number(String(para).split(':')[1]);
  gravarAviso(para === 'personal' ? 'personal' : 'aluna', alunaId, texto);
}
function notifsDoPapel(){ const p = papelAtual(); return db.notif.filter(n => n.para === p); }
function renderBell(){
  const sino = document.getElementById('sino');
  const visivel = logadoNaArea();
  sino.hidden = !visivel;
  if (!visivel){ fecharNotif(); return; }
  const n = notifsDoPapel().length;
  const b = document.getElementById('badge');
  b.textContent = n > 9 ? '9+' : n;
  b.hidden = n === 0;
  if (!document.getElementById('notif').hidden) renderNotif();
}
function renderNotif(){
  const lista = notifsDoPapel();
  document.getElementById('notif').innerHTML = `
    <div class="card-title" style="margin-bottom:6px">
      <h3>Notificações</h3>
      ${lista.length ? '<button class="link" onclick="limparNotif()">Marcar como lidas</button>' : ''}
    </div>
    ${lista.length
      ? lista.slice(0,30).map(n => `<div class="n">${esc(n.texto)}<br><small>${esc(n.hora)}</small></div>`).join('')
      : '<p class="muted small">Nenhuma notificação nova.</p>'}`;
}
function toggleNotif(){
  if (!logadoNaArea()) return;
  const el = document.getElementById('notif');
  el.hidden = !el.hidden;
  document.getElementById('sino').setAttribute('aria-expanded', String(!el.hidden));
  renderBell();
}
function fecharNotif(){
  const el = document.getElementById('notif');
  if (el && !el.hidden){ el.hidden = true; document.getElementById('sino').setAttribute('aria-expanded','false'); }
}
async function limparNotif(){
  const p = papelAtual();
  const ids = db.notif.filter(n => n.para === p).map(n => n.id);
  if (ids.length){
    const { error } = await sb.from('notificacoes').update({ lida: true }).in('id', ids);
    if (error){ toast('Não foi possível marcar as notificações'); return; }
  }
  db.notif = db.notif.filter(n => n.para !== p);
  renderBell();
}

/* ============ ROTEAMENTO ============ */
function route(){
  const area = areaAtual();
  document.getElementById('view-inicio').hidden = area !== 'inicio';
  document.getElementById('view-aluna').hidden = area !== 'aluna';
  document.getElementById('view-personal').hidden = area !== 'personal';
  fecharNotif();
  render();
}
window.addEventListener('hashchange', route);
function render(){
  renderInicio(); renderAluna(); renderPersonal(); renderBell();
}

/* --- Página inicial: escolha entre aluna e personal --- */
function renderInicio(){
  document.getElementById('view-inicio').innerHTML = `
    <div class="inicio">
      <img src="logo.png" alt="Márcio Chagas Personal Trainer" class="inicio-logo">
      <p class="eyebrow">Bem-vinda</p>
      <h1>Seu treino, sua evolução</h1>
      <p class="muted">Acompanhe treinos, medidas, aulas e mensalidades em um só lugar.</p>
      <div class="escolhas">
        <a class="card escolha" href="#aluna">
          <strong>Sou aluna</strong>
          <span class="muted small">Veja seus treinos, medidas, aulas e mensagens.</span>
          <span class="btn sm">Entrar</span>
        </a>
      </div>
    </div>`;
}

/* =====================================================
   PAINEL DA ALUNA
   Ela só edita: marcar exercícios e salvar o treino, enviar mensagens e pagar.
   O resto é somente leitura.
   ===================================================== */
function setTabA(t){ tabA = t; renderAluna(); }

function renderLogin(){
  document.getElementById('view-aluna').innerHTML = `
    <div class="card login">
      <img src="logo.png" alt="Márcio Chagas Personal Trainer">
      <p class="eyebrow">Acesso da aluna</p>
      <h2>Entrar</h2>
      <p class="muted small">Use o e-mail e a senha que o seu personal cadastrou para você.</p>
      <form class="stack" onsubmit="entrar(event)">
        <label>E-mail<input name="email" type="email" required autocomplete="username"></label>
        <label>Senha<input name="senha" type="password" required autocomplete="current-password"></label>
        <p class="erro" id="erro" role="alert"></p>
        <button class="btn block" type="submit">Entrar</button>
      </form>
      <p style="margin-top:12px"><a class="link" href="#inicio">Voltar ao início</a></p>
    </div>`;
}
async function entrar(ev){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = ev.target.querySelector('button[type=submit]');
  botao.disabled = true;
  try {
    await entrarComSenha(String(f.get('email')).trim().toLowerCase(), String(f.get('senha')), 'aluna');
    if (!db.sessao){ document.getElementById('erro').textContent = 'Sua conta ainda não está ligada a um cadastro. Fale com o seu personal.'; return; }
    tabA = 'treino'; diaA = DIA_HOJE; render();
  } catch(err){
    document.getElementById('erro').textContent = err.message || 'Não foi possível entrar.';
  } finally { botao.disabled = false; }
}
async function sair(){ await encerrarSessao(); render(); toast('Você saiu da sua conta'); }

function renderAluna(){ comRolagem('view-aluna', renderAlunaBase); }
function renderAlunaBase(){
  const el = document.getElementById('view-aluna');
  if (!alunaAtual()){ renderLogin(); return; }
  const a = alunaAtual();
  const tabs = [['treino','Treino'],['historico','Histórico'],['agenda','Agenda'],['evo','Evolução'],['msgs','Mensagens'],['pag','Pagamento']];
  const conteudo = { treino: treinoHTML, historico: historicoHTML, agenda: agendaAlunaHTML,
    evo: a => evoHTML(a, false), msgs: mensagensHTML, pag: pagHTML }[tabA](a);

  el.innerHTML = `
    <div class="panel-top">
      <div><p class="eyebrow">Painel da aluna</p><h1>Olá, ${esc(a.nome.split(' ')[0])}</h1></div>
      <div class="acoes-topo">${botaoAvisosHTML()}<button class="btn ghost sm" onclick="sair()">Sair</button></div>
    </div>
    ${lembreteHTML(a)}
    ${tabsHTML(tabs, tabA, 'setTabA')}
    <div class="card">${conteudo}</div>`;
}

function lembreteHTML(a){
  if (a.status === 'Pago') return '';
  const d = diasAte(a.venc);
  if (d < 0) return `<div class="alerta atr">Sua mensalidade de ${brl(a.valor)} está em atraso há ${Math.abs(d) === 1 ? '1 dia' : Math.abs(d) + ' dias'}. Pague pela aba Pagamento.</div>`;
  if (d <= 7) return `<div class="alerta">Sua mensalidade de ${brl(a.valor)} vence ${textoPrazo(d)}. Você pode pagar pela aba Pagamento.</div>`;
  return '';
}

/* --- Vídeos de exercício --- */
function videoBtn(e){
  if (!e.bibId) return '';
  const it = db.biblioteca.find(x => x.id === e.bibId);
  if (!it || !(it.temVideo || it.youtube)) return '';
  return `<button class="link" onclick="verVideo(${it.id})">▶ Ver execução</button>`;
}
async function verVideo(id){
  const it = db.biblioteca.find(x => x.id === id);
  if (!it) return;
  const linkYT = it.youtube ? `<p style="margin-top:10px"><a class="btn" href="${esc(it.youtube)}" target="_blank" rel="noopener">Assistir no YouTube</a></p>` : '';
  if (it.temVideo){
    const { data, error } = await sb.storage.from('videos').createSignedUrl(it.caminho, 3600);
    if (error || !data){ toast('Não foi possível abrir o vídeo agora'); return; }
    openModal(`<h3>${esc(it.nome)}</h3><video controls playsinline src="${esc(data.signedUrl)}"></video>${linkYT}
      <div class="actions" style="margin-top:12px"><button class="btn ghost sm" onclick="closeModal()">Fechar</button></div>`);
  } else {
    openModal(`<h3>${esc(it.nome)}</h3><p class="muted">Este exercício tem um vídeo no YouTube, que abre em outra aba.</p>${linkYT}
      <div class="actions" style="margin-top:12px"><button class="btn ghost sm" onclick="closeModal()">Fechar</button></div>`);
  }
}

/* ============ INÍCIO ============ */
async function iniciar(){
  if (!location.hash) location.hash = '#inicio';
  try { await iniciarSessao(); }
  catch(err){ console.error(err); toast('Não foi possível conectar ao servidor. Verifique sua internet.'); }
  ouvirTempoReal();
  route();
}
