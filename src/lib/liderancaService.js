// src/lib/liderancaService.js
// Camada de dados + regras puras do módulo Liderança (Ficha Técnica, Indicador, PDI,
// Revisão trimestral e Encaminhamentos). A SEGURANÇA mora no banco (RLS + funções lid_*,
// migrações 352–354): aqui só se monta a interface. Datas sempre no fuso local (Brasil).
import { supabase } from './supabase'

/* ───────── constantes de domínio ───────── */
export const DEGRAUS = ['Auxiliar', 'Assistente', 'Analista', 'Analista sênior', 'Líder do setor']
export const NIVEIS = { 1: 'Não sabe fazer', 2: 'Faz com ajuda', 3: 'Faz sozinho com qualidade', 4: 'Ensina outros' }
export const PESOS = { entrega: 0.4, qualidade: 0.3, postura: 0.3 }
export const FAIXAS = {
  sem_nota: { label: 'Sem nota', cor: 'gray' },
  fraco:    { label: 'Fraco',    cor: 'red' },
  medio:    { label: 'Médio',    cor: 'amber' },
  otimo:    { label: 'Ótimo',    cor: 'green' },
}
export const PAPEIS = { direcao: 'Direção', lider_lideres: 'Líder dos líderes', lider_setor: 'Líder do setor' }
export const TIPOS_ENC = {
  treinamento: 'Treinamento', realocacao: 'Realocação', advertencia: 'Advertência', desligamento: 'Proposta de desligamento',
}
export const STATUS_ENC = {
  solicitado: { label: 'Aguardando decisão', cor: 'amber' },
  aprovado: { label: 'Aprovado', cor: 'green' },
  recusado: { label: 'Recusado', cor: 'red' },
  encaminhado_dp: { label: 'Enviado ao DP', cor: 'green' },
  cancelado: { label: 'Cancelado', cor: 'gray' },
}
export const PDI_STATUS = { nao_iniciado: 'Não iniciado', em_andamento: 'Em andamento', concluido: 'Concluído' }
export const PDI_DIAG = { nao_pode: 'Não pode (falta treino, ferramenta ou clareza)', nao_quer: 'Não quer (atitude)' }
export const PDI_ORIGEM = { lacuna: 'Lacuna da Ficha Técnica', indicador: 'Indicador de Performance', outro: 'Outro' }
export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/* ───────── datas (fuso local) ───────── */
const p2 = n => String(n).padStart(2, '0')
export const hojeISO = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
export const mesISO = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-01`
export const triDe = (iso) => { const [y, m] = String(iso).slice(0, 7).split('-'); return `${y}-T${Math.ceil(+m / 3)}` }
export const triAtual = () => triDe(hojeISO())
export const triTxt = (t) => { if (!t) return '—'; const [y, q] = t.split('-T'); return `${q}º tri/${y}` }
export const mesTxt = (iso) => { if (!iso) return '—'; const [y, m] = String(iso).slice(0, 7).split('-'); return `${MESES[+m - 1]}/${y}` }
export const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—')
export const dataHoraBR = (iso) => {
  if (!iso) return '—'; const d = new Date(iso); if (isNaN(d)) return '—'
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}
export const somarDias = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return hojeISO(d) }
export const fx = (n) => (n == null ? '—' : Number(n).toFixed(1).replace('.', ','))

/* ───────── regras puras (espelham o banco; o banco é quem manda) ───────── */
export const faixaDe = (nota) => (nota == null ? 'sem_nota' : nota < 5 ? 'fraco' : nota < 7 ? 'medio' : 'otimo')

/** Indicador = 0,4×Entrega + 0,3×Qualidade + 0,3×Postura. Retorna null se faltar dado. */
export function calcIndicador({ previstas, no_prazo, retrabalho, postura }) {
  const pv = Number(previstas), pz = Number(no_prazo), rt = Number(retrabalho), po = Number(postura)
  if (!(pv > 0) || [pz, rt, po].some(v => Number.isNaN(v)) || no_prazo === '' || retrabalho === '' || postura === '') return null
  const entrega = Math.min(10, (pz * 10) / pv)
  const qualidade = Math.max(0, 10 - rt)
  const post = Math.min(10, Math.max(0, po))
  const nota = Math.round((entrega * PESOS.entrega + qualidade * PESOS.qualidade + post * PESOS.postura) * 10) / 10
  return { entrega, qualidade, postura: post, nota }
}
export const exigeEvidencia = (postura) => postura !== '' && (Number(postura) < 5 || Number(postura) > 9)

export const temLacuna = (h) => h.exigido != null && h.atual != null && h.atual < h.exigido

export function sugestaoPdi(h) {
  const grande = (h.exigido ?? 0) - (h.atual ?? 0) >= 2
  return {
    competencia_id: h.competencia_id,
    origem: 'lacuna',
    diagnostico: 'nao_pode',
    acao: `${grande ? 'Treinamento prático' : 'Executar acompanhado pelo analista sênior'} em ${h.atividade}, com revisão do líder por 60 dias`,
    como_medir: `Fazer ${h.atividade} sozinho, com qualidade e sem retrabalho`,
    prazo: somarDias(hojeISO(), 60),
  }
}

/* ───────── infra ───────── */
function ok({ data, error }) {
  if (error) {
    const e = new Error(traduzir(error)); e.code = error.code; e.original = error; throw e
  }
  return data
}
function traduzir(error) {
  const m = error.message || ''
  if (error.code === '42501' || /row-level security|permission denied/i.test(m)) return m.includes('Sem permissão') || m.includes('Somente') || m.includes('Quem solicitou') ? m : 'Você não tem permissão para esta ação.'
  if (error.code === '23514' || error.code === 'P0001') return m.replace(/^.*?ERROR:\s*/, '')
  if (/lid_ind_evid_chk/.test(m)) return 'Postura abaixo de 5 ou acima de 9 exige evidência escrita.'
  if (/lid_ind_prazo_chk/.test(m)) return 'Entregas no prazo não pode passar das previstas.'
  if (/justificativa_check/.test(m)) return 'A justificativa precisa ter pelo menos 30 caracteres.'
  if (error.code === '23505') return 'Este registro já existe.'
  return m || 'Não foi possível concluir. Tente de novo.'
}

/* ───────── leitura ───────── */
export const getAcesso = async () => ok(await supabase.rpc('lid_meu_acesso'))
export const listarEquipe = async () => ok(await supabase.rpc('lid_equipe'))

export async function nomesDeUsuarios(ids) {
  const u = [...new Set((ids || []).filter(Boolean))]
  if (!u.length) return {}
  const rows = ok(await supabase.rpc('lid_nomes', { p_ids: u })) || []
  return Object.fromEntries(rows.map(r => [r.id, r.nome]))
}

/** Tudo que a ficha de UMA pessoa precisa, em paralelo. */
export async function carregarColaborador(id) {
  const [resumo, ficha, itens, indicadores, pdi, revisoes, auto, enc] = await Promise.all([
    supabase.rpc('lid_colaborador_resumo', { p_colab: id }),
    supabase.from('lid_fichas').select('*').eq('colaborador_id', id).maybeSingle(),
    supabase.from('lid_v_ficha').select('*').eq('colaborador_id', id).order('grupo').order('ordem'),
    supabase.from('lid_indicadores').select('*').eq('colaborador_id', id).order('mes', { ascending: false }),
    supabase.from('lid_pdi').select('*').eq('colaborador_id', id).order('prazo'),
    supabase.from('lid_revisoes').select('*').eq('colaborador_id', id).order('tri', { ascending: false }),
    supabase.from('lid_autoavaliacoes').select('*').eq('colaborador_id', id).eq('ciclo', triAtual()),
    supabase.from('lid_encaminhamentos').select('*').eq('colaborador_id', id).order('solicitado_em', { ascending: false }),
  ])
  const r = ok(resumo)?.[0] || null
  const d = {
    resumo: r, ficha: ok(ficha), itens: ok(itens) || [], indicadores: ok(indicadores) || [], pdi: ok(pdi) || [],
    revisoes: ok(revisoes) || [], autoavaliacoes: ok(auto) || [],
    // encaminhamentos: o próprio colaborador não os enxerga (RLS devolve vazio)
    encaminhamentos: enc.error ? [] : enc.data || [],
  }
  d.nomes = await nomesDeUsuarios([
    d.ficha?.avaliador_id, d.ficha?.atualizado_por, ...d.revisoes.map(x => x.criado_por), ...d.revisoes.map(x => x.avaliador_id),
    ...d.encaminhamentos.flatMap(x => [x.solicitado_por, x.decidido_por]), ...d.indicadores.map(x => x.atualizado_por),
  ])
  return d
}

/* ───────── escrita: ficha ───────── */
export const abrirFicha = async (colab, degrau = null) =>
  ok(await supabase.rpc('lid_carregar_ficha', { p_colab: colab, p_degrau: degrau }))

export async function salvarNivel({ colaborador_id, competencia_id, nivel_atual, obs }) {
  return ok(await supabase.from('lid_avaliacoes').upsert(
    { colaborador_id, competencia_id, nivel_atual: nivel_atual || null, obs: obs?.trim() || null },
    { onConflict: 'colaborador_id,competencia_id' }))
}
export const salvarFichaCampos = async (colab, campos) =>
  ok(await supabase.from('lid_fichas').update(campos).eq('colaborador_id', colab))

/* ───────── competências extras (além da cartilha): por cargo ou só uma pessoa ───────── */
export const criarExtra = async ({ colaborador_id, atividade, escopo, nivel }) =>
  ok(await supabase.rpc('lid_extra_criar', { p_colab: colaborador_id, p_atividade: atividade, p_escopo: escopo, p_nivel: nivel }))
export const atualizarExtra = async ({ competencia_id, atividade, nivel }) =>
  ok(await supabase.rpc('lid_extra_atualizar', { p_comp: competencia_id, p_atividade: atividade, p_nivel: nivel }))
export const removerExtra = async (competencia_id) =>
  ok(await supabase.rpc('lid_extra_remover', { p_comp: competencia_id }))

/* ───────── escrita: indicador ───────── */
export async function salvarIndicador({ colaborador_id, mes, previstas, no_prazo, retrabalho, postura, evidencia }) {
  return ok(await supabase.from('lid_indicadores').upsert({
    colaborador_id, mes, previstas: +previstas, no_prazo: +no_prazo, retrabalho: +retrabalho, postura: +postura,
    evidencia: evidencia?.trim() || null,
  }, { onConflict: 'colaborador_id,mes' }))
}

/* ───────── escrita: PDI ───────── */
export async function salvarPdi(p) {
  const corpo = {
    colaborador_id: p.colaborador_id, competencia_id: p.competencia_id || null, origem: p.origem || 'lacuna',
    diagnostico: p.diagnostico || null, acao: p.acao.trim(), como_medir: p.como_medir?.trim() || null,
    responsavel: p.responsavel?.trim() || null, prazo: p.prazo, status: p.status || 'nao_iniciado',
  }
  return p.id
    ? ok(await supabase.from('lid_pdi').update(corpo).eq('id', p.id))
    : ok(await supabase.from('lid_pdi').insert(corpo))
}
export const excluirPdi = async (id) => ok(await supabase.from('lid_pdi').delete().eq('id', id))

/* ───────── revisão trimestral ───────── */
export const fecharRevisao = async (colab) => ok(await supabase.rpc('lid_fechar_revisao', { p_colab: colab }))

/* ───────── autoavaliação (o colaborador, só o ciclo vigente) ───────── */
export async function salvarAutoavaliacao({ colaborador_id, competencia_id, nivel, obs }) {
  return ok(await supabase.from('lid_autoavaliacoes').upsert(
    { colaborador_id, competencia_id, ciclo: triAtual(), nivel, obs: obs?.trim() || null },
    { onConflict: 'colaborador_id,competencia_id,ciclo' }))
}

/* ───────── encaminhamentos ───────── */
export async function listarEncaminhamentos() {
  const rows = ok(await supabase.from('lid_encaminhamentos').select('*').order('solicitado_em', { ascending: false })) || []
  const ids = [...new Set(rows.map(r => r.colaborador_id))]
  const cols = ids.length ? ok(await supabase.from('colaboradores').select('id,nome').in('id', ids)) || [] : []
  const nomesCol = Object.fromEntries(cols.map(c => [c.id, c.nome]))
  const nomes = await nomesDeUsuarios(rows.flatMap(r => [r.solicitado_por, r.decidido_por]))
  return { rows, nomesCol, nomes }
}
export async function solicitarEncaminhamento({ colaborador_id, tipo, justificativa, revisao_id }) {
  return ok(await supabase.from('lid_encaminhamentos').insert({
    colaborador_id, tipo, justificativa: justificativa.trim(), revisao_id: revisao_id || null,
  }))
}
export async function mudarStatusEncaminhamento(id, status, decisao_obs = null) {
  return ok(await supabase.from('lid_encaminhamentos').update({ status, decisao_obs }).eq('id', id))
}

/* ───────── auditoria (nível global) ───────── */
export async function listarAuditoria({ limite = 300 } = {}) {
  const rows = ok(await supabase.from('lid_auditoria').select('*').order('id', { ascending: false }).limit(limite)) || []
  const comp = ok(await supabase.from('lid_competencias').select('id,atividade')) || []
  const cols = [...new Set(rows.map(r => r.colaborador_id).filter(Boolean))]
  const colabs = cols.length ? ok(await supabase.from('colaboradores').select('id,nome').in('id', cols)) || [] : []
  return {
    rows,
    nomes: await nomesDeUsuarios(rows.map(r => r.user_id)),
    competencias: Object.fromEntries(comp.map(c => [c.id, c.atividade])),
    colabs: Object.fromEntries(colabs.map(c => [c.id, c.nome])),
  }
}

const ROTULO_TABELA = {
  lid_fichas: 'Ficha', lid_avaliacoes: 'Nível', lid_autoavaliacoes: 'Autoavaliação', lid_indicadores: 'Indicador',
  lid_pdi: 'PDI', lid_revisoes: 'Revisão', lid_encaminhamentos: 'Encaminhamento', lid_papeis: 'Papéis',
  lid_competencias: 'Matriz', lid_exigencias: 'Matriz', lid_cargo_degrau: 'Cargo→degrau',
}
const IGNORAR = new Set(['atualizado_em', 'atualizado_por', 'criado_em', 'criado_por', 'snapshot', 'nota'])

/** Resume uma linha de auditoria em português: "Contas a pagar: 2 → 3", "PDI criado: …" etc. */
export function resumirAuditoria(r, competencias = {}) {
  const t = ROTULO_TABELA[r.tabela] || r.tabela
  const a = r.antes || {}, d = r.depois || {}
  const acao = r.acao === 'INSERT' ? 'criado' : r.acao === 'DELETE' ? 'excluído' : 'alterado'
  const comp = competencias[d.competencia_id ?? a.competencia_id]
  if (r.tabela === 'lid_avaliacoes') {
    return `${comp || 'Competência'}: ${a.nivel_atual ?? '—'} → ${d.nivel_atual ?? '—'}`
  }
  if (r.tabela === 'lid_autoavaliacoes') return `${comp || 'Competência'}: autoavaliação ${d.nivel ?? '—'} (${d.ciclo})`
  if (r.tabela === 'lid_indicadores') {
    const x = d.mes ? d : a
    return `${mesTxt(x.mes)}: nota ${fx(d.nota)}${r.acao === 'UPDATE' ? ` (antes ${fx(a.nota)})` : ''}`
  }
  if (r.tabela === 'lid_pdi') return `${t} ${acao}: ${(d.acao || a.acao || '').slice(0, 90)}${d.status ? ` [${PDI_STATUS[d.status] || d.status}]` : ''}`
  if (r.tabela === 'lid_revisoes') return `Revisão ${triTxt(d.tri || a.tri)} ${acao === 'criado' ? 'fechada' : acao}: ${d.lacunas ?? 0} lacuna(s), média ${fx(d.nota_media)}`
  if (r.tabela === 'lid_encaminhamentos') {
    return `${TIPOS_ENC[d.tipo || a.tipo] || ''} — ${STATUS_ENC[d.status]?.label || d.status || acao}`
  }
  if (r.tabela === 'lid_papeis') return `${PAPEIS[d.papel || a.papel] || ''} ${acao}${d.ate ? ` (até ${dataBR(d.ate)})` : ''}`
  const campos = Object.keys(d).filter(k => !IGNORAR.has(k) && JSON.stringify(d[k]) !== JSON.stringify(a[k]))
  return `${t} ${acao}${campos.length && r.acao === 'UPDATE' ? `: ${campos.join(', ')}` : ''}`
}
export const rotuloTabela = (t) => ROTULO_TABELA[t] || t

/* ───────── papéis (Direção) ───────── */
export async function listarPapeis() {
  const rows = ok(await supabase.from('lid_papeis').select('*').order('desde', { ascending: false })) || []
  const setores = ok(await supabase.from('setores').select('id,nome').order('nome')) || []
  const nomes = await nomesDeUsuarios(rows.map(r => r.user_id))
  return { rows, setores, nomes }
}
export const candidatosPapel = async () => ok(await supabase.rpc('lid_usuarios_candidatos')) || []
export const criarPapel = async ({ user_id, papel, setor_id }) =>
  ok(await supabase.from('lid_papeis').insert({ user_id, papel, setor_id: papel === 'lider_setor' ? setor_id : null }))
export const encerrarPapel = async (id) => ok(await supabase.from('lid_papeis').update({ ate: hojeISO() }).eq('id', id))

/* ───────── papéis a partir da ficha do colaborador (People) ───────── */
export const usuariosParaVincular = async () => ok(await supabase.rpc('lid_usuarios_para_vincular')) || []
export const vincularUsuario = async (colabId, userId) =>
  ok(await supabase.rpc('lid_vincular_usuario', { p_colab: colabId, p_user: userId || null }))
export async function papeisDoColaborador(colabId) {
  const col = ok(await supabase.from('colaboradores').select('id,nome,user_id,setor_id').eq('id', colabId).maybeSingle())
  if (!col) return null
  const [papeis, setores] = await Promise.all([
    col.user_id ? supabase.from('lid_papeis').select('*').eq('user_id', col.user_id).order('desde', { ascending: false }) : { data: [] },
    supabase.from('setores').select('id,nome').order('nome'),
  ])
  return { col, papeis: ok(papeis) || [], setores: ok(setores) || [] }
}