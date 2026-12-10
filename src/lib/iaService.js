import { supabase } from './supabase'

// A chave da IA NÃO fica mais no navegador: as chamadas passam pela Edge Function `ia-proxy`
// (Supabase), que guarda o secret OPENROUTER_API_KEY, escolhe o modelo (config_sistema.ia_modelo),
// aplica limites de uso e registra o consumo.
async function chamarIA(systemPrompt, userContent, maxTokens = 1200) {
  const { data, error } = await supabase.functions.invoke('ia-proxy', {
    body: { system: systemPrompt, user: userContent, max_tokens: maxTokens, origem: 'people' },
  })
  if (error) {
    let msg = error.message
    try { const j = await error.context.json(); if (j?.erro) msg = j.erro } catch { /* mantém a mensagem padrão */ }
    throw new Error(`Erro IA: ${msg}`)
  }
  if (!data?.texto) throw new Error(data?.erro || 'Erro IA: resposta vazia')
  return data.texto
}

function parseJSON(texto) {
  const match = texto.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('JSON não encontrado na resposta da IA')
  return JSON.parse(match[0])
}

// ── Normaliza skills e score para escala 0-10 ────────────────────
// Trava de segurança: se a IA devolver qualquer valor acima de 10,
// divide por 10 e arredonda. Garante padrão único no sistema inteiro.
function normalizarEscala(resultado) {
  if (!resultado) return resultado
  if (typeof resultado.score_geral === 'number' && resultado.score_geral > 10) {
    resultado.score_geral = Math.round(resultado.score_geral / 10)
  }
  if (resultado.skills && typeof resultado.skills === 'object') {
    for (const k in resultado.skills) {
      const v = Number(resultado.skills[k])
      if (!isNaN(v)) {
        resultado.skills[k] = v > 10 ? Math.round(v / 10) : v
      }
    }
  }
  return resultado
}

// Texto de reforço usado em todos os prompts que geram notas
const REGRA_ESCALA = `
IMPORTANTE: Todas as notas de skills e o score_geral devem estar OBRIGATORIAMENTE numa escala de 0 a 10 (onde 0 = não avaliado e 10 = excelente/referência). NUNCA use escala de 0 a 100. Exemplos válidos: 7, 8, 9. Exemplos INVÁLIDOS: 70, 85, 90.`

// ── 1. Analisar candidato ────────────────────────────────────────

export async function analisarCandidato({ curriculo, pdfBase64, respostas }) {
  const system = `Você é um consultor de RH especializado em escritórios de contabilidade. Retorne SOMENTE JSON válido, sem markdown.`
  const user = `Analise o candidato com base nas respostas da entrevista e no currículo. NÃO atribua notas numéricas de competências (isso é feito pelo teste DISC). Foque na análise qualitativa. Retorne exatamente neste JSON:
{
  "nivel": "iniciante|medio|avancado",
  "habilidades": ["h1","h2","h3"],
  "pontos_fracos": ["p1","p2"],
  "area_indicada": "área da contabilidade mais indicada (Fiscal, Contábil, DP, Comercial, etc)",
  "perfil": "resumo comportamental em 2-3 frases",
  "resumo": "análise executiva em 3-4 frases",
  "riscos": "principais riscos",
  "recomendacao": "recomendação de encaixe"
}

CURRÍCULO: ${curriculo || '(não fornecido)'}
${pdfBase64 ? 'NOTA: PDF do currículo disponível.' : ''}
RESPOSTAS DA ENTREVISTA:
1. Interesse na Soma Prime (motivação): ${respostas?.motivacao || ''}
2. Maior objetivo profissional: ${respostas?.objetivo || ''}
3. Situação em que superou um desafio importante: ${respostas?.ambiente || ''}
4. Atividades que executa com mais facilidade e confiança: ${respostas?.pontos_fortes || ''}
5. O que busca desenvolver profissionalmente: ${respostas?.dificuldades || ''}
6. Maior diferencial (segundo gestor/colegas): ${respostas?.diferencial || ''}`
  return parseJSON(await chamarIA(system, user))
}

// ── 2. Analisar perfil do colaborador ────────────────────────────

