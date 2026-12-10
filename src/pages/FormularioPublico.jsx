import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { analisarRespostasFormulario } from '../lib/iaService'
import { calcularDISC } from '../lib/discService'
import styles from './FormularioPublico.module.css'

export default function FormularioPublico() {
  const { slug } = useParams()
  const [etapa, setEtapa] = useState('identificacao')
  const [formulario, setFormulario] = useState(null)
  const [perguntas, setPerguntas] = useState([])
  const [respostas, setRespostas] = useState({})
  const [perguntaAtual, setPerguntaAtual] = useState(0)
  const [loading, setLoading] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [respondente, setRespondente] = useState({ nome: '', whatsapp: '' })
  const [colaboradorId, setColaboradorId] = useState(null)

  useEffect(() => { carregar() }, [slug])

  async function carregar() {
    setLoading(true)
    const { data: f } = await supabase
      .from('formularios').select('*')
      .eq('id', slug).eq('publico', true).eq('ativo', true)
      .single()
    if (!f) { setErro('Formulário não encontrado ou indisponível.'); setLoading(false); return }
    setFormulario(f)
    const { data: p } = await supabase
      .from('formulario_perguntas').select('*')
      .eq('formulario_id', f.id).order('ordem')
    setPerguntas(p ?? [])
    setLoading(false)
  }

  function normalizarWhatsapp(numero) {
    const digits = numero.replace(/\D/g, '')
    return digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits
  }

  function whatsappsIguais(a, b) {
    return normalizarWhatsapp(a).slice(-8) === normalizarWhatsapp(b).slice(-8)
  }

  function ehFormularioDisc() {
    return (formulario?.titulo || '').toLowerCase().includes('disc')
  }

  async function identificar() {
    if (!respondente.nome.trim() || !respondente.whatsapp.trim()) {
      setErro('Preencha seu nome e WhatsApp.'); return
    }
    setErro('')
    const whatsapp = normalizarWhatsapp(respondente.whatsapp)

    // Verifica duplicata
    const { data: convitesExistentes } = await supabase
      .from('formulario_convites').select('id, email_destinatario')
      .eq('formulario_id', formulario.id).eq('status', 'respondido')
    const jaRespondeu = convitesExistentes?.some(c =>
      whatsappsIguais(c.email_destinatario || '', whatsapp)
    )
    if (jaRespondeu) { setErro('Você já respondeu este formulário. Obrigado!'); return }

    // Busca colaborador pelo WhatsApp — e, se não achar, tenta pelo nome
    // (evita que gente com WhatsApp desatualizado/vazio no cadastro
    // fique sem vínculo nenhum, silenciosamente)
    const { data: todosColabs } = await supabase
      .from('colaboradores').select('id, nome, whatsapp')
    let colab = todosColabs?.find(c => c.whatsapp && whatsappsIguais(c.whatsapp, whatsapp))
    if (!colab) {
      const nomeDigitado = respondente.nome.trim().toLowerCase()
      colab = todosColabs?.find(c => c.nome.trim().toLowerCase() === nomeDigitado)
    }
    if (colab) setColaboradorId(colab.id)

    setPerguntaAtual(0)
    setEtapa('perguntas')
  }

  function responderAtual(valor) {
    setRespostas(r => ({ ...r, [perguntas[perguntaAtual].id]: valor }))
  }

  function avancar() {
    const p = perguntas[perguntaAtual]
    if (p.obrigatoria && !respostas[p.id]) { setErro('Por favor responda esta pergunta.'); return }
    setErro('')
    if (perguntaAtual < perguntas.length - 1) setPerguntaAtual(i => i + 1)
    else enviar()
  }

  function voltar() {
    setErro('')
    if (perguntaAtual > 0) setPerguntaAtual(i => i - 1)
    else setEtapa('identificacao')
  }

  async function enviar() {
    setEnviando(true); setErro('')
    try {
      const whatsapp = normalizarWhatsapp(respondente.whatsapp)

      // Cria convite
      const { data: convite, error: errConvite } = await supabase
        .from('formulario_convites').insert({
          formulario_id: formulario.id,
          colaborador_id: colaboradorId || null,
          nome_destinatario: respondente.nome,
          email_destinatario: whatsapp,
          status: 'respondido',
          respondido_em: new Date().toISOString(),
        }).select().single()
      if (errConvite || !convite) throw new Error(errConvite?.message || 'Erro ao registrar.')

      // Salva respostas
      const { error: errResp } = await supabase.from('formulario_respostas').insert(
        perguntas.map(p => ({
          convite_id: convite.id,
          formulario_id: formulario.id,
          pergunta_id: p.id,
          resposta_texto: p.tipo === 'texto_livre' ? respostas[p.id] || null : null,
          resposta_numero: p.tipo === 'escala' ? Number(respostas[p.id]) || null : null,
          resposta_opcao: ['multipla_escolha', 'sim_nao'].includes(p.tipo) ? respostas[p.id] || null : null,
        }))
      )
      if (errResp) throw new Error(errResp.message)

      // Cálculo objetivo do DISC (percentuais) a partir das respostas
      const disc_pct = ehFormularioDisc() ? calcularDISC(respostas) : null

      // ── IA AUTOMÁTICA para formulários comportamentais ────────
      if (formulario.tipo === 'comportamental') {
        try {
          const respostasFormatadas = perguntas.map(p => ({
            id: p.id,
            pergunta_id: p.id,
            resposta_opcao: respostas[p.id] || null,
            resposta_texto: respostas[p.id] || null,
          }))

          const resultado = await analisarRespostasFormulario(
            formulario, perguntas, respostasFormatadas,
            { nome: respondente.nome, cargo: '' }
          )

          const chave = formulario.titulo.toLowerCase().includes('disc') ? 'disc' : 'eneagrama'

          // Salva no colaborador se vinculado
          if (colaboradorId) {
            const { data: colabAtual } = await supabase
              .from('colaboradores').select('analise_json')
              .eq('id', colaboradorId).single()
            const analise_atual = colabAtual?.analise_json || {}
            await supabase.from('colaboradores').update({
              analise_json: {
                ...analise_atual,
                [chave]: resultado,
                anotacoes: analise_atual.anotacoes,
                ...(disc_pct && disc_pct.total > 0 ? { disc_pct } : {}),
              }
            }).eq('id', colaboradorId)
          }

          // Salva resultado no convite (para o admin ver/vincular depois).
          // IMPORTANTE: campo certo é "resultado_ia" — é o que a tela de
          // Respostas e o vínculo manual esperam. "notas_admin" é reservado
          // pra anotações do próprio admin, não pra isso.
          await supabase.from('formulario_convites').update({
            resultado_ia: resultado
          }).eq('id', convite.id)

        } catch (iaErr) {
          console.error('IA falhou (não crítico):', iaErr)
          // Mesmo se a IA falhar, salva ao menos o disc_pct calculado
          if (disc_pct && disc_pct.total > 0 && colaboradorId) {
            const { data: colab } = await supabase.from('colaboradores').select('analise_json').eq('id', colaboradorId).single()
            await supabase.from('colaboradores').update({
              analise_json: { ...(colab?.analise_json || {}), disc_pct }
            }).eq('id', colaboradorId)
          }
        }
      }

      setEtapa('sucesso')
    } catch (e) {
      setErro('Erro ao enviar: ' + e.message)
      setEnviando(false)
    }
  }

  // ── Loading / Erro / Sucesso ──────────────────────────────────

  if (loading) return (
    <div className={styles.page}><div className={styles.container}>
      <p className={styles.carregando}>Carregando...</p>
    </div></div>
  )

  if (erro && !formulario) return (
    <div className={styles.page}><div className={styles.container}>
      <div className={styles.resultadoCard}>
        <span className={styles.resultadoIcone}>⚠️</span>
        <h2 className={styles.resultadoTitulo}>{erro}</h2>
      </div>
    </div></div>
  )

  if (etapa === 'sucesso') return (
    <div className={styles.page}><div className={styles.container}>
      <div className={styles.resultadoCard}>
        <span className={styles.resultadoIcone}>✓</span>
        <h2 className={styles.resultadoTitulo}>Respostas enviadas!</h2>
        <p className={styles.resultadoDesc}>
          Obrigado, <strong>{respondente.nome.split(' ')[0]}</strong>! Suas respostas foram registradas.
        </p>
      </div>
    </div></div>
  )

  const p = perguntas[perguntaAtual]

  // ── Identificação ─────────────────────────────────────────────
  if (etapa === 'identificacao') return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.logo}>
          <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logoImg} />
        </div>
        <div className={styles.formularioInfo}>
          <h1 className={styles.formularioTitulo}>{formulario?.titulo}</h1>
          {formulario?.descricao && <p className={styles.formularioDesc}>{formulario.descricao}</p>}
          <p className={styles.formularioCount}>{perguntas.length} perguntas</p>
        </div>
        <div className={styles.card}>
          <h2 className={styles.cardTitulo}>Antes de começar</h2>
          <p className={styles.cardDesc}>Precisamos te identificar para registrar suas respostas corretamente.</p>
          <div className={styles.campos}>
            <div className={styles.campo}>
              <label>Nome completo *</label>
              <input value={respondente.nome}
                onChange={e => setRespondente(r => ({ ...r, nome: e.target.value }))}
                placeholder="Seu nome completo" autoFocus
                onKeyDown={e => e.key === 'Enter' && identificar()} />
            </div>
            <div className={styles.campo}>
              <label>WhatsApp *</label>
              <input value={respondente.whatsapp}
                onChange={e => {
                  const n = e.target.value.replace(/\D/g, '').slice(0, 11)
                  const m = n.length <= 10
                    ? n.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
                    : n.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3')
                  setRespondente(r => ({ ...r, whatsapp: m }))
                }}
                placeholder="(00) 99999-9999" maxLength={15}
                onKeyDown={e => e.key === 'Enter' && identificar()} />
            </div>
          </div>
          {erro && <p className={styles.erro}>{erro}</p>}
          <button className={styles.btnPrimario} onClick={identificar}>Começar →</button>
        </div>
        <p className={styles.rodape}>Suas respostas são tratadas com sigilo.</p>
      </div>
    </div>
  )

  // ── Perguntas ─────────────────────────────────────────────────
  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.perguntaHeader}>
          <div className={styles.logo}>
            <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logoImg} />
          </div>
          <span className={styles.perguntaContador}>{perguntaAtual + 1} / {perguntas.length}</span>
        </div>

        <div className={styles.progressoBar}>
          <div className={styles.progressoFill} style={{ width: `${(perguntaAtual / perguntas.length) * 100}%` }} />
        </div>

        <div className={styles.card}>
          <p className={styles.perguntaNum}>Pergunta {perguntaAtual + 1}</p>
          <h2 className={styles.perguntaTexto}>{p.texto}</h2>

          {p.tipo === 'multipla_escolha' && (
            <div className={styles.opcoes}>
              {(Array.isArray(p.opcoes) ? p.opcoes : []).map((op, i) => (
                <button key={op}
                  className={`${styles.opcao} ${respostas[p.id] === op ? styles.opcaoSelecionada : ''}`}
                  onClick={() => { responderAtual(op); setErro('') }}>
                  <span className={styles.opcaoLetra}>{String.fromCharCode(65 + i)}</span>
                  <span className={styles.opcaoTexto}>{op}</span>
                </button>
              ))}
            </div>
          )}

          {p.tipo === 'sim_nao' && (
            <div className={styles.simNao}>
              {['Sim', 'Não'].map(op => (
                <button key={op}
                  className={`${styles.btnSimNao} ${respostas[p.id] === op ? styles.opcaoSelecionada : ''}`}
                  onClick={() => { responderAtual(op); setErro('') }}>{op}</button>
              ))}
            </div>
          )}

          {p.tipo === 'texto_livre' && (
            <textarea className={styles.textareaLivre} rows={4}
              value={respostas[p.id] || ''}
              onChange={e => responderAtual(e.target.value)}
              placeholder="Sua resposta..." autoFocus />
          )}

          {p.tipo === 'escala' && (
            <div className={styles.escala}>
              <div className={styles.escalaOpcoes}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                  <button key={n}
                    className={`${styles.escalaBotao} ${respostas[p.id] === n ? styles.opcaoSelecionada : ''}`}
                    onClick={() => { responderAtual(n); setErro('') }}>{n}</button>
                ))}
              </div>
              <div className={styles.escalaLabels}>
                <span>Discordo totalmente</span>
                <span>Concordo totalmente</span>
              </div>
            </div>
          )}

          {erro && <p className={styles.erro}>{erro}</p>}

          <div className={styles.navegacao}>
            <button className={styles.btnSecundario} onClick={voltar}>← Voltar</button>
            <button className={styles.btnPrimario} onClick={avancar} disabled={enviando}>
              {enviando ? '⏳ Processando...'
                : perguntaAtual === perguntas.length - 1 ? '✓ Concluir'
                  : 'Próxima →'}
            </button>
          </div>
        </div>

        <div className={styles.bolinhas}>
          {perguntas.map((pq, i) => (
            <div key={pq.id}
              className={`${styles.bolinha} ${i === perguntaAtual ? styles.bolinhaAtual : ''} ${respostas[pq.id] ? styles.bolinhaRespondida : ''}`}
              title={`Pergunta ${i + 1}${respostas[pq.id] ? ' ✓' : ''}`} />
          ))}
        </div>
      </div>
    </div>
  )
}