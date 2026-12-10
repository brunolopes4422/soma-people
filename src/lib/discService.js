// ════════════════════════════════════════════════════════════════
// discService.js v2 — Cálculo DISC (escala independente) + Fit + Arquétipos
// Soma Prime Contabilidade
// ════════════════════════════════════════════════════════════════

// ── Perfis DISC ideais por função (Soma Prime) ───────────────────
export const PERFIS_FUNCAO = {
  'Fiscal':                { D: 15, I: 10, S: 30, C: 45, descricao: 'Precisão, apuração de impostos, cumprimento de prazos e conformidade. Pede atenção a detalhes (C) e constância (S).' },
  'Contábil':              { D: 15, I: 10, S: 30, C: 45, descricao: 'Análise, conciliação e conformidade contábil. Forte em rigor técnico (C) e estabilidade (S).' },
  'Departamento Pessoal':  { D: 10, I: 15, S: 35, C: 40, descricao: 'Folha, prazos legais e rotinas trabalhistas. Exige atenção a detalhes (C) e paciência (S).' },
  'Societário/Legalização':{ D: 25, I: 15, S: 20, C: 40, descricao: 'Processos burocráticos com agilidade para resolver pendências. Combina rigor (C) e iniciativa (D).' },
  'Comercial':             { D: 35, I: 40, S: 15, C: 10, descricao: 'Prospecção, persuasão e fechamento. Perfil comunicativo (I) e orientado a resultados (D).' },
  'Atendimento/Recepção':  { D: 10, I: 40, S: 35, C: 15, descricao: 'Comunicação calorosa, paciência e relacionamento. Forte em influência (I) e estabilidade (S).' },
  'Financeiro':            { D: 15, I: 10, S: 30, C: 45, descricao: 'Controle de contas, exatidão e organização financeira. Pede rigor (C) e constância (S).' },
  'Gestão/Liderança':      { D: 40, I: 35, S: 15, C: 10, descricao: 'Decisão, direção e mobilização de equipe. Combina dominância (D) e influência (I).' },
  'Sucesso do Cliente':    { D: 15, I: 40, S: 35, C: 10, descricao: 'Relacionamento, retenção e escuta ativa. Forte em influência (I) e estabilidade (S).' },
  'BPO Financeiro':        { D: 25, I: 10, S: 25, C: 40, descricao: 'Rigor financeiro com autonomia de execução. Combina precisão (C) e iniciativa (D).' },
  'Tecnologia':            { D: 25, I: 10, S: 25, C: 40, descricao: 'Lógica, resolução de problemas e autonomia. Forte em análise (C) e proatividade (D).' },
  'Líder de setor':        { D: 40, I: 20, S: 15, C: 25, descricao: 'Decisão somada a domínio técnico do processo. Combina dominância (D) e rigor (C).' },
}

export const FUNCOES_DISPONIVEIS = Object.keys(PERFIS_FUNCAO)

export const DISC_INFO = {
  D: { nome: 'Dominância',   cor: '#C03030', traits: 'Foco em resultados, tomada de decisão, assertividade, agilidade', tags: ['Decisiva','Competitiva','Direta'] },
  I: { nome: 'Influência',   cor: '#B07D20', traits: 'Comunicação, persuasão, relacionamento, entusiasmo',           tags: ['Comunicativa','Inspiradora','Persuasiva'] },
  S: { nome: 'Estabilidade', cor: '#1A7A4A', traits: 'Trabalho em equipe, cooperação, paciência, constância',        tags: ['Colaboradora','Paciente','Leal'] },
  C: { nome: 'Conformidade', cor: '#2563EB', traits: 'Organização, processos, qualidade, atenção aos detalhes',      tags: ['Analítica','Organizada','Detalhista'] },
}

