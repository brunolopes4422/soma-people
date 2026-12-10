import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { analisarRespostasFormulario } from '../lib/iaService'
import { calcularDISC } from '../lib/discService'
import styles from './FormularioPublico.module.css'

// Usado para links individuais /f/:token (candidatos E colaboradores com link individual)
export default function ResponderFormulario() {
  const { token } = useParams()
  const [etapa, setEtapa]         = useState('identificacao')
  const [convite, setConvite]     = useState(null)
  const [formulario, setFormulario] = useState(null)
  const [perguntas, setPerguntas] = useState([])
  const [respostas, setRespostas] = useState({})
  const [perguntaAtual, setPerguntaAtual] = useState(0)
  const [loading, setLoading]     = useState(true)
  const [enviando, setEnviando]   = useState(false)
  const [erro, setErro]           = useState('')
  const [respondente, setRespondente] = useState({ nome: '', whatsapp: '' })
  const [jaIdentificado, setJaIdentificado] = useState(false)

  useEffect(() => { carregar() }, [token])

  async function carregar() {
    setLoading(true)
    const { data: conv } = await supabase
      .from('formulario_convites')
      .select('*, formulario:formularios(*)')
      .eq('token', token)
      .single()

    if (!conv) { setErro('Link inválido ou expirado.'); setLoading(false); return }
    if (conv.status === 'respondido') { setEtapa('jaRespondido'); setLoading(false); return }
    if (conv.expira_em && new Date(conv.expira_em) < new Date()) {
      setErro('Este link expirou.'); setLoading(false); return
    }

    setConvite(conv)
    setFormulario(conv.formulario)

    const { data: p } = await supabase
      .from('formulario_perguntas').select('*')
      .eq('formulario_id', conv.formulario_id).order('ordem')
    setPerguntas(p ?? [])

    // Se já tem nome no convite, pula identificação
    if (conv.nome_destinatario) {
      setRespondente({ nome: conv.nome_destinatario, whatsapp: conv.email_destinatario || '' })
      setJaIdentificado(true)
      setEtapa('perguntas')
    }

    setLoading(false)
  }

  function normalizarWhatsapp(numero) {
    const digits = numero.replace(/\D/g, '')
    return digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits
  }

  function whatsappsIguais(a, b) {
    return normalizarWhatsapp(a).slice(-8) === normalizarWhatsapp(b).slice(-8)
  }

  // Detecta se o formulário é DISC (pelo título)
  function ehFormularioDisc() {
    return (formulario?.titulo || '').toLowerCase().includes('disc')
  }

  async function identificar() {
    if (!respondente.nome.trim() || !respondente.whatsapp.trim()) {
      setErro('Preencha seu nome e WhatsApp.'); return
    }
    setErro('')
    setEtapa('perguntas')
  }

  function responderAtual(valor) {
    const p = perguntas[perguntaAtual]
    setRespostas(r => ({ ...r, [p.id]: valor }))
  }

  function avancar() {
    const p = perguntas[perguntaAtual]
    if (p.obrigatoria && !respostas[p.id]) {
      setErro('Por favor responda esta pergunta.'); return
    }
    setErro('')
    if (perguntaAtual < perguntas.length - 1) {
      setPerguntaAtual(i => i + 1)
    } else {
      enviar()
    }
  }

  function voltar() {
    setErro('')
    if (perguntaAtual > 0) setPerguntaAtual(i => i - 1)
    else if (!jaIdentificado) setEtapa('identificacao')
  }

  async function enviar() {
    setEnviando(true); setErro('')
    try {
      // Salva respostas
      const { error: errResp } = await supabase.from('formulario_respostas').insert(
        perguntas.map(p => ({
          convite_id:      convite.id,
          formulario_id:   convite.formulario_id,
          pergunta_id:     p.id,
          resposta_texto:  p.tipo === 'texto_livre' ? respostas[p.id] || null : null,
          resposta_numero: p.tipo === 'escala' ? Number(respostas[p.id]) || null : null,
          resposta_opcao:  ['multipla_escolha','sim_nao'].includes(p.tipo) ? respostas[p.id] || null : null,
        }))
      )
      if (errResp) throw new Error(errResp.message)

      // Marca convite como respondido
      await supabase.from('formulario_convites').update({
        status: 'respondido',
        respondido_em: new Date().toISOString(),
        nome_destinatario: respondente.nome,
        email_destinatario: normalizarWhatsapp(respondente.whatsapp),
      }).eq('id', convite.id)

      // Cálculo objetivo do DISC (percentuais D/I/S/C) a partir das respostas.
      // calcularDISC lê o primeiro caractere de cada opção escolhida ("D — texto").
      const disc_pct = ehFormularioDisc() ? calcularDISC(respostas) : null

      // ── IA AUTOMÁTICA ────────────────────────────────────────
      const isComportamental = ['comportamental'].includes(formulario?.tipo)
      if (isComportamental) {
        try {
          const respostasFormatadas = perguntas.map(p => ({
            id: p.id,
            pergunta_id: p.id,
            resposta_opcao: respostas[p.id] || null,
            resposta_texto: respostas[p.id] || null,
          }))

          const resultado = await analisarRespostasFormulario(
            formulario,
            perguntas,
            respostasFormatadas,
            { nome: respondente.nome, cargo: '' }
          )

          const chave = formulario.titulo.toLowerCase().includes('disc') ? 'disc' : 'eneagrama'

          // Salva no CANDIDATO se for link de candidato
          if (convite.candidato_id) {
            const { data: cand } = await supabase
              .from('candidatos').select('analise_json')
              .eq('id', convite.candidato_id).single()
            const analise_atual = cand?.analise_json || {}
            await supabase.from('candidatos').update({
              analise_json: {
                ...analise_atual,
                [chave]: resultado,
                ...(disc_pct && disc_pct.total > 0 ? { disc_pct } : {}),
              },
              status: 'analisado',
            }).eq('id', convite.candidato_id)
          }

          // Salva no COLABORADOR se tiver vínculo
          if (convite.colaborador_id) {
            const { data: colab } = await supabase
              .from('colaboradores').select('analise_json')
              .eq('id', convite.colaborador_id).single()
            const analise_atual = colab?.analise_json || {}
            await supabase.from('colaboradores').update({
              analise_json: {
                ...analise_atual,
                [chave]: resultado,
                disc:      chave === 'disc'      ? resultado : analise_atual.disc,
                eneagrama: chave === 'eneagrama' ? resultado : analise_atual.eneagrama,
                anotacoes: analise_atual.anotacoes,
                ...(disc_pct && disc_pct.total > 0 ? { disc_pct } : {}),
              }
            }).eq('id', convite.colaborador_id)
          }

          // Se não tem vínculo, tenta vincular pelo WhatsApp
          if (!convite.colaborador_id && !convite.candidato_id && respondente.whatsapp) {
            const { data: todosColabs } = await supabase
              .from('colaboradores').select('id, whatsapp, analise_json')
            const colab = todosColabs?.find(c =>
              c.whatsapp && whatsappsIguais(c.whatsapp, respondente.whatsapp)
            )
            if (colab) {
              const analise_atual = colab.analise_json || {}
              await supabase.from('colaboradores').update({
                analise_json: {
                  ...analise_atual,
                  [chave]: resultado,
                  ...(disc_pct && disc_pct.total > 0 ? { disc_pct } : {}),
                }
              }).eq('id', colab.id)
              await supabase.from('formulario_convites').update({
                colaborador_id: colab.id
              }).eq('id', convite.id)
            }
          }

          // Salva resultado no convite também (para visualização)
          await supabase.from('formulario_convites').update({
            notas_admin: JSON.stringify(resultado)
          }).eq('id', convite.id)

        } catch (iaErr) {
          console.error('IA falhou (não crítico):', iaErr)
          // Mesmo se a IA falhar, tenta salvar ao menos o disc_pct calculado
          if (disc_pct && disc_pct.total > 0) {
            if (convite.colaborador_id) {
              const { data: colab } = await supabase.from('colaboradores').select('analise_json').eq('id', convite.colaborador_id).single()
              await supabase.from('colaboradores').update({
                analise_json: { ...(colab?.analise_json || {}), disc_pct }
              }).eq('id', convite.colaborador_id)
            } else if (convite.candidato_id) {
              const { data: cand } = await supabase.from('candidatos').select('analise_json').eq('id', convite.candidato_id).single()
              await supabase.from('candidatos').update({
                analise_json: { ...(cand?.analise_json || {}), disc_pct }
              }).eq('id', convite.candidato_id)
            }
          }
        }
      }

      setEtapa('sucesso')
    } catch (e) {
      setErro('Erro ao enviar: ' + e.message)
      setEnviando(false)
    }
  }

  // ── Estados de carregamento/erro ──────────────────────────────

  if (loading) return (
    <div className={styles.page}>
      <div className={styles.container}>
        <p className={styles.carregando}>Carregando...</p>
      </div>
    </div>
  )

  if (erro && !formulario) return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.resultadoCard}>
          <span className={styles.resultadoIcone}>⚠️</span>
          <h2 className={styles.resultadoTitulo}>{erro}</h2>
        </div>
      </div>
    </div>
  )

  if (etapa === 'jaRespondido') return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.resultadoCard}>
          <span className={styles.resultadoIcone}>✓</span>
          <h2 className={styles.resultadoTitulo}>Você já respondeu este formulário!</h2>
          <p className={styles.resultadoDesc}>Suas respostas já foram registradas anteriormente. Obrigado!</p>
        </div>
      </div>
    </div>
  )

  if (etapa === 'sucesso') return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.resultadoCard}>
          <span className={styles.resultadoIcone}>✓</span>
          <h2 className={styles.resultadoTitulo}>Respostas enviadas!</h2>
          <p className={styles.resultadoDesc}>
            Obrigado, <strong>{respondente.nome.split(' ')[0]}</strong>!
            Suas respostas foram registradas com sucesso.
          </p>
        </div>
      </div>
    </div>
  )

  const p = perguntas[perguntaAtual]

  // ── Identificação (só para links sem nome pré-definido) ───────

  if (etapa === 'identificacao') return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.logo}>
          <span className={styles.logoIcone}>◆</span>
          <span className={styles.logoNome}>Soma</span>
        </div>
        <div className={styles.formularioInfo}>
          <h1 className={styles.formularioTitulo}>{formulario?.titulo}</h1>
          {formulario?.descricao && <p className={styles.formularioDesc}>{formulario.descricao}</p>}
          <p className={styles.formularioCount}>{perguntas.length} perguntas</p>
        </div>
        <div className={styles.card}>
          <h2 className={styles.cardTitulo}>Antes de começar</h2>
          <p className={styles.cardDesc}>Confirme seu nome para registrar suas respostas.</p>
          <div className={styles.campos}>
            <div className={styles.campo}>
              <label>Nome completo *</label>
              <input value={respondente.nome} onChange={e => setRespondente(r => ({ ...r, nome: e.target.value }))}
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
      </div>
    </div>
  )

  // ── Perguntas (uma por vez) ───────────────────────────────────

  return (
    <div className={styles.page}>
      <div className={styles.container}>

        <div className={styles.perguntaHeader}>
          <div className={styles.logo}>
            <span className={styles.logoIcone}>◆</span>
            <span className={styles.logoNome}>Soma</span>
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
                {[1,2,3,4,5,6,7,8,9,10].map(n => (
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