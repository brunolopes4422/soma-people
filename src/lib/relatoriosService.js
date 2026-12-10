// src/lib/relatoriosService.js — dados dos relatórios da Liderança (mapa de lacunas, evolução, seletor de dossiê).
// Nada aqui contorna a segurança: lid_equipe() e as views/tabelas lid_* já aplicam RLS por papel.
import { supabase } from './supabase'
import { listarEquipe } from './liderancaService'

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data }
const lotes = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n))

/** Equipe visível (gestão). */
export const equipeVisivel = async () => (await listarEquipe()) || []

/** Lista simples para o RH abrir dossiês (RH enxerga colaboradores; o dossiê em si é validado no banco). */
export async function listaParaDossie() {
  const [col, set] = await Promise.all([
    supabase.from('colaboradores').select('id, nome, cargo, setor_id, status').order('nome'),
    supabase.from('setores').select('id, nome'),
  ])
  const nomes = Object.fromEntries((ok(set) || []).map(s => [s.id, s.nome]))
  return (ok(col) || []).filter(c => c.status !== 'desligado')
    .map(c => ({ colaborador_id: c.id, nome: c.nome, cargo: c.cargo, setor: nomes[c.setor_id] || 'Sem setor' }))
}

/** Itens da ficha de várias pessoas. Em lotes de 10 pessoas (limite de 1000 linhas por consulta). */
export async function itensDaEquipe(ids) {
  const out = []
  for (const l of lotes(ids, 10)) {
    const rows = ok(await supabase.from('lid_v_ficha')
      .select('colaborador_id, competencia_id, grupo, atividade, ordem, exigido, atual, lacuna, extra').in('colaborador_id', l))
    out.push(...(rows || []))
  }
  return out
}

/** Indicador (nota) dos últimos N meses. */
export async function indicadoresDaEquipe(ids, meses = 6) {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (meses - 1))
  const desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
  const out = []
  for (const l of lotes(ids, 40)) {
    const rows = ok(await supabase.from('lid_indicadores').select('colaborador_id, mes, nota').in('colaborador_id', l).gte('mes', desde))
    out.push(...(rows || []))
  }
  return out
}

/** Últimos N meses (YYYY-MM-01), do mais antigo ao atual. */
export function ultimosMeses(n = 6) {
  const r = []; const d = new Date(); d.setDate(1)
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1)
    r.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-01`)
  }
  return r
}

/** Monta a matriz do mapa de lacunas a partir de equipe + itens. */
export function montarMapa(pessoas, itens) {
  const porPessoa = new Map(pessoas.map(p => [p.colaborador_id, new Map()]))
  const comps = new Map()
  for (const it of itens) {
    if (!porPessoa.has(it.colaborador_id)) continue
    porPessoa.get(it.colaborador_id).set(it.competencia_id, it)
    if (!comps.has(it.competencia_id)) comps.set(it.competencia_id, { id: it.competencia_id, atividade: it.atividade, grupo: it.grupo, ordem: it.ordem ?? 0, extra: !!it.extra })
  }
  const linhas = [...comps.values()].sort((a, b) => String(a.grupo).localeCompare(String(b.grupo)) || a.ordem - b.ordem || a.atividade.localeCompare(b.atividade))
    .map(c => {
      const celulas = pessoas.map(p => porPessoa.get(p.colaborador_id).get(c.id) || null)
      const aplicaveis = celulas.filter(Boolean)
      return {
        ...c, celulas,
        lacunas: aplicaveis.filter(x => x.lacuna).length,
        avaliados: aplicaveis.filter(x => x.atual != null).length,
        total: aplicaveis.length,
        ensinam: pessoas.filter((p, i) => celulas[i]?.atual === 4).map(p => p.nome),
        precisam: pessoas.filter((p, i) => celulas[i]?.lacuna).map(p => p.nome),
      }
    })
  const totais = pessoas.map((p, i) => linhas.reduce((s, l) => s + (l.celulas[i]?.lacuna ? 1 : 0), 0))
  return { linhas, totais }
}

/** Evolução: por pessoa, nota de cada mês + tendência; média do setor por mês. */
export function montarEvolucao(pessoas, indicadores, meses) {
  const mapa = new Map()
  for (const i of indicadores) mapa.set(`${i.colaborador_id}|${String(i.mes).slice(0, 10)}`, i.nota == null ? null : Number(i.nota))
  const linhas = pessoas.map(p => {
    const notas = meses.map(m => mapa.get(`${p.colaborador_id}|${m}`) ?? null)
    const com = notas.map((n, k) => [n, k]).filter(([n]) => n != null)
    let tendencia = null
    if (com.length >= 2) { const d = com[com.length - 1][0] - com[com.length - 2][0]; tendencia = d >= 0.5 ? 'sobe' : d <= -0.5 ? 'cai' : 'estavel' }
    return { ...p, notas, tendencia, queda_forte: com.length >= 2 && com[com.length - 2][0] - com[com.length - 1][0] >= 1.5 }
  })
  const media = meses.map((m, k) => {
    const v = linhas.map(l => l.notas[k]).filter(n => n != null)
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
  })
  return { linhas, media }
}

/** CSV (separador ; e BOM para abrir certo no Excel brasileiro). */
export function baixarCSV(nome, linhas) {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = '﻿' + linhas.map(l => l.map(esc).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