// ── Arquétipos puros (texto fixo de qualidade) ───────────────────
export const ARQUETIPOS = {
  D: {
    titulo: 'Executor',
    headline: 'Você é movido por resultados e ação',
    descricao: 'Seu perfil é pautado pela orientação a resultados, agilidade e capacidade de decisão. Você assume o comando naturalmente, gosta de desafios e não tem medo de tomar decisões difíceis sob pressão. Prefere ir direto ao ponto e busca eficiência em tudo o que faz.',
    detalhe: 'Você é a pessoa que destrava situações paradas e impulsiona a equipe a entregar. Sente impaciência com lentidão, excesso de processo ou indecisão. Sua energia está em fazer acontecer.',
    medo: 'Perder o controle da situação ou ser visto como ineficaz.',
    motivacao: 'Conquistar resultados, vencer desafios e ter autonomia para decidir.',
    valoriza: 'Competência, objetividade e pessoas que entregam o que prometem.',
    valor_org: 'Você é o motor de execução. Sua eficácia é máxima em situações que exigem decisão rápida, liderança de iniciativas e foco em metas. Garante que a empresa avance e não fique presa em análises intermináveis.',
    desenvolver: [
      'PACIÊNCIA com ritmos diferentes do seu — nem todos decidem na mesma velocidade;',
      'ESCUTA antes de agir, considerando os detalhes e o impacto nas pessoas;',
      'DIPLOMACIA na comunicação, suavizando a assertividade quando necessário.',
    ],
  },
  I: {
    titulo: 'Comunicador',
    headline: 'Você inspira e conecta pessoas',
    descricao: 'Seu perfil é marcado pela comunicação, entusiasmo e habilidade de relacionamento. Você energiza ambientes, persuade com naturalidade e cria conexões com facilidade. Trabalha melhor em contextos colaborativos e dinâmicos, onde pode interagir e influenciar.',
    detalhe: 'Você é a pessoa que anima a equipe, abre portas e constrói pontes. Sente desconforto com isolamento, rotina rígida ou ambientes excessivamente formais e silenciosos. Sua energia vem das pessoas.',
    medo: 'Rejeição social ou perder a aprovação e o reconhecimento do grupo.',
    motivacao: 'Reconhecimento, interação social e liberdade para se expressar.',
    valoriza: 'Entusiasmo, abertura e ambientes onde as pessoas se conectam.',
    valor_org: 'Você é a ponte de relacionamento. Sua eficácia é máxima em atendimento, vendas, captação e mobilização de equipes. Garante que a empresa tenha um clima positivo e relações fortes com clientes.',
    desenvolver: [
      'FOCO nos detalhes e no acompanhamento até a conclusão das tarefas;',
      'ESCUTA ativa, dando espaço para os outros antes de falar;',
      'DISCIPLINA com prazos e processos, equilibrando entusiasmo com organização.',
    ],
  },
  S: {
    titulo: 'Cooperador',
    headline: 'Você é a base de estabilidade da equipe',
    descricao: 'Seu perfil é definido pela cooperação, paciência e constância. Você é leal, confiável e prefere ambientes harmoniosos e previsíveis. Trabalha bem em equipe, apoia os colegas e mantém a calma mesmo em situações de tensão.',
    detalhe: 'Você é a pessoa que sustenta o time, ouve com atenção e mantém a harmonia. Sente desconforto com mudanças bruscas, conflitos ou pressão excessiva. Sua energia está na constância e no cuidado com as pessoas.',
    medo: 'Mudanças repentinas, conflitos e perda de segurança ou estabilidade.',
    motivacao: 'Segurança, harmonia no ambiente e relações de confiança.',
    valoriza: 'Lealdade, cooperação e previsibilidade nas relações e processos.',
    valor_org: 'Você é o pilar de estabilidade. Sua eficácia é máxima em funções que exigem constância, suporte à equipe e relacionamento de longo prazo. Garante continuidade e um ambiente de trabalho saudável.',
    desenvolver: [
      'ADAPTAÇÃO a mudanças, encarando-as como oportunidades e não ameaças;',
      'POSICIONAMENTO mais assertivo das próprias opiniões e necessidades;',
      'AGILIDADE na tomada de decisão quando o contexto exige rapidez.',
    ],
  },
  C: {
    titulo: 'Analista',
    headline: 'Você é guiado por precisão e qualidade',
    descricao: 'Seu perfil é pautado pela precisão técnica, rigor e lógica. Você busca a perfeição em tudo o que faz, baseando suas ações em fatos e processos bem estruturados, garantindo que o padrão de qualidade final seja inquestionável e livre de erros.',
    detalhe: 'Você é a pessoa que encontra o erro sutil que ninguém mais notou. Sua mente funciona em camadas de lógica e você sente incômodo com afirmações sem evidências ou processos ignorados por "achismo". Sua maior dor é ser criticado por um trabalho que, por descuido alheio, não atingiu seu padrão.',
    medo: 'A crítica ao seu trabalho ou ser exposto por um erro.',
    motivacao: 'A excelência, o conhecimento profundo e o domínio técnico.',
    valoriza: 'Competência técnica e objetividade. Perde o respeito por quem ignora regras, prazos ou age com excesso de emocionalismo.',
    valor_org: 'Você é o guardião da conformidade e da qualidade. Sua eficácia é máxima na análise de dados complexos, auditoria de processos e em qualquer tarefa que exija margem de erro zero. Garante que a empresa evite riscos e entregue com excelência.',
    desenvolver: [
      'ACEITAR que o "suficientemente bom" às vezes basta quando o prazo é determinante;',
      'COMUNICAR-SE de forma mais diplomática, respeitando a sensibilidade dos outros;',
      'DELEGAR tarefas, aceitando métodos diferentes do seu como válidos.',
    ],
  },
}

