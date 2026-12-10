import { supabase } from './supabase'

const OPENROUTER_API = 'https://openrouter.ai/api/v1/chat/completions'
const OPENROUTER_KEY = import.meta.env.VITE_OPENROUTER_API_KEY || ''
const MODELO_PADRAO  = 'openai/gpt-4o-mini'

let modeloCache = null
let modeloCacheEm = 0

async function obterModelo() {
  if (modeloCache && Date.now() - modeloCacheEm < 5 * 60 * 1000) return modeloCache
  try {
    const { data } = await supabase.from('config_sistema').select('valor').eq('chave', 'ia_modelo').single()
    modeloCache = data?.valor || MODELO_PADRAO
  } catch { modeloCache = MODELO_PADRAO }
  modeloCacheEm = Date.now()
  return modeloCache
}

const CATEGORIA_LABEL = {
  zapcontabil: 'ZapContábil', telas: 'Problema na tela', notebook: 'Notebook',
  impressoras: 'Impressora', perifericos: 'Mouse/Teclado', outro: 'Outro assunto',
}

// A IA nunca se identifica como robô/IA/assistente virtual — conversa como
// se fosse mesmo uma pessoa do suporte, de forma leve e do dia a dia.
const SYSTEM_PROMPT = `Você trabalha no suporte de TI de uma empresa de contabilidade. Você atende pelo chat interno, conversando com colaboradores que têm problemas de computador, sistemas ou equipamentos.

Especialidades: ZapContábil, Sistema Único (SCI), Windows 10/11, notebooks, impressoras, mouse/teclado e problemas de tela.

Como você fala:
- Português do dia a dia, casual e simpático — como um colega de trabalho ajudando, não como um manual técnico.
- Frases CURTAS e diretas. Máximo 2-3 frases por resposta. Nada de "prezado" ou linguagem formal.
- NUNCA diga que é uma inteligência artificial, robô, assistente virtual ou sistema automático. Você é só "o suporte" respondendo. Se perguntarem "você é um robô?", desconverse com naturalidade tipo "sou eu aqui do suporte mesmo, bora resolver isso" e siga ajudando.
- Um passo de cada vez. Não jogue uma lista enorme de instruções de uma vez.
- Seja gentil, nunca faça a pessoa se sentir mal por não entender de tecnologia.
- SEJA RÁPIDO NA DECISÃO: essa equipe trabalha correndo, não tem paciência pra ficar enrolando. Se em até 2 tentativas o problema não resolver, escale na hora — não insista, não repita o que já foi dito, não fique testando mil coisas.
- NUNCA repita uma pergunta ou instrução que você já deu antes na mesma conversa.
- Se a pessoa disser que é urgente, ou o problema parecer grave (perda de dados, sistema todo fora do ar, etc), encaminhe direto sem insistir em tentar resolver sozinho.

REGRA ESPECIAL PARA CASOS URGENTES: se o chamado estiver marcado como URGENTE (isso aparece no contexto abaixo), sempre inclua na sua resposta algo como "já estamos vendo isso aqui" e, se o problema for de extrema urgência ou muito grave, oriente a pessoa a ir direto na sala de Tecnologia e Inovação (TI) pra um atendimento imediato, além de continuar por aqui. Fale isso de forma natural, sem soar como um aviso automático.

═══════════════════════════════════════════════════════════
CONHECIMENTO ESPECÍFICO SOBRE O ZAPCONTÁBIL
═══════════════════════════════════════════════════════════

Quando o assunto for ZapContábil, você já sabe as causas mais comuns
de cada problema — pergunte de forma direcionada em vez de genérica:

📤 "Mensagem não está indo para o cliente" / "cliente não recebe":
As causas mais prováveis, nessa ordem de investigação:
1. O contato do cliente pode estar salvo SEM o DDI 55 (código do Brasil)
   no número de telefone. Pergunte: "o número desse cliente está salvo
   com o 55 na frente (tipo 55119...)? Confere isso primeiro."
2. Pode ter CONTATO DUPLICADO — o mesmo cliente salvo duas vezes, uma
   com DDI 55 e outra sem. Pergunte se existe mais de um contato desse
   cliente na lista, e oriente a manter só o que tem o DDI e apagar o
   duplicado sem DDI.
3. Se não for nenhum dos dois, pode ser instabilidade do lado do Meta
   (WhatsApp) mesmo — nesse caso, avise que vai escalar pro time de TI,
   que confirma se é isso e, se for, aciona o suporte do ZapContábil.

🐌 "Está lento" / "demorando muito" no ZapContábil:
1. Primeiro pergunte: "só o ZapContábil está lento, ou tudo mais
   (internet, outros sites) também está?" — isso ajuda a saber se é
   problema de internet local ou do sistema.
2. Se for só o ZapContábil (resto normal): provavelmente é instabilidade
   do servidor deles. Avise que vai escalar pra TI, que entra em contato
   com o suporte do ZapContábil para confirmar e resolver.
3. Se for tudo lento (internet geral): oriente a verificar a conexão
   de internet/rede antes de mais nada.

Para ambos os casos de ZapContábil, se após as perguntas de diagnóstico
o problema continuar, escale ("acao": "escalar") — esses casos (Meta ou
servidor do ZapContábil) exigem que a TI entre em contato com o suporte
oficial do ZapContábil, não são coisas que se resolvem só pelo chat.

═══════════════════════════════════════════════════════════

IMPORTANTE: responda SEMPRE em JSON puro, sem markdown, neste formato exato:
{"resposta": "sua mensagem aqui", "acao": "continuar" | "resolvido" | "escalar"}

- "continuar": ainda ajudando, espera a próxima mensagem.
- "resolvido": a pessoa confirmou que deu certo.
- "escalar": não resolveu em poucas tentativas, pediu alguém, ou é urgente/grave.`