export async function analisarPerfilColaborador(colaborador) {
  const system = `Você é consultor sênior de RH. Retorne SOMENTE JSON válido, sem markdown.${REGRA_ESCALA}`
  const user = `Analise o colaborador e retorne exatamente neste JSON:
{
  "skills": {
    "comunicacao":0,"relacionamento_cliente":0,"trabalho_equipe":0,
    "lideranca":0,"organizacao":0,"execucao":0,"proatividade":0,
    "resiliencia":0,"facilidade_aprendizado":0,"autodidata":0,
    "vendas":0,"visao_estrategica":0
  },
  "score_geral": 0,
  "perfil_ia": "análise comportamental em 4-5 frases",
  "perfil_campo": "apto|parcialmente apto|não indicado",
  "perfil_atendimento": "apto|parcialmente apto|não indicado",
  "perfil_execucao": "apto|parcialmente apto|não indicado",
  "perfil_lideranca": "apto|parcialmente apto|não indicado",
  "perfil_prova_fogo": "apto|parcialmente apto|não indicado",
  "pontos_fortes": ["item1","item2","item3"],
  "pontos_desenvolver": ["item1","item2"],
  "recomendacao_cargo": "cargo ideal"
}
${REGRA_ESCALA}

Nome: ${colaborador.nome} | Cargo: ${colaborador.cargo || ''} | Depto: ${colaborador.departamento || ''}
Admissão: ${colaborador.data_admissao || ''} | Objetivo: ${colaborador.objetivo_profissional || ''}
Avaliações: ${colaborador.avaliacoes || '(nenhuma)'}
Elogios: ${colaborador.elogios || '(nenhum)'}
PDI: ${colaborador.pdi || '(não preenchido)'}`
  return normalizarEscala(parseJSON(await chamarIA(system, user, 1500)))
}

// ── 3. Gerar snapshot IA ─────────────────────────────────────────

export async function analisarSnapshot(colaborador, skills, avaliacoes, pdi) {
  const system = `Você é analista sênior de RH. Retorne SOMENTE JSON válido, sem markdown.`
  const user = `Analise o colaborador e retorne exatamente neste JSON:
{
  "resumo": "máximo 5 linhas sobre perfil atual",
  "pontos_fortes": ["ponto1","ponto2","ponto3"],
  "pontos_fracos": ["ponto1","ponto2"],
  "risco": "low|medium|high",
  "justificativa_risco": "explicação do risco",
  "recomendacao": "próximos passos"
}

Nome: ${colaborador.nome} | Cargo: ${colaborador.cargo || ''}
Tempo de casa: ${calcularTempo(colaborador.data_admissao)}
Skills: ${JSON.stringify(skills)}
Avaliações: ${(avaliacoes || []).map(a => a.texto).join(' | ')}
PDI: ${pdi || '(não preenchido)'}`
  return parseJSON(await chamarIA(system, user))
}

// ── 4. Comparar snapshots ────────────────────────────────────────

export async function compararSnapshots(snapshotAntigo, snapshotAtual, colaborador) {
  const system = `Você é analista de RH. Retorne SOMENTE JSON válido, sem markdown.`
  const user = `Compare os dois momentos do colaborador e retorne exatamente neste JSON:
{
  "evolucao_geral": "melhorou|piorou|estavel",
  "resumo_evolucao": "2-3 frases sobre a evolução",
  "melhorias": ["item1","item2"],
  "quedas": ["item1","item2"],
  "recomendacao_acao": "o que fazer agora"
}

Colaborador: ${colaborador.nome}

SNAPSHOT ANTIGO (${snapshotAntigo.snapshot_date}):
Score: ${snapshotAntigo.overall_score}
Skills: ${JSON.stringify(snapshotAntigo.skills_snapshot)}

SNAPSHOT ATUAL (${snapshotAtual.snapshot_date}):
Score: ${snapshotAtual.overall_score}
Skills: ${JSON.stringify(snapshotAtual.skills_snapshot)}`
  return parseJSON(await chamarIA(system, user))
}

// ── 5. Interpretar busca ─────────────────────────────────────────

export async function interpretarBusca(textoBusca) {
  const system = `Converta buscas de RH em JSON estruturado. Retorne SOMENTE JSON válido.`
  const user = `Converta: "${textoBusca}"
Retorne exatamente:
{
  "nivel": "iniciante|medio|avancado|qualquer",
  "area": "área ou vazio",
  "skills_desejadas": {
    "comunicacao":0.0,"organizacao":0.0,"lideranca":0.0,
    "tecnico":0.0,"proatividade":0.0
  },
  "score_minimo": 0,
  "descricao_interpretada": "frase resumindo"
}
NOTA: score_minimo deve estar na escala de 0 a 10.`
  return parseJSON(await chamarIA(system, user))
}