// ── Cálculo DISC — escala INDEPENDENTE 0-100% por letra ──────────
// Cada letra é medida pela sua intensidade própria, não como fatia.
// Lê a primeira letra de cada resposta ("D — texto" → "D").
export function calcularDISC(respostasDisc) {
  const contagem = { D: 0, I: 0, S: 0, C: 0 }
  let total = 0

  for (const key in respostasDisc) {
    const valor = respostasDisc[key]
    if (typeof valor !== 'string') continue
    const letra = valor.trim().charAt(0).toUpperCase()
    if (contagem.hasOwnProperty(letra)) { contagem[letra]++; total++ }
  }

  if (total === 0) {
    return { D: 0, I: 0, S: 0, C: 0, total: 0, predominante: null, secundario: null, intensidade: null }
  }

  // Escala independente: cada letra vai de um piso ~20% (se não escolhida)
  // até ~95% (se for quase toda escolha). Isso espelha o estilo Mr.Coach,
  // onde os valores não somam 100 e o perfil dominante se destaca.
  const PISO = 18
  const TETO = 95
  const pct = {}
  for (const l of ['D', 'I', 'S', 'C']) {
    const proporcao = contagem[l] / total          // 0 a 1
    pct[l] = Math.round(PISO + proporcao * (TETO - PISO))
  }

  const ordenado = Object.entries(pct).sort((a, b) => b[1] - a[1])
  const predominante = ordenado[0][0]
  const secundario = ordenado[1][0]

  // Define se é monofatorial (uma letra muito dominante) ou combinado
  const diff = ordenado[0][1] - ordenado[1][1]
  const tipo = diff >= 25 ? 'monofatorial' : 'combinado'

  return { ...pct, total, contagem, predominante, secundario, tipo }
}

