// src/lib/feriasService.js
// Camada de dados + regras puras do controle de férias e folgas (DP interno Soma).
// Regras da CLT vivem no banco (ferias_validar); aqui só leitura, ações e agregações de tela.
// "Hoje" aqui é a data local do navegador (Brasil); no banco é dp_hoje() (America/Sao_Paulo).
import { supabase } from './supabase'
// Datas sempre locais (nunca new Date('YYYY-MM-DD') = UTC → erro de 1 dia). Auto-contido: não depende do relatoriosRH.
export function parseISO(s) {
  if (!s) return null
  if (s instanceof Date) return isNaN(s) ? null : s
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s))
  if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, +m[3])
  return isNaN(d) ? null : d
}
export const toISO = d =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''
export const fmtData = d => (d ? d.toLocaleDateString('pt-BR') : '')

export const fmt = s => fmtData(parseISO(s))
export const hojeISO = () => toISO(new Date())
const dia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const diasEntre = (a, b) => Math.round((dia(b) - dia(a)) / 86400000)
export const somarDias = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d) }

export const SITUACAO = {
  vencida:      { label: 'Vencida',       cor: 'red',   ord: 0, ajuda: 'Prazo para gozo terminou e ainda há saldo (risco de pagamento em dobro).' },
  vencendo:     { label: 'Vencendo',      cor: 'amber', ord: 1, ajuda: 'Prazo para gozo termina em breve.' },
  disponivel:   { label: 'Disponível',    cor: 'blue',  ord: 2, ajuda: 'Período aquisitivo completo, com saldo dentro do prazo.' },
  em_aquisicao: { label: 'Em aquisição',  cor: 'gray',  ord: 3, ajuda: 'Ainda não completou 12 meses.' },
  quitado:      { label: 'Quitado',       cor: 'green', ord: 4, ajuda: 'Sem saldo (tudo gozado ou baixado).' },
  historico:    { label: 'Histórico',     cor: 'gray',  ord: 5, ajuda: 'Anterior à data de implantação do controle; não gera alerta.' },
}
export const STATUS_SOL = {
  pendente: { label: 'Pendente', cor: 'amber' }, aprovada: { label: 'Aprovada', cor: 'green' },
  recusada: { label: 'Recusada', cor: 'red' },   cancelada: { label: 'Cancelada', cor: 'gray' },
}
export const TIPOS_FOLGA = {
  compensacao: 'Compensação', banco_horas: 'Banco de horas', aniversario: 'Aniversário',
  falta_abonada: 'Falta abonada', outro: 'Outro',
}

const falha = (error, msg) => { if (error) throw new Error(`${msg}: ${error.message}`) }

// ── Leitura ─────────────────────────────────────────────────────────────────
export async function carregarTudo() {
  // Garante que períodos existam/estejam atualizados antes de ler (idempotente).
  await supabase.rpc('ferias_sincronizar_periodos', { p_colab: null })
  await supabase.rpc('ferias_vincular_gozos', { p_colab: null })
  const [col, per, goz, sol, fol, lnk, cfg, fer] = await Promise.all([
    supabase.from('colaboradores').select('id,nome,departamento,status,data_admissao,email,email_corporativo,whatsapp').neq('status', 'desligado').order('nome').limit(2000),
    supabase.from('ferias_periodos_situacao').select('*').order('numero').limit(10000),
    supabase.from('ferias').select('id,colaborador_id,data_inicio,data_fim,dias,observacoes,criado_por,periodo_id,solicitacao_id').order('data_inicio', { ascending: false }).limit(10000),
    supabase.from('ferias_solicitacoes').select('*').order('created_at', { ascending: false }).limit(3000),
    supabase.from('folgas').select('*').order('data_inicio', { ascending: false }).limit(3000),
    supabase.from('ferias_links').select('*').limit(2000),
    supabase.from('ferias_config').select('*').limit(1).maybeSingle(),
    supabase.from('dp_feriados').select('*').order('data'),
  ])
  for (const [r, m] of [[col, 'colaboradores'], [per, 'períodos'], [goz, 'férias'], [sol, 'solicitações'], [fol, 'folgas'], [lnk, 'links'], [cfg, 'configuração'], [fer, 'feriados']]) falha(r.error, `Erro ao carregar ${m}`)
  return {
    colaboradores: col.data ?? [], periodos: per.data ?? [], gozos: goz.data ?? [], solicitacoes: sol.data ?? [],
    folgas: fol.data ?? [], links: lnk.data ?? [], config: cfg.data ?? {}, feriados: fer.data ?? [],
  }
}

// ── Ações (todas passam por RPC: a regra e a auditoria ficam no banco) ─────
const rpc = async (nome, args, msg) => { const { data, error } = await supabase.rpc(nome, args); falha(error, msg); return data }
export const validar = (periodoId, inicio, fim, dp = true, ignorar = null) =>
  rpc('ferias_validar', { p_periodo: periodoId, p_inicio: inicio, p_fim: fim, p_dp: dp, p_ignorar: ignorar }, 'Erro ao validar')
