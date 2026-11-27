/* =====================================================
   DADOS: conexão com o Supabase, carregamento e gravação.
   A regra de acesso fica no banco (RLS). A aluna só recebe os próprios dados.
   ===================================================== */
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

function novoEstado(){
  return { papel: null, sessao: null, sessaoPersonal: false, editId: null,
    notif: [], biblioteca: [], alunas: [], agenda: [], historicoMsgs: [] };
}
let db = novoEstado();

/* ---------- datas ---------- */
const pad2 = n => String(n).padStart(2, '0');
// Data sem hora (yyyy-mm-dd) é lida como data local, para não mudar o dia.
function dataLocal(s){ return new Date(String(s).length > 10 ? s : s + 'T00:00:00'); }
function fmtDataBR(s){ const d = dataLocal(s); return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear(); }
function fmtDM(s){ const d = dataLocal(s); return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1); }
function fmtHM(s){ const d = new Date(s); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function hojeISO(){ const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

/* ---------- leitura ---------- */
function mapMensagem(m){
  return { id: m.id, de: m.de, data: fmtDM(m.criado_em), hora: fmtHM(m.criado_em), texto: m.texto, oculta: m.oculta_conversa };
}

async function carregarTudo(){
  const q = await Promise.all([
    sb.from('alunas').select('*').order('nome'),
    sb.from('treino_exercicios').select('*').order('ordem').order('id'),
    sb.from('treino_historico').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false }),
    sb.from('medidas').select('*').order('criado_em'),
    sb.from('fotos').select('*').order('criado_em'),
    sb.from('mensagens').select('*').order('criado_em'),
    sb.from('agenda').select('*').order('criado_em'),
    sb.from('notificacoes').select('*').eq('lida', false).order('criado_em', { ascending: false }).limit(30),
    sb.from('biblioteca').select('*').order('nome')
  ]);
  const erro = q.find(r => r.error);
  if (erro) throw erro.error;
  const [al, tr, hi, me, fo, ms, ag, nt, bi] = q.map(r => r.data || []);

  // Links das fotos (bucket privado)
  const urls = {};
  if (fo.length){
    const { data } = await sb.storage.from('fotos').createSignedUrls(fo.map(f => f.caminho), 3600);
    (data || []).forEach(u => { if (u.signedUrl) urls[u.path] = u.signedUrl; });
  }

  db.biblioteca = bi.map(x => ({ id: x.id, nome: x.nome, grupo: x.grupo, youtube: x.youtube || '',
    descricao: x.descricao || '', temVideo: !!x.video_caminho, caminho: x.video_caminho }));

  db.alunas = al.map(a => {
    const dias = { seg:[], ter:[], qua:[], qui:[], sex:[], sab:[], dom:[] };
    tr.filter(t => t.aluna_id === a.id).forEach(t =>
      dias[t.dia].push({ id: t.id, nome: t.nome, bibId: t.bib_id, feito: t.feito, semanas: t.semanas }));
    return {
      id: a.id, userId: a.user_id, nome: a.nome, email: a.email, telefone: a.telefone || '',
      nasc: a.nasc || '', objetivo: a.objetivo || '', obs: a.obs || '', plano: a.plano,
      valor: Number(a.valor), venc: a.venc || '', status: a.status, inicioCiclo: a.inicio_ciclo || '',
      recorrente: a.recorrente, anamnese: a.anamnese, meta: a.meta, dias,
      evo: me.filter(m => m.aluna_id === a.id).map(m => ({ id: m.id, ...m.dados })),
      historico: hi.filter(h => h.aluna_id === a.id).map(h => ({ id: h.id, data: fmtDataBR(h.data), dia: h.dia,
        semana: h.semana, feitos: h.feitos, total: h.total, itens: h.itens || [] })),
      mensagens: ms.filter(m => m.aluna_id === a.id && !m.oculta_conversa).map(mapMensagem),
      fotos: fo.filter(f => f.aluna_id === a.id).map(f => ({ id: f.id, caminho: f.caminho, data: fmtDM(f.data), src: urls[f.caminho] || '' }))
    };
  });

  db.historicoMsgs = ms.map(m => ({ alunaId: m.aluna_id, ...mapMensagem(m) }));
  db.agenda = ag.map(x => ({ id: x.id, dia: x.dia, hora: String(x.hora).slice(0, 5), aluna: x.aluna_id, status: x.status, pedido: null }));
  db.notif = nt.map(n => ({ id: n.id, para: n.para === 'personal' ? 'personal' : 'aluna:' + n.aluna_id,
    texto: n.texto, hora: fmtHM(n.criado_em), lida: n.lida }));

  if (db.papel === 'personal'){
    db.sessaoPersonal = true;
    if (!db.alunas.some(a => a.id === db.editId)) db.editId = db.alunas[0] ? db.alunas[0].id : null;
    await sincronizarStatus();
  } else {
    db.sessao = db.alunas[0] ? db.alunas[0].id : null;
  }
}