// ── Fit (compatibilidade DISC × função) ──────────────────────────
export function calcularFit(discPct, funcao) {
  const ideal = PERFIS_FUNCAO[funcao]
  if (!ideal || !discPct || discPct.total === 0) {
    return { fit: 0, nivel: 'Indisponível', leitura: 'Dados insuficientes para calcular o fit.' }
  }
  const letras = ['D', 'I', 'S', 'C']
  // Normaliza ambos para proporção (já que a escala da pessoa é independente)
  const somaPessoa = letras.reduce((a, l) => a + (discPct[l] || 0), 0) || 1
  const somaIdeal  = letras.reduce((a, l) => a + (ideal[l] || 0), 0) || 1
  let distancia = 0
  letras.forEach(l => {
    const p = ((discPct[l] || 0) / somaPessoa) * 100
    const i = ((ideal[l] || 0) / somaIdeal) * 100
    distancia += Math.abs(p - i)
  })
  const fit = Math.max(0, Math.round(100 - (distancia / 200) * 100))

  const idealPred = Object.entries(ideal).filter(([k]) => letras.includes(k)).sort((a, b) => b[1] - a[1])[0][0]
  const pessoaPred = discPct.predominante

  let nivel, leitura
  if (fit >= 80) { nivel = 'Excelente'; leitura = `Perfil ${DISC_INFO[pessoaPred].nome} altamente aderente à função ${funcao}.` }
  else if (fit >= 60) { nivel = 'Bom'; leitura = `Boa aderência à função ${funcao}, com pequenas diferenças em relação ao ideal (${DISC_INFO[idealPred].nome}).` }
  else if (fit >= 40) { nivel = 'Moderado'; leitura = `Aderência parcial. O perfil ${DISC_INFO[pessoaPred].nome} difere do ideal para ${funcao} (${DISC_INFO[idealPred].nome}).` }
  else { nivel = 'Baixo'; leitura = `Perfil ${DISC_INFO[pessoaPred].nome} distante do ideal para ${funcao}. Pode render mais em funções alinhadas ao seu perfil natural.` }

  return { fit, nivel, leitura, idealPred, pessoaPred }
}

export function sugerirFuncoes(discPct, limite = 3) {
  if (!discPct || discPct.total === 0) return []
  return FUNCOES_DISPONIVEIS
    .map(funcao => ({ funcao, ...calcularFit(discPct, funcao) }))
    .sort((a, b) => b.fit - a.fit)
    .slice(0, limite)
}

// ── Monta o relatório (texto fixo do arquétipo predominante) ─────
// Retorna a base que será exibida; a IA pode refinar via iaService.
export function montarRelatorioBase(discPct) {
  if (!discPct || discPct.total === 0) return null
  const pred = discPct.predominante
  const arq = ARQUETIPOS[pred]
  const classificacao = discPct.tipo === 'monofatorial'
    ? `Monofatorial ${pred}`
    : `${pred}${discPct.secundario} — ${DISC_INFO[pred].nome} com ${DISC_INFO[discPct.secundario].nome}`
  return { ...arq, classificacao, predominante: pred, secundario: discPct.secundario, tipo: discPct.tipo }
}