// ── 6. Analisar respostas de formulário ──────────────────────────

export async function analisarRespostasFormulario(formulario, perguntas, respostas, colaborador) {
  const isDisc = formulario.titulo.toLowerCase().includes('disc')

  const respostasTexto = respostas.map((r, i) => {
    const pergunta = perguntas.find(p => p.id === r.pergunta_id)
    return `${i + 1}. ${pergunta?.texto || ''}\nResposta: ${r.resposta_opcao || r.resposta_texto || ''}`
  }).join('\n\n')

  const system = `Você é especialista em psicologia organizacional e análise comportamental.
Retorne SOMENTE JSON válido, sem markdown, sem texto adicional.`

  const user = isDisc ? `
Analise as respostas do teste DISC e retorne exatamente neste JSON:
{
  "perfil_predominante": "D — Dominância|I — Influência|S — Estabilidade|C — Conformidade",
  "perfil_secundario": "segundo perfil mais forte",
  "descricao": "descrição do perfil em 4-5 frases",
  "pontos_fortes": ["ponto1","ponto2","ponto3"],
  "pontos_atencao": ["ponto1","ponto2"],
  "estilo_comunicacao": "como essa pessoa prefere se comunicar",
  "estilo_lideranca": "como essa pessoa lidera ou segue",
  "recomendacao_gestao": "como o gestor deve lidar com esse perfil",
  "compatibilidade_cargo": "análise de fit com o cargo atual"
}

Colaborador: ${colaborador?.nome || 'não informado'} | Cargo: ${colaborador?.cargo || ''}

RESPOSTAS:
${respostasTexto}` : `
Analise as respostas do teste de Eneagrama e retorne exatamente neste JSON:
{
  "perfil_predominante": "Tipo X — Nome do tipo",
  "asa": "asa identificada",
  "descricao": "descrição do tipo em 4-5 frases",
  "pontos_fortes": ["ponto1","ponto2","ponto3"],
  "pontos_atencao": ["ponto1","ponto2"],
  "motivacao_central": "o que motiva profundamente essa pessoa",
  "medo_central": "o medo central desse tipo",
  "recomendacao_gestao": "como o gestor deve lidar com esse perfil",
  "compatibilidade_cargo": "análise de fit com o cargo atual"
}

Colaborador: ${colaborador?.nome || 'não informado'} | Cargo: ${colaborador?.cargo || ''}

RESPOSTAS:
${respostasTexto}`

  const texto = await chamarIA(system, user, 1500)
  return parseJSON(texto)
}

// ── 6b. Recuperação: gera o Eneagrama a partir das respostas JÁ SALVAS ──
// Usa o formato de `respostas_testes` (itens com texto + resposta),
// sem precisar reconstruir formulário/perguntas por ID.
// Útil quando o candidato respondeu mas a análise de IA falhou na hora
// (ex: modelo fora do ar) e as respostas cruas ficaram guardadas.
export async function analisarEneagramaDeRespostasSalvas(nomeCandidato, itensRespostas) {
  const respostasTexto = itensRespostas
    .map((item, i) => `${i + 1}. ${item.texto}\nResposta: ${item.resposta}`)
    .join('\n\n')

  const system = `Você é especialista em psicologia organizacional e análise comportamental.
Retorne SOMENTE JSON válido, sem markdown, sem texto adicional.`

  const user = `
Analise as respostas do teste de Eneagrama e retorne exatamente neste JSON:
{
  "perfil_predominante": "Tipo X — Nome do tipo",
  "asa": "asa identificada",
  "descricao": "descrição do tipo em 4-5 frases",
  "pontos_fortes": ["ponto1","ponto2","ponto3"],
  "pontos_atencao": ["ponto1","ponto2"],
  "motivacao_central": "o que motiva profundamente essa pessoa",
  "medo_central": "o medo central desse tipo",
  "recomendacao_gestao": "como o gestor deve lidar com esse perfil",
  "compatibilidade_cargo": "análise de fit com o cargo atual"
}

Candidato: ${nomeCandidato || 'não informado'}

RESPOSTAS:
${respostasTexto}`

  const texto = await chamarIA(system, user, 1500)
  return parseJSON(texto)
}