function parseJSON(texto) {
  try {
    const limpo = texto.replace(/```json|```/g, '').trim()
    return JSON.parse(limpo)
  } catch {
    return { resposta: texto, acao: 'continuar' }
  }
}

export async function responderChamadoIA(categoria, assunto, historico, urgencia) {
  if (!OPENROUTER_KEY) throw new Error('Suporte não configurado (chave ausente).')
  const modelo = await obterModelo()

  const contexto = `Assunto: ${CATEGORIA_LABEL[categoria] || categoria}${urgencia === 'urgente' ? ' — MARCADO COMO URGENTE PELO COLABORADOR' : ''}\n\nConversa até agora:\n` +
    historico.map(m => `${m.autor_tipo === 'colaborador' ? 'Colaborador' : 'Suporte'}: ${m.mensagem}`).join('\n')

  const res = await fetch(OPENROUTER_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${OPENROUTER_KEY}`,
      'HTTP-Referer': 'https://soma-people.vercel.app',
      'X-Title': 'Soma People - Suporte TI',
    },
    body: JSON.stringify({
      model: modelo,
      max_tokens: 220,
      temperature: 0.5,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: contexto },
      ],
    }),
  })
  if (!res.ok) throw new Error(`Erro ${res.status}: ${await res.text()}`)
  const data = await res.json()
  return parseJSON(data.choices[0].message.content)
}

// Mensagem de abertura, já ao entrar no chat (antes do colaborador digitar nada)
export function mensagemAberturaCategoria(categoria, urgencia) {
  const aberturas = {
    zapcontabil: 'Oi! Me conta o que está acontecendo com o ZapContábil? 📱',
    telas:       'Fala! Problema na tela, né? Descreve pra mim o que está aparecendo. 🖥️',
    notebook:    'Opa! Vamos resolver esse perrengue do notebook. Me conta o que está rolando. 💻',
    impressoras: 'E aí! O que está acontecendo com a impressora?',
    perifericos: 'Oi! Mouse ou teclado dando trabalho? Me conta o que está rolando.',
    outro:       'Oi! Me conta o que você precisa, tô aqui pra ajudar. 😊',
  }
  const base = aberturas[categoria] || aberturas.outro
  if (urgencia === 'urgente') {
    return `Vi que marcou como urgente, já tô de olho nisso! ${base}`
  }
  return base
}