// ── Cálculo de Score (0-10) baseado em Fit DISC + bônus ──────────
// COLABORADOR: 70% fit com o cargo atual + 30% bônus (avaliações + tempo de casa)
// Retorna { score, explicacao, detalhes } — sempre com informativo pro RH.
export function calcularScoreColaborador(colaborador, avaliacoes = []) {
  const disc = colaborador.analise_json?.disc_pct
  if (!disc || disc.total === 0) {
    return {
      score: 0,
      explicacao: 'Sem teste DISC — não é possível calcular o score baseado em perfil.',
      detalhes: [],
    }
  }

  // 1) Tenta casar o cargo com uma função conhecida
  const cargo = colaborador.cargo || ''
  const funcaoMatch = FUNCOES_DISPONIVEIS.find(f =>
    cargo.toLowerCase().includes(f.toLowerCase().split('/')[0].toLowerCase())
  )

  let fit, funcaoUsada, fitTexto
  if (funcaoMatch) {
    const r = calcularFit(disc, funcaoMatch)
    fit = r.fit; funcaoUsada = funcaoMatch
    fitTexto = `Fit ${fit}% com a função ${funcaoMatch} (${r.nivel})`
  } else {
    // cargo não casa com função padrão: usa o melhor fit possível
    const melhor = sugerirFuncoes(disc, 1)[0]
    fit = melhor ? melhor.fit : 50
    funcaoUsada = melhor ? melhor.funcao : null
    fitTexto = melhor
      ? `Cargo sem função padrão — melhor encaixe seria ${melhor.funcao} (${fit}%)`
      : 'Fit não calculável'
  }

  // 2) Bônus de avaliações/elogios (cada registro positivo conta)
  const positivas = avaliacoes.filter(a =>
    a.tipo === 'elogio' || (a.texto && a.texto.trim().length > 0)
  ).length
  const bonusAval = Math.min(1.5, positivas * 0.3)   // até +1.5

  // 3) Bônus por tempo de casa
  const meses = calcularMeses(colaborador.data_admissao)
  const bonusTempo = Math.min(1.5, (meses / 12) * 0.5)  // +0.5 por ano, teto +1.5

  // 4) Composição final (0-10):
  //    - 70% vem do Fit DISC com a função
  //    - 30% vem dos bônus de experiência/reconhecimento (máx 3.0 pontos → escala p/ 3.0)
  const scoreFit   = (fit / 100) * 10                // 0-10
  const bonusTotal = bonusAval + bonusTempo          // 0-3
  const score = +Math.min(10, (scoreFit * 0.7) + (bonusTotal * 0.3 * (10 / 3))).toFixed(1)

  const detalhes = [
    fitTexto,
    positivas > 0
      ? `${positivas} avaliação(ões)/elogio(s) registrados (+${bonusAval.toFixed(1)})`
      : 'Nenhuma avaliação registrada ainda',
    meses > 0
      ? `${formatarTempo(meses)} de casa (+${bonusTempo.toFixed(1)})`
      : 'Tempo de casa não informado',
  ]

  const explicacao = `Score ${score}/10 — 70% baseado no fit de ${fit}% com a função, somado aos sinais de experiência e reconhecimento.`

  return { score, fit, funcao: funcaoUsada, explicacao, detalhes }
}

// CANDIDATO: melhor fit possível (sem histórico)
export function calcularScoreCandidato(candidato) {
  const disc = candidato.analise_json?.disc_pct
  if (!disc || disc.total === 0) {
    return { score: 0, explicacao: 'Sem teste DISC — score indisponível.', detalhes: [] }
  }
  const melhores = sugerirFuncoes(disc, 3)
  const melhor = melhores[0]
  const score = melhor ? +((melhor.fit / 100) * 10).toFixed(1) : 0
  const detalhes = melhores.map(m => `${m.funcao}: ${m.fit}%`)
  const explicacao = melhor
    ? `Score ${score} = melhor encaixe é ${melhor.funcao} (${melhor.fit}%). Perfil ${DISC_INFO[disc.predominante].nome} predominante.`
    : 'Score indisponível.'
  return { score, fit: melhor?.fit || 0, funcao: melhor?.funcao || null, explicacao, detalhes }
}

// Helpers de tempo
function calcularMeses(dataAdmissao) {
  if (!dataAdmissao) return 0
  return Math.max(0, Math.floor((Date.now() - new Date(dataAdmissao)) / (1000 * 60 * 60 * 24 * 30)))
}
function formatarTempo(meses) {
  const anos = Math.floor(meses / 12)
  const m = meses % 12
  if (anos > 0) return `${anos} ano${anos > 1 ? 's' : ''}${m > 0 ? ` e ${m} ${m > 1 ? 'meses' : 'mês'}` : ''}`
  return `${meses} ${meses === 1 ? 'mês' : 'meses'}`
}

