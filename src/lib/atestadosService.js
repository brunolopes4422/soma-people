// src/lib/atestadosService.js — atestados médicos no DP (tabela atestados_medicos, já existente)
import { supabase } from './supabase'
import { parseISO, toISO, somarDias, hojeISO } from './feriasService'

const falha = (error, msg) => { if (error) throw new Error(`${msg}: ${error.message}`) }

export async function carregarAtestados() {
  const [at, col, fer] = await Promise.all([
    supabase.from('atestados_medicos')
      .select('id,colaborador_id,data_inicio,data_fim,dias,hora_inicio,hora_fim,cid,motivo,observacoes,criado_por,criado_em')
      .order('data_inicio', { ascending: false }).limit(5000),
    supabase.from('colaboradores').select('id,nome,departamento,status').order('nome').limit(2000),
    supabase.from('ferias').select('id,colaborador_id,data_inicio,data_fim').limit(10000),
  ])
  falha(at.error, 'Erro ao carregar atestados'); falha(col.error, 'Erro ao carregar colaboradores'); falha(fer.error, 'Erro ao carregar férias')
  return { atestados: at.data ?? [], colaboradores: col.data ?? [], ferias: fer.data ?? [] }
}

const montar = (f, nomeDP) => ({
  colaborador_id: f.colaborador_id,
  data_inicio: f.data_inicio,
  data_fim: f.tipo === 'dia' ? f.data_fim : f.data_inicio,
  hora_inicio: f.tipo === 'periodo' ? f.hora_inicio : null,
  hora_fim: f.tipo === 'periodo' ? f.hora_fim : null,
  cid: f.cid?.trim() || null,
  motivo: f.motivo?.trim() || null,
  observacoes: f.observacoes?.trim() || null,
  ...(nomeDP ? { criado_por: nomeDP } : {}),
})

export async function criarAtestado(f, nomeDP) {
  const { error } = await supabase.from('atestados_medicos').insert(montar(f, nomeDP))
  falha(error, 'Erro ao registrar atestado')
}
export async function atualizarAtestado(id, f) {
  const { error } = await supabase.from('atestados_medicos').update(montar(f)).eq('id', id)
  falha(error, 'Erro ao salvar atestado')
}
export async function excluirAtestado(id) {
  const { error } = await supabase.from('atestados_medicos').delete().eq('id', id)
  falha(error, 'Erro ao excluir atestado')
}

// ── Regras de tela ────────────────────────────────────────────────
export const hhmm = t => (t ? String(t).slice(0, 5) : '')
export const porHoras = a => !!a.hora_inicio

export function minutosDoPeriodo(a) {
  if (!porHoras(a)) return 0
  const [h1, m1] = hhmm(a.hora_inicio).split(':').map(Number)
  const [h2, m2] = hhmm(a.hora_fim).split(':').map(Number)
  return Math.max(0, (h2 * 60 + m2) - (h1 * 60 + m1))
}
export function duracaoTexto(a) {
  if (porHoras(a)) {
    const m = minutosDoPeriodo(a), h = Math.floor(m / 60), r = m % 60
    return `${h ? h + 'h' : ''}${r ? (h ? ' ' : '') + r + 'min' : ''}` || '—'
  }
  return `${a.dias} dia${a.dias > 1 ? 's' : ''}`
}

const sobrepoe = (aIni, aFim, bIni, bFim) => aIni <= bFim && aFim >= bIni

/** Dias de atestado (dia inteiro) que caem dentro de [ini, fim]. */
function diasNoIntervalo(a, ini, fim) {
  if (porHoras(a)) return 0
  const de = a.data_inicio > ini ? a.data_inicio : ini
  const ate = a.data_fim < fim ? a.data_fim : fim
  if (ate < de) return 0
  return Math.round((parseISO(ate) - parseISO(de)) / 86400000) + 1
}

export function calcularResumo(atestados, colaboradoresAtivos, hoje = hojeISO()) {
  const ativos = new Set(colaboradoresAtivos.map(c => c.id))
  const mesIni = hoje.slice(0, 8) + '01'
  const d = parseISO(mesIni); d.setMonth(d.getMonth() + 1); d.setDate(0)
  const mesFim = toISO(d)
  const doMes = atestados.filter(a => sobrepoe(a.data_inicio, a.data_fim, mesIni, mesFim) && ativos.has(a.colaborador_id))
  const diasMes = doMes.reduce((s, a) => s + diasNoIntervalo(a, mesIni, mesFim), 0)
  const afastadosHoje = new Set(atestados.filter(a => !porHoras(a) && sobrepoe(a.data_inicio, a.data_fim, hoje, hoje) && ativos.has(a.colaborador_id)).map(a => a.colaborador_id)).size
  const lim = somarDias(hoje, -90)
  const cont = new Map()
  for (const a of atestados) if (a.data_inicio >= lim && ativos.has(a.colaborador_id)) cont.set(a.colaborador_id, (cont.get(a.colaborador_id) || 0) + 1)
  const reincidentes = [...cont.entries()].filter(([, n]) => n >= 3).map(([id, n]) => ({ id, n }))
  return { qtdMes: doMes.length, diasMes, afastadosHoje, reincidentes }
}

/** Avisos (não bloqueiam): sobreposição com outro atestado ou com férias do mesmo colaborador. */
export function conflitos({ colaborador_id, data_inicio, data_fim, tipo }, atestados, ferias, ignorarId = null) {
  if (!colaborador_id || !data_inicio) return []
  const fim = tipo === 'dia' ? data_fim : data_inicio
  if (!fim || fim < data_inicio) return []
  const avisos = []
  if (atestados.some(a => a.id !== ignorarId && a.colaborador_id === colaborador_id && sobrepoe(a.data_inicio, a.data_fim, data_inicio, fim))) {
    avisos.push('Já existe atestado deste colaborador que se sobrepõe a essas datas.')
  }
  if (ferias.some(f => f.colaborador_id === colaborador_id && sobrepoe(f.data_inicio, f.data_fim, data_inicio, fim))) {
    avisos.push('O colaborador tem férias lançadas nessas datas.')
  }
  return avisos
}

export function validarForm(f) {
  if (!f.colaborador_id) return 'Escolha o colaborador.'
  if (!f.data_inicio) return 'Informe a data do atestado.'
  if (f.tipo === 'dia') {
    if (!f.data_fim) return 'Informe a data final.'
    if (f.data_fim < f.data_inicio) return 'A data final não pode ser anterior à inicial.'
  } else {
    if (!f.hora_inicio || !f.hora_fim) return 'Informe o horário de início e de fim.'
    if (f.hora_fim <= f.hora_inicio) return 'O horário final precisa ser depois do inicial.'
  }
  return ''
}