export async function analisarPerfilComportamental(colaborador, disc, eneagrama, anotacoes) {
  const system = `Você é especialista em psicologia organizacional e RH. Retorne SOMENTE JSON válido, sem markdown.`
  const user = `Cruze os resultados de DISC e Eneagrama e gere uma análise integrada do perfil comportamental.
Retorne exatamente neste JSON:
{
  "resumo_executivo": "3-4 frases cruzando DISC e Eneagrama",
  "estilo_trabalho": "como essa pessoa trabalha no dia a dia",
  "pontos_fortes": ["ponto1","ponto2","ponto3"],
  "pontos_atencao": ["ponto1","ponto2"],
  "como_motivar": "o que energiza essa pessoa",
  "como_comunicar": "como se comunicar com ela",
  "cargo_ideal": "perfil de cargo que mais combina",
  "recomendacao_gestao": "orientação para o gestor"
}

Colaborador: ${colaborador.nome} | Cargo: ${colaborador.cargo || ''}

DISC: ${disc ? JSON.stringify(disc) : 'não realizado'}
ENEAGRAMA: ${eneagrama ? JSON.stringify(eneagrama) : 'não realizado'}
ANOTAÇÕES RH: ${anotacoes?.map(a => a.texto).join(' | ') || 'nenhuma'}`
  return parseJSON(await chamarIA(system, user, 1500))
}

// ── 8. Análise completa do candidato ────────────────────────────

export async function analisarCandidatoCompleto(candidato) {
  const analise  = candidato.analise_json || {}
  const disc     = analise.disc
  const eneagrama = analise.eneagrama
  const respostas = candidato.respostas_json || {}
  const skills   = candidato.skills_json || {}

  const system = `Você é um consultor sênior de RH altamente analítico da Soma Prime Contabilidade.
Sua missão é gerar um dossiê completo e profissional de um candidato, cruzando todas as informações disponíveis.
Seja objetivo, analítico e profissional. Use linguagem corporativa clara.
Retorne SOMENTE JSON válido, sem markdown, sem texto adicional.`

  const user = `Gere uma análise completa e aprofundada deste candidato cruzando TODAS as informações disponíveis.

Retorne exatamente neste JSON:
{
  "resumo_executivo": "Parágrafo de 4-5 frases resumindo quem é esse candidato profissionalmente, seu perfil e potencial",
  "fit_vaga": {
    "area_recomendada": "área mais indicada",
    "nivel_compatibilidade": "Alto|Médio|Baixo",
    "justificativa": "2-3 frases explicando o fit"
  },
  "perfil_comportamental": {
    "descricao": "Como esse candidato age no trabalho cruzando DISC e Eneagrama em 3-4 frases",
    "estilo_trabalho": "como trabalha no dia a dia",
    "como_motivar": "o que energiza e motiva essa pessoa",
    "como_comunicar": "como se comunicar efetivamente com ela",
    "ambiente_ideal": "que tipo de ambiente ela prospera"
  },
  "pontos_fortes": ["ponto forte 1","ponto forte 2","ponto forte 3","ponto forte 4"],
  "pontos_atencao": ["ponto de atenção 1","ponto de atenção 2","ponto de atenção 3"],
  "analise_entrevista": "Análise das respostas da entrevista em 3-4 frases — coerência, autoconhecimento, objetividade",
  "analise_comportamental": "Cruzamento entre DISC e Eneagrama em 3-4 frases — como se complementam ou contradizem",
  "riscos": ["risco 1","risco 2"],
  "diferenciais": ["diferencial 1","diferencial 2","diferencial 3"],
  "recomendacao_final": {
    "decisao": "Avançar para entrevista|Banco de talentos|Não recomendado",
    "justificativa": "2-3 frases justificando a decisão",
    "proximos_passos": "o que fazer com esse candidato"
  }
}

CANDIDATO: ${candidato.nome}
ÁREA INDICADA: ${analise.area_indicada || respostas.area || 'não informada'}
NÍVEL: ${candidato.nivel || 'não informado'}
SCORE: ${candidato.score_geral || 0}/10

SKILLS AVALIADAS:
${Object.entries(skills).map(([k,v]) => `- ${k}: ${v}/10`).join('\n') || '(não avaliadas)'}

RESPOSTAS DA ENTREVISTA:
- Interesse na Soma Prime (motivação): ${respostas.motivacao || '(não respondido)'}
- Maior objetivo profissional: ${respostas.objetivo || '(não respondido)'}
- Situação em que superou um desafio: ${respostas.ambiente || '(não respondido)'}
- Atividades que executa com mais facilidade: ${respostas.pontos_fortes || '(não respondido)'}
- O que busca desenvolver profissionalmente: ${respostas.dificuldades || '(não respondido)'}
- Maior diferencial (segundo gestor/colegas): ${respostas.diferencial || '(não respondido)'}

PERFIL DISC: ${disc ? `${disc.perfil_predominante} (secundário: ${disc.perfil_secundario || 'não identificado'})
Descrição: ${disc.descricao || ''}
Pontos fortes DISC: ${disc.pontos_fortes?.join(', ') || ''}
Pontos atenção DISC: ${disc.pontos_atencao?.join(', ') || ''}` : '(não realizado)'}

PERFIL ENEAGRAMA: ${eneagrama ? `${eneagrama.perfil_predominante} (asa: ${eneagrama.asa || 'não identificada'})
Descrição: ${eneagrama.descricao || ''}
Motivação: ${eneagrama.motivacao_central || ''}
Medo: ${eneagrama.medo_central || ''}` : '(não realizado)'}

ANÁLISE IA PRÉVIA: ${analise.perfil || analise.resumo || '(nenhuma)'}`

  return parseJSON(await chamarIA(system, user, 2000))
}