// Mensalidade vencida vira "Atrasado" no banco, para a aluna e o personal verem o mesmo.
async function sincronizarStatus(){
  for (const a of db.alunas){
    if (atualizarStatus(a)) await sb.from('alunas').update({ status: a.status }).eq('id', a.id);
  }
}

/* ---------- acesso ---------- */
async function buscarPapel(userId){
  const { data, error } = await sb.from('profiles').select('papel').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data ? data.papel : null;
}
async function entrarComSenha(email, senha, papelEsperado){
  const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error('E-mail ou senha incorretos.');
  const papel = await buscarPapel(data.user.id);
  if (papel !== papelEsperado){
    await sb.auth.signOut();
    throw new Error(papelEsperado === 'personal' ? 'Esta conta não é do painel do personal.' : 'Esta conta não é de uma aluna.');
  }
  db.papel = papel;
  await carregarTudo();
}
async function iniciarSessao(){
  const { data } = await sb.auth.getSession();
  if (!data.session) return false;
  const papel = await buscarPapel(data.session.user.id);
  if (!papel) return false;
  db.papel = papel;
  await carregarTudo();
  return true;
}
async function encerrarSessao(){
  await sb.auth.signOut();
  db = novoEstado();
}

/* ---------- gravações ---------- */
// Cada função devolve { error } para a tela mostrar o aviso certo.
async function gravarDia(alunaId, dia){
  const lista = db.alunas.find(a => a.id === alunaId).dias[dia];
  const { data: existentes, error: e1 } = await sb.from('treino_exercicios').select('id').eq('aluna_id', alunaId).eq('dia', dia);
  if (e1) return { error: e1 };
  const manter = lista.map(e => e.id).filter(Boolean);
  const remover = (existentes || []).map(x => x.id).filter(id => !manter.includes(id));
  if (remover.length){
    const { error } = await sb.from('treino_exercicios').delete().in('id', remover);
    if (error) return { error };
  }
  for (const [i, e] of lista.entries()){
    const linha = { aluna_id: alunaId, dia, ordem: i, nome: e.nome, bib_id: e.bibId || null, semanas: e.semanas };
    const r = e.id
      ? await sb.from('treino_exercicios').update(linha).eq('id', e.id)
      : await sb.from('treino_exercicios').insert(linha).select('id').single();
    if (r.error) return { error: r.error };
    if (!e.id) e.id = r.data.id;
  }
  return {};
}

async function gravarMedida(alunaId, id, dados){
  if (id) return sb.from('medidas').update({ dados }).eq('id', id);
  return sb.from('medidas').insert({ aluna_id: alunaId, data: hojeISO(), dados });
}

async function uploadBiblioteca(linhaId, file){
  const caminho = linhaId + '/' + Date.now() + '.mp4';
  const { error } = await sb.storage.from('videos').upload(caminho, file, { contentType: 'video/mp4' });
  if (error) return { error };
  const r = await sb.from('biblioteca').update({ video_caminho: caminho }).eq('id', linhaId);
  return { error: r.error };
}

async function uploadFoto(alunaId, blob){
  const caminho = alunaId + '/' + Date.now() + '.jpg';
  const { error } = await sb.storage.from('fotos').upload(caminho, blob, { contentType: 'image/jpeg' });
  if (error) return { error };
  return sb.from('fotos').insert({ aluna_id: alunaId, caminho });
}

async function gravarAviso(para, alunaId, texto){
  const { error } = await sb.from('notificacoes').insert({ para: para === 'personal' ? 'personal' : 'aluna', aluna_id: alunaId, texto });
  if (error) console.error(error);
}

/* ---------- tempo real ---------- */
let recargaAgendada = null;
function ouvirTempoReal(){
  sb.channel('painel')
    .on('postgres_changes', { event: '*', schema: 'public' }, p => {
      if (p.table === 'notificacoes' && p.eventType === 'INSERT' && p.new && !p.new.lida){
        const para = p.new.para === 'personal' ? 'personal' : 'aluna:' + p.new.aluna_id;
        if (para === papelAtual()) toast(p.new.texto);
      }
      clearTimeout(recargaAgendada);
      recargaAgendada = setTimeout(recarregar, 400);
    })
    .subscribe();
}
async function recarregar(){
  try { await carregarTudo(); }
  catch(err){ console.error(err); toast('Não foi possível atualizar os dados. Verifique sua conexão.'); }
  render();
}
