// src/lib/guiaGestao.js — guia de gestão por perfil comportamental (3ª pessoa, para o LÍDER).
// Regras fixas e revisáveis pelo RH. São TENDÊNCIAS de comportamento, nunca rótulos:
// o perfil orienta COMO conversar, não DECIDE nada sobre a pessoa.
export const AVISO_PERFIL =
  'Perfil comportamental indica tendências, não destino. Use para escolher COMO conversar — nunca como base única para promover, advertir ou desligar.'

export const GUIA_DISC = {
  D: {
    nome: 'Dominância',
    resumo: 'Direto, orientado a resultado e a decisão rápida. Gosta de autonomia e desafio.',
    comunicar: 'Vá ao ponto: objetivo, prazo e o que se espera. Evite rodeios e excesso de contexto.',
    feedback: 'Franco e baseado em fatos/resultados. Em particular, sem suavizar demais. Mostre o impacto no resultado.',
    motivar: 'Metas desafiadoras, autonomia, poder de decisão e reconhecimento por entrega.',
    pressao: 'Tende a ficar impaciente, centralizar e ser ríspido com a equipe.',
    evitar: 'Microgerenciar, explicar demais, tirar autonomia sem motivo claro.',
    delegar: 'Entregue o resultado esperado e o prazo; deixe escolher o caminho. Combine pontos de checagem curtos.',
    desenvolver: 'Escuta ativa, paciência com o ritmo dos outros, cuidado com o tom e com o detalhe/qualidade.',
  },
  I: {
    nome: 'Influência',
    resumo: 'Comunicativo, entusiasta e relacional. Energiza o grupo e busca reconhecimento.',
    comunicar: 'Converse com abertura e energia; deixe espaço para ele falar. Combine por escrito o que for importante.',
    feedback: 'Comece pelo que foi bom e seja específico no ajuste. Valorize em público, corrija em particular.',
    motivar: 'Reconhecimento, interação, projetos novos, visibilidade e trabalho em equipe.',
    pressao: 'Tende a se dispersar, prometer demais e evitar conflito difícil.',
    evitar: 'Isolar a pessoa, ignorar o esforço, excesso de regras rígidas sem explicar o motivo.',
    delegar: 'Dê prazos claros e pontos de acompanhamento frequentes; ajude a priorizar e a fechar pendências.',
    desenvolver: 'Organização, foco, cumprimento de prazo e atenção a detalhes e follow-up.',
  },
  S: {
    nome: 'Estabilidade',
    resumo: 'Calmo, leal e colaborativo. Valoriza segurança, rotina e boas relações.',
    comunicar: 'Tom tranquilo e respeitoso; dê tempo para pensar. Avise mudanças com antecedência.',
    feedback: 'Em particular, com calma e sem pressão por resposta imediata. Reforce que a relação está segura.',
    motivar: 'Ambiente estável, reconhecimento pela confiabilidade, ser parte da equipe, previsibilidade.',
    pressao: 'Tende a se calar, acumular incômodo e resistir a mudanças bruscas.',
    evitar: 'Mudanças repentinas sem explicação, cobrança pública, pressão por decisão na hora.',
    delegar: 'Explique o porquê, dê o passo a passo e acompanhe de perto no início.',
    desenvolver: 'Posicionar-se, dizer "não", expor discordâncias e lidar com mudança.',
  },
  C: {
    nome: 'Conformidade',
    resumo: 'Analítico, preciso e criterioso. Valoriza qualidade, regras e dados.',
    comunicar: 'Seja objetivo e preciso, com dados e critérios claros. Evite generalidades.',
    feedback: 'Específico, com exemplos e evidências. Dê tempo para analisar e responder.',
    motivar: 'Qualidade, clareza de padrão, tempo para fazer bem feito e reconhecimento da competência técnica.',
    pressao: 'Tende a se perfeccionar, travar na análise e se tornar crítico demais.',
    evitar: 'Pedir pressa sem critério, mudar regras sem aviso, tom emocional ou vago.',
    delegar: 'Entregue o padrão de qualidade esperado e o contexto; confirme o que é "bom o suficiente".',
    desenvolver: 'Decidir com informação incompleta, flexibilidade, delegar e comunicar com leveza.',
  },
}