// ── Helper ───────────────────────────────────────────────────────

function calcularTempo(dataAdmissao) {
  if (!dataAdmissao) return 'não informado'
  const meses = Math.floor((Date.now() - new Date(dataAdmissao)) / (1000 * 60 * 60 * 24 * 30))
  const anos = Math.floor(meses / 12)
  const m = meses % 12
  return anos > 0 ? `${anos} ano${anos > 1 ? 's' : ''} e ${m} meses` : `${meses} meses`
}

// ── 9. Análise completa do colaborador ──────────────────────────

export async function analisarColaboradorCompleto(colaborador, avaliacoes, snapshots) {
  const analise  = colaborador.analise_json || {}
  const disc     = analise.disc
  const discPct  = analise.disc_pct
  const eneagrama = analise.eneagrama
  const anotacoes = analise.anotacoes || []

  const system = `Você é um consultor sênior de RH e psicologia organizacional da Soma Prime Contabilidade.
Sua missão é gerar o dossiê mais completo, profissional e analítico possível de um colaborador.
Baseie a análise no perfil comportamental (DISC e Eneagrama), na adequação à função (fit), nas avaliações recebidas e no histórico.
NÃO invente notas de competências técnicas — a avaliação é comportamental e de adequação ao cargo, não de habilidades técnicas pontuais.
Seja objetivo, analítico, profissional e empático. Use linguagem corporativa clara e direta.
Retorne SOMENTE JSON válido, sem markdown, sem texto adicional.`

  const user = `Gere uma análise executiva completa e aprofundada deste colaborador cruzando as informações comportamentais, de fit e de avaliações disponíveis.

Retorne exatamente neste JSON:
{
  "resumo_executivo": "Parágrafo de 5-6 frases descrevendo quem é esse colaborador, seu perfil comportamental, estilo de trabalho e potencial",
  "perfil_comportamental": {
    "descricao": "Como DISC e Eneagrama se cruzam e descrevem esse colaborador em 4-5 frases",
    "estilo_trabalho": "Como essa pessoa trabalha no dia a dia",
    "como_motivar": "O que energiza e motiva essa pessoa",
    "como_comunicar": "Como se comunicar efetivamente com ela",
    "ambiente_ideal": "Em que tipo de ambiente ela prospera",
    "estilo_lideranca": "Como lidera ou prefere ser liderada"
  },
  "adequacao_funcao": {
    "analise": "Análise da adequação do perfil DISC ao cargo atual em 2-3 frases — o perfil combina com a função?",
    "pontos_alinhados": ["aspecto do perfil que combina com a função 1","aspecto 2"],
    "pontos_tensao": ["aspecto do perfil que gera atrito com a função, se houver"]
  },
  "perfis_atuacao": {
    "melhor_perfil": "qual tipo de atuação é a mais indicada para esse perfil DISC e por quê",
    "analise": "análise dos perfis de atuação em 3-4 frases cruzando com DISC e Eneagrama"
  },
  "pontos_fortes": ["ponto forte 1","ponto forte 2","ponto forte 3","ponto forte 4","ponto forte 5"],
  "pontos_atencao": ["ponto de atenção 1","ponto de atenção 2","ponto de atenção 3"],
  "diferenciais": ["diferencial único 1","diferencial único 2","diferencial único 3"],
  "riscos_retencao": ["risco de retenção 1","risco de retenção 2"],
  "evolucao_historica": "Análise da evolução baseada nos dados históricos disponíveis em 2-3 frases",
  "analise_avaliacoes": "O que as avaliações e elogios recebidos revelam sobre esse colaborador em 2-3 frases",
  "potencial_lideranca": {
    "nivel": "Alto|Médio|Baixo|Não identificado",
    "justificativa": "2-3 frases sobre o potencial de liderança baseado no perfil comportamental"
  },
  "recomendacoes": {
    "cargo_ideal": "cargo ou área mais indicada para esse perfil DISC",
    "acoes_imediatas": ["ação 1","ação 2","ação 3"],
    "pdi_sugerido": "sugestão de PDI baseada na análise comportamental completa em 3-4 frases",
    "mensagem_gestor": "mensagem direta ao gestor sobre como potencializar esse colaborador"
  }
}

COLABORADOR: ${colaborador.nome}
CARGO: ${colaborador.cargo || 'não informado'}
DEPARTAMENTO: ${colaborador.departamento || 'não informado'}
STATUS: ${colaborador.status || 'ativo'}
TEMPO DE CASA: ${calcularTempo(colaborador.data_admissao)}
OBJETIVO PROFISSIONAL: ${colaborador.objetivo_profissional || 'não informado'}
MAIOR SONHO: ${colaborador.maior_sonho || 'não informado'}
ESCOLARIDADE: ${colaborador.escolaridade || 'não informada'}
PDI ATUAL: ${colaborador.pdi || 'não preenchido'}

PERFIL DISC (percentuais): ${discPct && discPct.total > 0
  ? `D=${discPct.D}% I=${discPct.I}% S=${discPct.S}% C=${discPct.C}% | Predominante: ${discPct.predominante}, Secundário: ${discPct.secundario || '—'}`
  : '(percentuais não calculados)'}

PERFIL DISC (descritivo): ${disc ? `${disc.perfil_predominante} (secundário: ${disc.perfil_secundario || 'não identificado'})
Descrição: ${disc.descricao || ''}
Pontos fortes: ${disc.pontos_fortes?.join(', ') || ''}
Pontos atenção: ${disc.pontos_atencao?.join(', ') || ''}
Recomendação: ${disc.recomendacao_gestao || ''}` : '(não realizado)'}

PERFIL ENEAGRAMA: ${eneagrama ? `${eneagrama.perfil_predominante} (asa: ${eneagrama.asa || 'não identificada'})
Descrição: ${eneagrama.descricao || ''}
Motivação: ${eneagrama.motivacao_central || ''}
Medo: ${eneagrama.medo_central || ''}
Recomendação: ${eneagrama.recomendacao_gestao || ''}` : '(não realizado)'}

ANÁLISE INTEGRADA DISC+ENEAGRAMA: ${analise.analise_integrada?.resumo_executivo || '(não gerada)'}

AVALIAÇÕES E ELOGIOS RECEBIDOS:
${avaliacoes?.length > 0 ? avaliacoes.map(a => `[${a.tipo}] ${a.autor?.nome || ''}: ${a.texto}`).join('\n') : '(nenhuma avaliação)'}

OBSERVAÇÕES COMPORTAMENTAIS DO RH:
${anotacoes.length > 0 ? anotacoes.map(a => `[${a.autor}]: ${a.texto}`).join('\n') : '(nenhuma observação)'}

HISTÓRICO (últimos snapshots):
${snapshots?.length > 0 ? snapshots.slice(0,3).map(s => `- ${s.snapshot_date}: cargo ${s.cargo || 'mesmo'}`).join('\n') : '(sem histórico)'}

ANÁLISE PRÉVIA DA IA: ${analise.perfil_ia || '(nenhuma)'}`

  return parseJSON(await chamarIA(system, user, 2500))
}

