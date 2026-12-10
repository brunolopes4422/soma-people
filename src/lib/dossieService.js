// src/lib/dossieService.js — dossiê (RPC lid_dossie) e refinamento por IA (via proxy ia-proxy).
import { supabase } from './supabase'
import { tipoEneagrama, perfilDisc } from './guiaGestao'

// Dossiê completo montado no servidor. Cada abertura é gravada na auditoria.
export async function carregarDossie(colaboradorId) {
  const { data, error } = await supabase.rpc('lid_dossie', { p_colab: colaboradorId })
  if (error) throw new Error(error.message)
  return data
}

function parseJSON(t) {
  const m = String(t).match(/\{[\s\S]*\}/)
  if (!m) throw new Error('A IA não devolveu um JSON válido.')
  return JSON.parse(m[0])
}

/**
 * Refina o dossiê com IA. Minimização de dados: NÃO envia nome, foto, observações livres do líder
 * nem evidências — só perfil, cargo, números e títulos de competências/ações.
 */
function montarResumoIA(d) {
  const c = d.colaborador, comp = d.comportamento || {}
  const disc = perfilDisc(comp)
  const meses = c.data_admissao ? Math.max(0, Math.floor((Date.now() - new Date(c.data_admissao)) / 2_592_000_000)) : null
  const resumo = {
    cargo: c.cargo, setor: c.setor, degrau_ficha: d.ficha?.degrau ?? null, tempo_casa_meses: meses, eh_lider: c.eh_lider,
    disc: disc ? { predominante: disc.principal, secundario: disc.secundaria, pct: disc.pct } : null,
    eneagrama: tipoEneagrama(comp.eneagrama?.perfil_predominante),
    como_me_tratar: comp.preferencias_trato ? { gosta: comp.preferencias_trato.gosta, nao_gosta: comp.preferencias_trato.nao_gosta } : null,
    lacunas: d.competencias.filter(x => x.lacuna).map(x => ({ competencia: x.atividade, exigido: x.exigido, atual: x.atual })),
    divergencia_autoavaliacao: d.competencias.filter(x => x.auto != null && x.atual != null && Math.abs(x.auto - x.atual) >= 2)
      .map(x => ({ competencia: x.atividade, auto: x.auto, lider: x.atual })),
    ensina: d.competencias.filter(x => x.atual === 4).map(x => x.atividade),
    notas_indicador: d.indicadores.map(i => ({ mes: String(i.mes).slice(0, 7), nota: i.nota })),
    pdi: d.pdi.map(p => ({ acao: p.acao, status: p.status, atrasado: p.atrasado })),
  }
  return resumo
}

/** Impressão digital dos dados que alimentam a IA — se mudar, o refinamento salvo está desatualizado. */
export function assinaturaDossie(d) {
  const { tempo_casa_meses, ...estavel } = montarResumoIA(d)   // eslint-disable-line no-unused-vars
  const t = JSON.stringify(estavel)
  let h = 0x811c9dc5
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0')
}

/** Refinamento salvo (ou null). Qualquer um que possa abrir o dossiê pode ler. */
export async function obterRefinamento(colaboradorId) {
  const { data, error } = await supabase.rpc('lid_dossie_ia_obter', { p_colab: colaboradorId })
  if (error) throw new Error(error.message)
  return data
}

export async function salvarRefinamento(colaboradorId, conteudo, assinatura, modelo) {
  const { error } = await supabase.rpc('lid_dossie_ia_salvar', {
    p_colab: colaboradorId, p_conteudo: conteudo, p_assinatura: assinatura, p_modelo: modelo || null,
  })
  if (error) throw new Error(error.message)
}

/** Chama a IA (gasta créditos). Devolve { conteudo, assinatura, modelo }. */
export async function refinarDossieIA(d, perguntas = []) {
  const resumo = montarResumoIA(d)
  const system = `Você é consultor sênior de RH e liderança em escritórios de contabilidade (Soma Prime). Escreva em português do Brasil, para o LÍDER da pessoa, em terceira pessoa, de forma prática e respeitosa.
Regras: perfil comportamental é tendência, não rótulo; NUNCA recomende desligamento ou punição com base em perfil; não infira saúde, vida pessoal ou características protegidas; não invente fatos além dos dados. Retorne SOMENTE JSON válido, sem markdown.`
  const user = `Com base nos dados abaixo, gere um refinamento do dossiê para apoiar a próxima conversa 1:1 e o desenvolvimento da pessoa.
Retorne exatamente:
{
  "resumo": "3-4 frases integrando perfil, desempenho e momento atual",
  "como_abordar": ["3 a 5 orientações práticas de como conversar/dar feedback com esta pessoa"],
  "atencao": ["até 3 pontos de atenção baseados nos dados"],
  "plano_30_dias": ["3 a 5 ações concretas para o líder nos próximos 30 dias"],
  "perguntas_extras": ["até 3 perguntas adicionais para o 1:1, além das já sugeridas"]
}

DADOS (anonimizados): ${JSON.stringify(resumo)}
PERGUNTAS JÁ SUGERIDAS: ${JSON.stringify(perguntas)}`
  const { data, error } = await supabase.functions.invoke('ia-proxy', {
    body: { system, user, max_tokens: 1500, origem: 'dossie' },
  })
  if (error) {
    let msg = error.message
    try { const j = await error.context.json(); if (j?.erro) msg = j.erro } catch { /* mantém */ }
    throw new Error(msg)
  }
  if (!data?.texto) throw new Error(data?.erro || 'Resposta vazia da IA.')
  return { conteudo: parseJSON(data.texto), assinatura: assinaturaDossie(d), modelo: data.modelo || null }
}