export const lancarFerias = (periodoId, inicio, fim, obs) => rpc('ferias_dp_lancar', { p_periodo: periodoId, p_inicio: inicio, p_fim: fim, p_obs: obs || null }, 'Erro ao lançar férias')
export const decidirFerias = (id, aprovar, motivo) => rpc('ferias_dp_decidir', { p_solicitacao: id, p_aprovar: aprovar, p_motivo: motivo || null }, 'Erro ao decidir')
export const decidirFolga = (id, aprovar, motivo) => rpc('folga_dp_decidir', { p_folga: id, p_aprovar: aprovar, p_motivo: motivo || null }, 'Erro ao decidir')
export const cancelarGozo = id => rpc('ferias_dp_cancelar_gozo', { p_ferias: id }, 'Erro ao remover férias')
export const quitarPeriodo = (id, quitar, obs) => rpc('ferias_dp_quitar_periodo', { p_periodo: id, p_quitar: quitar, p_obs: obs || null }, 'Erro ao atualizar período')
export const desfazerDecisaoFerias = id => rpc('ferias_dp_desfazer_decisao', { p_solicitacao: id }, 'Erro ao desfazer')
export const desfazerDecisaoFolga = id => rpc('folga_dp_desfazer_decisao', { p_folga: id }, 'Erro ao desfazer')
export const editarGozo = (id, inicio, fim, obs) => rpc('ferias_dp_editar_gozo', { p_ferias: id, p_inicio: inicio, p_fim: fim, p_obs: obs || null }, 'Erro ao editar as férias')
export async function carregarAuditoria(colaboradorId, limite = 80) {
  const { data, error } = await supabase.from('ferias_auditoria').select('id,em,por,acao,antes,depois')
    .eq('colaborador_id', colaboradorId).order('em', { ascending: false }).limit(limite)
  falha(error, 'Erro ao carregar o registro de alterações')
  return data ?? []
}
export const gerarLinks = () => rpc('ferias_dp_gerar_links', {}, 'Erro ao gerar links')
export const regenerarLink = colabId => rpc('ferias_dp_regenerar_link', { p_colab: colabId }, 'Erro ao gerar novo link')

export async function atualizarPeriodo(id, patch) {
  const { error } = await supabase.from('ferias_periodos').update(patch).eq('id', id)
  falha(error, 'Erro ao salvar período')
}
export async function lancarFolgaDP({ colaborador, inicio, fim, tipo, motivo, nomeDP }) {
  const { error } = await supabase.from('folgas').insert({
    colaborador_id: colaborador.id, colaborador_nome: colaborador.nome, data_inicio: inicio, data_fim: fim,
    tipo, motivo: motivo || null, origem: 'dp', status: 'aprovada', decidido_por: nomeDP || null, decidido_em: new Date().toISOString(),
  })
  falha(error, 'Erro ao lançar folga')
}
export async function cancelarFolga(id) {
  const { error } = await supabase.from('folgas').update({ status: 'cancelada' }).eq('id', id)
  falha(error, 'Erro ao cancelar folga')
}
export async function salvarConfig(patch) {
  const { error } = await supabase.from('ferias_config').update(patch).eq('id', true)
  falha(error, 'Erro ao salvar configuração')
}
export async function salvarFeriado({ data, nome }) {
  const { error } = await supabase.from('dp_feriados').upsert({ data, nome })
  falha(error, 'Erro ao salvar feriado')
}
export async function removerFeriado(data) {
  const { error } = await supabase.from('dp_feriados').delete().eq('data', data)
  falha(error, 'Erro ao remover feriado')
}

// ── Links ───────────────────────────────────────────────────────────────────
export const urlLink = token => `${window.location.origin}/ferias/${token}`
export const primeiroNome = n => (n || '').trim().split(/\s+/)[0] || ''
export function mensagemLink(colab, token) {
  return `Olá, ${primeiroNome(colab.nome)}! Segue seu link pessoal para consultar seu saldo de férias e solicitar o período que prefere tirar. O DP analisa e te responde.\n\n${urlLink(token)}\n\nO link é só seu, não compartilhe. 🙂`
}
export const linkWhatsApp = (colab, token) => {
  const tel = String(colab.whatsapp || '').replace(/\D/g, '')
  const num = tel.length >= 10 && tel.length <= 11 ? `55${tel}` : tel
  return `https://wa.me/${num}?text=${encodeURIComponent(mensagemLink(colab, token))}`
}

// ── Agregações para as telas ────────────────────────────────────────────────
const ABERTO = s => s === 'vencida' || s === 'vencendo' || s === 'disponivel'

/** Período que merece atenção agora: o mais urgente entre os com saldo; senão o mais recente. */
export function periodoFocal(periodos) {
  const abertos = periodos.filter(p => ABERTO(p.situacao)).sort((a, b) => SITUACAO[a.situacao].ord - SITUACAO[b.situacao].ord || a.numero - b.numero)
  return abertos[0] || [...periodos].sort((a, b) => b.numero - a.numero)[0] || null
}