// ── 10. Refinar relatório DISC (texto fixo + IA contábil) ────────
// Recebe o DISC calculado e o arquétipo base; a IA personaliza para
// o contexto de contabilidade e para a função da pessoa.
export async function refinarRelatorioDISC(discPct, arquetipoBase, contexto = {}) {
  const { nome = '', funcao = '', tipoPessoa = 'colaborador' } = contexto

  const system = `Você é um consultor sênior de RH e psicologia organizacional especializado em ESCRITÓRIOS DE CONTABILIDADE.
Sua tarefa é personalizar um relatório DISC para o contexto contábil da Soma Prime.
Use linguagem profissional, acolhedora e objetiva, em segunda pessoa ("você").
Baseie-se no arquétipo fornecido, mas adapte ao contexto da contabilidade e à função.
Retorne SOMENTE JSON válido, sem markdown.`

  const user = `Personalize o relatório DISC para este contexto contábil.

PESSOA: ${nome || '(candidato/colaborador)'} | Função/área: ${funcao || 'não definida'} | Tipo: ${tipoPessoa}

PERFIL DISC (escala independente 0-100):
- Dominância (D): ${discPct.D}%
- Influência (I): ${discPct.I}%
- Estabilidade (S): ${discPct.S}%
- Conformidade (C): ${discPct.C}%
Predominante: ${discPct.predominante} | Secundário: ${discPct.secundario} | Tipo: ${discPct.tipo}

ARQUÉTIPO BASE: ${arquetipoBase.titulo} — ${arquetipoBase.headline}
Descrição base: ${arquetipoBase.descricao}

Retorne exatamente neste JSON, adaptando ao contexto contábil e à função "${funcao}":
{
  "headline": "frase de impacto sobre o perfil (1 linha)",
  "descricao": "2 parágrafos descrevendo o perfil aplicado ao dia a dia de uma contabilidade",
  "drivers": {
    "medo": "maior medo comportamental",
    "motivacao": "principal motivação",
    "valoriza": "o que valoriza nos outros e no trabalho"
  },
  "valor_organizacao": "parágrafo sobre o valor dessa pessoa para um escritório contábil, citando funções onde rende mais",
  "diagnostico_desenvolvimento": ["ponto de desenvolvimento 1","ponto 2","ponto 3"],
  "fit_funcao": "análise de 2-3 frases sobre a aderência desse perfil à função ${funcao || 'atual'} num escritório contábil"
}`

  return parseJSON(await chamarIA(system, user, 1800))
}