// ── Fit contra um CARGO específico (do banco: setores/cargos) ────
// cargo = { nome, disc_d, disc_i, disc_s, disc_c }
// Permite calcular o fit usando o perfil DISC ideal cadastrado por cargo.
export function calcularFitCargo(discPct, cargo) {
  if (!cargo || !discPct || discPct.total === 0) {
    return { fit: 0, nivel: 'Indisponível', leitura: 'Dados insuficientes para calcular o fit.' }
  }
  const ideal = { D: cargo.disc_d ?? 25, I: cargo.disc_i ?? 25, S: cargo.disc_s ?? 25, C: cargo.disc_c ?? 25 }
  const letras = ['D', 'I', 'S', 'C']
  const somaPessoa = letras.reduce((a, l) => a + (discPct[l] || 0), 0) || 1
  const somaIdeal  = letras.reduce((a, l) => a + (ideal[l] || 0), 0) || 1
  let distancia = 0
  letras.forEach(l => {
    const p = ((discPct[l] || 0) / somaPessoa) * 100
    const i = ((ideal[l] || 0) / somaIdeal) * 100
    distancia += Math.abs(p - i)
  })
  const fit = Math.max(0, Math.round(100 - (distancia / 200) * 100))
  const idealPred = letras.map(l => [l, ideal[l]]).sort((a, b) => b[1] - a[1])[0][0]
  const pessoaPred = discPct.predominante

  let nivel, leitura
  if (fit >= 80)      { nivel = 'Excelente'; leitura = `Perfil ${DISC_INFO[pessoaPred].nome} altamente aderente ao cargo ${cargo.nome}.` }
  else if (fit >= 60) { nivel = 'Bom';       leitura = `Boa aderência ao cargo ${cargo.nome}, com pequenas diferenças em relação ao ideal (${DISC_INFO[idealPred].nome}).` }
  else if (fit >= 40) { nivel = 'Moderado';  leitura = `Aderência parcial. O perfil ${DISC_INFO[pessoaPred].nome} difere do ideal para ${cargo.nome} (${DISC_INFO[idealPred].nome}).` }
  else                { nivel = 'Baixo';     leitura = `Perfil ${DISC_INFO[pessoaPred].nome} distante do ideal para ${cargo.nome}.` }

  return { fit, nivel, leitura, idealPred, pessoaPred }
}

// ── Score do colaborador usando o CARGO do banco ─────────────────
// Versão que recebe o objeto cargo (com disc ideal) em vez de adivinhar pelo texto.
export function calcularScoreColaboradorPorCargo(colaborador, cargo, avaliacoes = []) {
  const disc = colaborador.analise_json?.disc_pct
  if (!disc || disc.total === 0) {
    return { score: 0, explicacao: 'Sem teste DISC — não é possível calcular o score baseado em perfil.', detalhes: [] }
  }
  if (!cargo) {
    return { score: 0, explicacao: 'Cargo não definido — defina o setor e cargo para calcular o fit.', detalhes: [] }
  }

  const r = calcularFitCargo(disc, cargo)
  const fit = r.fit
  const fitTexto = `Fit ${fit}% com o cargo ${cargo.nome} (${r.nivel})`

  const positivas = avaliacoes.filter(a => a.tipo === 'elogio' || (a.texto && a.texto.trim().length > 0)).length
  const bonusAval = Math.min(1.5, positivas * 0.3)
  const meses = calcularMeses(colaborador.data_admissao)
  const bonusTempo = Math.min(1.5, (meses / 12) * 0.5)

  const scoreFit = (fit / 100) * 10
  const bonusTotal = bonusAval + bonusTempo
  const score = +Math.min(10, (scoreFit * 0.7) + (bonusTotal * 0.3 * (10 / 3))).toFixed(1)

  const detalhes = [
    fitTexto,
    positivas > 0 ? `${positivas} avaliação(ões)/elogio(s) registrados (+${bonusAval.toFixed(1)})` : 'Nenhuma avaliação registrada ainda',
    meses > 0 ? `${formatarTempo(meses)} de casa (+${bonusTempo.toFixed(1)})` : 'Tempo de casa não informado',
  ]
  const explicacao = `Score ${score}/10 — 70% baseado no fit de ${fit}% com o cargo, somado aos sinais de experiência e reconhecimento.`

  return { score, fit, funcao: cargo.nome, explicacao, detalhes }
}