/** Linha-resumo por colaborador: situação geral, saldo total, quem está de férias hoje, próxima saída. */
export function resumoColaboradores({ colaboradores, periodos, gozos, solicitacoes, folgas, links }, hoje = hojeISO()) {
  const porColab = (arr, k = 'colaborador_id') => { const m = new Map(); arr.forEach(x => { const l = m.get(x[k]) || []; l.push(x); m.set(x[k], l) }); return m }
  const P = porColab(periodos), G = porColab(gozos), S = porColab(solicitacoes), F = porColab(folgas), L = new Map(links.map(l => [l.colaborador_id, l]))
  return colaboradores.map(c => {
    const ps = (P.get(c.id) || []).filter(p => p.situacao !== 'historico')
    const gs = G.get(c.id) || [], sol = (S.get(c.id) || []).filter(s => s.status === 'pendente'), fs = F.get(c.id) || []
    const focal = periodoFocal(ps)
    const agora = gs.find(g => g.data_inicio <= hoje && g.data_fim >= hoje)
    const folgaAgora = fs.find(f => f.status === 'aprovada' && f.data_inicio <= hoje && f.data_fim >= hoje)
    const proxima = gs.filter(g => g.data_inicio > hoje).sort((a, b) => (a.data_inicio < b.data_inicio ? -1 : 1))[0]
    const saldoTotal = ps.filter(p => ABERTO(p.situacao)).reduce((s, p) => s + Math.max(p.saldo, 0), 0)
    const pior = ps.filter(p => ABERTO(p.situacao)).sort((a, b) => SITUACAO[a.situacao].ord - SITUACAO[b.situacao].ord)[0]
    return {
      colaborador: c, periodos: ps, focal, situacao: pior ? pior.situacao : (ps.some(p => p.situacao === 'em_aquisicao') ? 'em_aquisicao' : (c.data_admissao ? 'quitado' : 'sem_admissao')),
      saldoTotal, vencidas: ps.filter(p => p.situacao === 'vencida').length, deFeriasAgora: agora || null, deFolgaAgora: folgaAgora || null,
      proxima: proxima || null, pendentes: sol.length, link: L.get(c.id) || null,
      ultimoGozo: gs.length ? gs.reduce((a, b) => (a.data_fim > b.data_fim ? a : b)) : null,
    }
  })
}

export function calcularKPIs(resumo, solicitacoes, folgas, hoje = hojeISO()) {
  const em30 = somarDias(hoje, 30)
  return {
    deFeriasAgora: resumo.filter(r => r.deFeriasAgora).length,
    deFolgaAgora: resumo.filter(r => r.deFolgaAgora).length,
    saemEm30: resumo.filter(r => r.proxima && r.proxima.data_inicio <= em30).length,
    vencidas: resumo.filter(r => r.situacao === 'vencida').length,
    vencendo: resumo.filter(r => r.situacao === 'vencendo').length,
    pendentesFerias: solicitacoes.filter(s => s.status === 'pendente').length,
    pendentesFolgas: folgas.filter(f => f.status === 'pendente' && f.origem === 'colaborador').length,
    semAdmissao: resumo.filter(r => r.situacao === 'sem_admissao').length,
    semLink: resumo.filter(r => !r.link).length,
  }
}

export const ordenarPorUrgencia = (resumo) => [...resumo].sort((a, b) => {
  const oa = SITUACAO[a.situacao]?.ord ?? 9, ob = SITUACAO[b.situacao]?.ord ?? 9
  return oa - ob || (a.focal?.dias_para_limite ?? 1e9) - (b.focal?.dias_para_limite ?? 1e9) || a.colaborador.nome.localeCompare(b.colaborador.nome)
})

/** Eventos de ausência para o calendário (férias aprovadas/pendentes, folgas, atestados já vêm da view). */
export async function carregarAusencias(inicio, fim) {
  const { data, error } = await supabase.from('ausencias_calendario').select('*').lte('data_inicio', fim).gte('data_fim', inicio).limit(5000)
  falha(error, 'Erro ao carregar calendário')
  return data ?? []
}

/** Dias do mês [{iso, dow, feriado}] para a grade do calendário. */
export function diasDoMes(ano, mes, feriados = []) {
  const f = new Map(feriados.map(x => [String(x.data).slice(0, 10), x.nome]))
  const n = new Date(ano, mes + 1, 0).getDate()
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(ano, mes, i + 1), iso = toISO(d)
    return { iso, n: i + 1, dow: d.getDay(), feriado: f.get(iso) || null }
  })
}

// ── CSV (separador ';', BOM, proteção contra CSV injection) ─────────────────
const esc = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export function baixarCSV(nome, cabecalho, linhas) {
  const txt = '﻿' + [cabecalho, ...linhas].map(l => l.map(esc).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: nome })
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}