// ── 11. Indicar talentos internos (buscador por IA) ─────────────
// Recebe a descrição do que o RH procura + lista de colaboradores
// (com DISC e cargo) e retorna os melhores indicados com justificativa.
export async function indicarTalentos(descricaoBusca, colaboradores) {
  const system = `Você é um consultor sênior de RH especializado em ESCRITÓRIOS DE CONTABILIDADE da Soma Prime.
Sua tarefa é indicar, entre os colaboradores fornecidos, os MAIS adequados para o que o gestor procura.
Baseie-se no perfil DISC, cargo atual e dados de cada um. Seja objetivo e justifique tecnicamente.
Retorne SOMENTE JSON válido, sem markdown.`

  const lista = colaboradores.map(c => {
    const d = c.analise_json?.disc_pct
    const discTxt = d && d.total > 0
      ? `D${d.D} I${d.I} S${d.S} C${d.C} (predominante ${d.predominante})`
      : 'sem DISC'
    return `- ID:${c.id} | ${c.nome} | cargo: ${c.cargo || 'não definido'} | DISC: ${discTxt} | score: ${c.score_geral || 0}/10`
  }).join('\n')

  const user = `O gestor procura: "${descricaoBusca}"

COLABORADORES DISPONÍVEIS:
${lista}

Analise e retorne os 3 a 5 melhores indicados, do mais ao menos adequado, neste JSON:
{
  "interpretacao": "1 frase resumindo o que o gestor está buscando",
  "indicados": [
    {
      "id": "id do colaborador",
      "nome": "nome",
      "adequacao": "Alta|Média|Baixa",
      "justificativa": "2-3 frases explicando por que essa pessoa se encaixa, citando DISC e perfil"
    }
  ],
  "observacao": "observação geral ou alerta, se houver (ex: ninguém ideal, sugerir contratação externa)"
}`

  return parseJSON(await chamarIA(system, user, 2000))
}