export const NUANCE_SECUNDARIA = {
  D: 'Com D secundário: mais firmeza e iniciativa, aprecia autonomia.',
  I: 'Com I secundário: mais expressivo e sociável; pode usar a conversa para engajar.',
  S: 'Com S secundário: mais paciente e cooperativo; valoriza harmonia.',
  C: 'Com C secundário: mais atento a detalhe e critério; valoriza padrão claro.',
}

// Eneagrama: estresse → tipo; crescimento → tipo (modelo clássico das setas)
const SETAS = { 1: [4, 7], 2: [8, 4], 3: [9, 6], 4: [2, 1], 5: [7, 8], 6: [3, 9], 7: [1, 5], 8: [5, 2], 9: [6, 3] }

export const GUIA_ENEA = {
  1: { nome: 'Perfeccionista', motivacao: 'Fazer o certo e melhorar as coisas', medo: 'Errar ou ser considerado incorreto',
       liderar: 'Deixe claros os padrões e o porquê das regras; reconheça a qualidade.', feedback: 'Aponte o que está certo antes do ajuste; evite críticas vagas ou públicas.' },
  2: { nome: 'Ajudante', motivacao: 'Ser útil, querido e necessário', medo: 'Ser rejeitado ou dispensável',
       liderar: 'Reconheça o apoio que dá aos outros e pergunte também do que ele precisa.', feedback: 'Com afeto e cuidado; deixe claro que o ajuste não é rejeição.' },
  3: { nome: 'Realizador', motivacao: 'Ter sucesso e ser reconhecido', medo: 'Fracassar ou parecer incompetente',
       liderar: 'Dê metas claras e visibilidade pelo resultado; cuide para não confundir valor pessoal com entrega.', feedback: 'Objetivo, orientado a resultado e a melhoria.' },
  4: { nome: 'Individualista', motivacao: 'Ser autêntico e único', medo: 'Não ter identidade ou significado',
       liderar: 'Valorize a contribuição singular e dê espaço para criar; evite comparações.', feedback: 'Com sensibilidade e individualmente; separe a pessoa da tarefa.' },
  5: { nome: 'Investigador', motivacao: 'Compreender e ser competente', medo: 'Ser incapaz, invadido ou sem recursos',
       liderar: 'Respeite o tempo de análise e a autonomia; peça opinião técnica e avise com antecedência.', feedback: 'Lógico, por escrito se possível; dê tempo antes de pedir resposta.' },
  6: { nome: 'Leal', motivacao: 'Ter segurança e apoio', medo: 'Ficar sem orientação ou apoio',
       liderar: 'Seja previsível, comunique o plano e os riscos, e cumpra o combinado para gerar confiança.', feedback: 'Claro e consistente; reforce o que está bem para reduzir a ansiedade.' },
  7: { nome: 'Entusiasta', motivacao: 'Ser feliz, livre e ter variedade', medo: 'Sentir dor ou ficar preso/limitado',
       liderar: 'Ofereça variedade e projetos novos, mas combine foco e fechamento de entregas.', feedback: 'Positivo e rápido; evite tom pesado, mas seja claro no que precisa mudar.' },
  8: { nome: 'Desafiador', motivacao: 'Ser forte e no controle do próprio destino', medo: 'Ser controlado ou vulnerável',
       liderar: 'Seja direto e honesto, dê responsabilidade e respeite a franqueza; imponha limites com firmeza.', feedback: 'Frontal e sem rodeios; ele respeita quem é direto.' },
  9: { nome: 'Pacificador', motivacao: 'Ter paz interior e harmonia', medo: 'Conflito e separação',
       liderar: 'Pergunte a opinião dele diretamente e acompanhe prioridades; ajude a não se acomodar.', feedback: 'Calmo e específico; garanta que ele se posicione e não apenas concorde.' },
}

// "Tipo 6 — Leal" → 6   (primeiro dígito 1–9)
export function tipoEneagrama(txt) {
  const m = String(txt || '').match(/[1-9]/)
  return m ? Number(m[0]) : null
}
export function setasEneagrama(tipo) {
  const s = SETAS[tipo]
  return s ? { estresse: { tipo: s[0], nome: GUIA_ENEA[s[0]].nome }, crescimento: { tipo: s[1], nome: GUIA_ENEA[s[1]].nome } } : null
}

const DISC_LETRAS = ['D', 'I', 'S', 'C']
export function letraDisc(txt) {
  const t = String(txt || '').trim().toUpperCase()
  if (DISC_LETRAS.includes(t[0]) && (t.length === 1 || /[^A-Z]/.test(t[1] || ' '))) return t[0]
  const nomes = { DOMIN: 'D', INFLU: 'I', ESTAB: 'S', CONFOR: 'C' }
  for (const [k, v] of Object.entries(nomes)) if (t.includes(k)) return v
  return null
}

// Letra predominante/secundária a partir de disc_pct (preferência) ou do texto de disc
export function perfilDisc(comp) {
  const pct = comp?.disc_pct
  if (pct && DISC_LETRAS.some(l => Number(pct[l]) > 0)) {
    const ord = [...DISC_LETRAS].sort((a, b) => Number(pct[b] || 0) - Number(pct[a] || 0))
    return { principal: letraDisc(pct.predominante) || ord[0], secundaria: letraDisc(pct.secundario) || ord[1], pct }
  }
  const p = letraDisc(comp?.disc?.perfil_predominante)
  return p ? { principal: p, secundaria: letraDisc(comp?.disc?.perfil_secundario), pct: null } : null
}

// Perguntas sugeridas para o 1:1 — regras puras sobre o dossiê
export function perguntasUmaUm(d) {
  const q = []
  const comps = d.competencias || []
  const lacunas = comps.filter(c => c.lacuna).sort((a, b) => (b.exigido - b.atual) - (a.exigido - a.atual))
  lacunas.slice(0, 3).forEach(c =>
    q.push(`Em "${c.atividade}" o esperado é nível ${c.exigido} e hoje está em ${c.atual}. O que falta: treino, ferramenta, clareza ou vontade?`))
  comps.filter(c => c.auto != null && c.atual != null && Math.abs(c.auto - c.atual) >= 2).slice(0, 2).forEach(c =>
    q.push(`Na autoavaliação de "${c.atividade}" ele(a) se vê em ${c.auto} e a avaliação está em ${c.atual}. Como cada um enxerga isso?`))
  const atrasados = (d.pdi || []).filter(p => p.atrasado)
  if (atrasados.length) q.push(`O PDI "${atrasados[0].acao}" está atrasado. O que está travando e que apoio ajuda?`)
  const ind = (d.indicadores || []).filter(i => i.nota != null)
  if (ind.length) {
    const ult = Number(ind[ind.length - 1].nota)
    if (ult < 5) q.push('A nota do indicador do último mês ficou fraca. O que atrapalhou e o que muda no próximo mês?')
    if (ind.length >= 2 && Number(ind[ind.length - 2].nota) - ult >= 1.5)
      q.push('A nota caiu bastante em relação ao mês anterior. Aconteceu algo no trabalho ou fora dele que eu possa apoiar?')
  }
  comps.filter(c => c.atual === 4).slice(0, 1).forEach(c =>
    q.push(`Em "${c.atividade}" ele(a) já ensina outros. Quer assumir o papel de multiplicador(a) com a equipe?`))
  const pt = d.comportamento?.preferencias_trato
  if (pt?.nao_gosta?.length) q.push('Você preencheu o que não gosta no dia a dia. Alguma dessas situações tem acontecido comigo ou com o time?')
  const disc = perfilDisc(d.comportamento)
  if (disc?.principal) q.push(`Como você prefere receber feedback e o que mais te motiva hoje? (tendência do perfil: ${GUIA_DISC[disc.principal].motivar.toLowerCase().replace(/\.$/, '')})`)
  q.push('Em que posso te apoiar para você crescer nos próximos 3 meses?')
  return q.slice(0, 8)
}
