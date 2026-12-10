import { useEffect, useState, useRef } from 'react'
import { supabaseCentral as supabase } from '../lib/supabaseCentral'
import { responderChamadoIA, mensagemAberturaCategoria } from '../lib/chamadoIAService'
import styles from './PortalColaborador.module.css'

const CHAVE_SESSAO_ANTIGA = 'portal_colaborador' // login antigo (senha única); só limpamos o resíduo

// Pede permissão de notificação do navegador (uma vez, ao entrar no portal)
function pedirPermissaoNotificacao() {
  if (!('Notification' in window)) return
  if (Notification.permission === 'default') Notification.requestPermission()
}

// Mostra a notificação do navegador — só quando a aba NÃO está visível
// (troquei de hasFocus() pra hidden: hasFocus() se engana quando o
// DevTools está aberto e "rouba" o foco, mesmo com a aba na tela)
function notificarNavegador(titulo, corpo, aoClicar) {
  if (!('Notification' in window)) return
  if (Notification.permission !== 'granted') return
  if (!document.hidden) return
  const notif = new Notification(titulo, { body: corpo, icon: '/SOMA_PRIME.png' })
  notif.onclick = () => {
    window.focus()
    notif.close()
    if (aoClicar) aoClicar()
  }
}

// Bipe curtinho e discreto, gerado direto no navegador (sem precisar de arquivo de áudio)
function tocarBipe() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25)
    osc.connect(gain); gain.connect(ctx.destination)
    osc.start(); osc.stop(ctx.currentTime + 0.25)
  } catch {}
}

const CATEGORIAS = [
  { value: 'zapcontabil',   label: 'ZapContábil',        icone: '📱' },
  { value: 'telas',         label: 'Tela com problema',  icone: '🖥️' },
  { value: 'notebook',      label: 'Notebook',           icone: '💻' },
  { value: 'impressoras',   label: 'Impressora',         icone: '🖨️' },
  { value: 'perifericos',   label: 'Mouse/Teclado',      icone: '⌨️' },
  { value: 'outro',         label: 'Outro assunto',      icone: '📌' },
]

const STATUS_LABEL = {
  aberto: { label: 'Aberto', cor: '#2563EB' },
  em_atendimento_ia: { label: 'Em conversa', cor: '#C9A84C' },
  escalado: { label: 'Com o time técnico', cor: '#B8973D' },
  em_andamento: { label: 'Em atendimento', cor: '#B8973D' },
  resolvido: { label: 'Resolvido', cor: '#1A7A4A' },
}

export default function PortalColaborador() {
  const [colaborador, setColaborador] = useState(null)
  const [precisaTrocarSenha, setPrecisaTrocarSenha] = useState(false)
  const [carregandoSessao, setCarregandoSessao] = useState(true)
  const [erroAcesso, setErroAcesso] = useState('')

  // Descobre quem é o colaborador ligado ao login (colaboradores.auth_id).
  // A regra de segurança (RLS) só deixa cada um ler a PRÓPRIA linha.
  async function carregarColaborador(user, { encerrarSeNegado = false } = {}) {
    const { data } = await supabase.from('colaboradores')
      .select('id, nome, email_corporativo, status').eq('auth_id', user.id).maybeSingle()
    if (!data || data.status === 'desligado') {
      if (encerrarSeNegado) await supabase.auth.signOut({ scope: 'local' })
      setColaborador(null)
      setErroAcesso('Seu acesso à Central não está habilitado. Fale com a TI.')
      return false
    }
    setColaborador(data)
    setPrecisaTrocarSenha(user.user_metadata?.trocar_senha === true)
    setErroAcesso('')
    return true
  }

  useEffect(() => {
    localStorage.removeItem(CHAVE_SESSAO_ANTIGA)
    let vivo = true
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      // sessão de quem é só da equipe (sem linha em colaboradores) não é derrubada: apenas não entra na Central
      if (session?.user) await carregarColaborador(session.user)
      if (vivo) setCarregandoSessao(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'SIGNED_OUT') { setColaborador(null); setPrecisaTrocarSenha(false) }
    })
    return () => { vivo = false; subscription.unsubscribe() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function sair() {
    await supabase.auth.signOut({ scope: 'local' })
    setColaborador(null)
    setPrecisaTrocarSenha(false)
  }

  if (carregandoSessao) return <div className={styles.estadoPage}><p className={styles.estado}>Carregando...</p></div>
  if (!colaborador) return <TelaLogin onEntrar={user => carregarColaborador(user, { encerrarSeNegado: true })} erroAcesso={erroAcesso} />
  if (precisaTrocarSenha) return <TelaTrocarSenha colaborador={colaborador} onConcluir={() => setPrecisaTrocarSenha(false)} onSair={sair} />
  return <TelaPortal colaborador={colaborador} onSair={sair} />
}

// ═══════════════════════════════════════════════════════════
// LOGIN
// ═══════════════════════════════════════════════════════════
function TelaLogin({ onEntrar, erroAcesso }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [loading, setLoading] = useState(false)

  async function entrar(e) {
    e.preventDefault()
    setErro(''); setLoading(true)
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha })
    if (error || !data?.user) { setErro('E-mail ou senha incorretos.'); setLoading(false); return }
    await onEntrar(data.user) // se não houver colaborador ligado, a mensagem vem em erroAcesso
    setLoading(false)
  }

  return (
    <div className={styles.loginPage}>
      <div className={styles.loginCard}>
        <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.loginLogo} />
        <p className={styles.loginTitulo}>Central de Ajuda</p>
        <p className={styles.loginSubtitulo}>Fale com o suporte sempre que precisar</p>
        <form onSubmit={entrar} className={styles.loginForm}>
          <label className={styles.campoLabel}>E-mail corporativo</label>
          <input className={styles.input} type="email" value={email} onChange={e => setEmail(e.target.value)}
            placeholder="seunome@somacont.com" required autoFocus autoComplete="username" />
          <label className={styles.campoLabel}>Senha</label>
          <input className={styles.input} type="password" value={senha} onChange={e => setSenha(e.target.value)}
            placeholder="••••••••" required autoComplete="current-password" />
          {(erro || erroAcesso) && <p className={styles.erro}>{erro || erroAcesso}</p>}
          <button className={styles.btnEntrar} type="submit" disabled={loading}>
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════
// TROCA DE SENHA (primeiro acesso: a senha provisória precisa ser trocada)
// ═══════════════════════════════════════════════════════════
function TelaTrocarSenha({ colaborador, onConcluir, onSair }) {
  const [nova, setNova] = useState('')
  const [confirma, setConfirma] = useState('')
  const [erro, setErro] = useState('')
  const [loading, setLoading] = useState(false)

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    if (nova.length < 8) { setErro('Use pelo menos 8 caracteres.'); return }
    if (/^12345/.test(nova) || nova.toLowerCase().endsWith('@4425')) { setErro('Escolha uma senha diferente da provisória.'); return }
    if (nova !== confirma) { setErro('As senhas não conferem.'); return }
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password: nova, data: { trocar_senha: false } })
    setLoading(false)
    if (error) {
      setErro(/different/i.test(error.message) ? 'A nova senha precisa ser diferente da atual.' : 'Não foi possível salvar a senha. Tente outra.')
      return
    }
    onConcluir()
  }

  return (
    <div className={styles.loginPage}>
      <div className={styles.loginCard}>
        <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.loginLogo} />
        <p className={styles.loginTitulo}>Crie sua senha</p>
        <p className={styles.loginSubtitulo}>Oi, {colaborador.nome.split(' ')[0]}! Por segurança, troque a senha provisória antes de continuar.</p>
        <form onSubmit={salvar} className={styles.loginForm}>
          <label className={styles.campoLabel}>Nova senha</label>
          <input className={styles.input} type="password" value={nova} onChange={e => setNova(e.target.value)}
            placeholder="mínimo 8 caracteres" required autoFocus autoComplete="new-password" />
          <label className={styles.campoLabel}>Repita a nova senha</label>
          <input className={styles.input} type="password" value={confirma} onChange={e => setConfirma(e.target.value)}
            placeholder="••••••••" required autoComplete="new-password" />
          {erro && <p className={styles.erro}>{erro}</p>}
          <button className={styles.btnEntrar} type="submit" disabled={loading}>
            {loading ? 'Salvando...' : 'Salvar e entrar'}
          </button>
          <button type="button" onClick={onSair}
            style={{ marginTop: 8, background: 'none', border: 'none', color: '#6B7280', cursor: 'pointer', fontSize: 13 }}>Sair</button>
        </form>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════
// PORTAL
// ═══════════════════════════════════════════════════════════
function TelaPortal({ colaborador, onSair }) {
  const [chamados, setChamados] = useState([])
  const [chamadoAtivo, setChamadoAtivo] = useState(null)
  const [mensagens, setMensagens] = useState([])
  const [digitando, setDigitando] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(null)
  const [fluxoNovo, setFluxoNovo] = useState(null) // { categoria, modo, urgencia }
  const [descricaoDireto, setDescricaoDireto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const fimChatRef = useRef(null)

  useEffect(() => { carregarChamados() }, [])
  useEffect(() => { fimChatRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [mensagens, digitando])
  useEffect(() => { pedirPermissaoNotificacao() }, [])

  // Escuta mensagens novas em tempo real (útil quando o técnico responde
  // depois de escalado) e toca um bipe de aviso
  useEffect(() => {
    if (!chamadoAtivo) return
    const canal = supabase.channel('chamado-' + chamadoAtivo.id)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'chamados_ti_mensagens',
        filter: `chamado_id=eq.${chamadoAtivo.id}`,
      }, (payload) => {
        setMensagens(atual => {
          if (atual.some(m => m.id === payload.new.id)) return atual // já tinha (veio da própria ação)
          if (payload.new.autor_tipo !== 'colaborador') {
            tocarBipe()
            notificarNavegador('🛠️ Central de Ajuda', payload.new.mensagem?.slice(0, 100))
          }
          return [...atual, payload.new]
        })
      })
      .subscribe()
    return () => { supabase.removeChannel(canal) }
  }, [chamadoAtivo?.id])

  // Assim que modo='chat' e urgência forem definidos, cria o chamado e já entra no chat
  useEffect(() => {
    if (fluxoNovo?.modo === 'chat' && fluxoNovo?.urgencia && !enviando) {
      criarChamadoChat(fluxoNovo.categoria, fluxoNovo.urgencia)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fluxoNovo?.modo, fluxoNovo?.urgencia])

  // Ouvido mais amplo: avisa mesmo se a pessoa não estiver dentro
  // de um chamado específico (ex: parada na lista "Meus chamados",
  // ou em outra aba do navegador)
  useEffect(() => {
    const canal = supabase.channel('avisos-colaborador-' + colaborador.id)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'chamados_ti_mensagens',
      }, (payload) => {
        const chamadoDaMensagem = chamados.find(c => c.id === payload.new.chamado_id)
        if (!chamadoDaMensagem) return
        if (payload.new.autor_tipo === 'colaborador') return
        if (chamadoAtivo?.id === payload.new.chamado_id) return // já tratado pelo outro listener
        tocarBipe()
        notificarNavegador('🛠️ Central de Ajuda', payload.new.mensagem?.slice(0, 100), () => abrirChat(chamadoDaMensagem))
        carregarChamados()
      })
      .subscribe()
    return () => { supabase.removeChannel(canal) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chamados, chamadoAtivo])

  async function excluirChamado() {
    if (!confirmandoExclusao) return
    // Trava de segurança: nunca deixa excluir um resolvido (mantém histórico íntegro)
    if (confirmandoExclusao.status === 'resolvido') { setConfirmandoExclusao(null); return }
    await supabase.from('chamados_ti').delete().eq('id', confirmandoExclusao.id)
    setConfirmandoExclusao(null)
    setChamadoAtivo(null)
    await carregarChamados()
  }

  async function carregarChamados() {
    setLoading(true)
    const { data } = await supabase.from('chamados_ti').select('*')
      .eq('colaborador_id', colaborador.id).order('criado_em', { ascending: false })
    setChamados(data ?? [])
    setLoading(false)
  }

  const [meusEquipamentos, setMeusEquipamentos] = useState([])
  const [meusPerifericos, setMeusPerifericos] = useState([])

  useEffect(() => {
    async function carregarPatrimonio() {
      const [{ data: eq }, { data: perif }] = await Promise.all([
        supabase.from('inv_equipamentos_portal').select('*').eq('colaborador_id', colaborador.id),
        supabase.from('inv_insumo_alocacoes').select('*').eq('colaborador_id', colaborador.id).eq('ativo', true),
      ])
      setMeusEquipamentos(eq ?? [])
      setMeusPerifericos(perif ?? [])
    }
    carregarPatrimonio()
  }, [colaborador.id])

  async function abrirChat(chamado) {
    setChamadoAtivo(chamado)
    const { data } = await supabase.from('chamados_ti_mensagens').select('*')
      .eq('chamado_id', chamado.id).order('criado_em')
    setMensagens(data ?? [])
  }

  // ── Criar chamado, no modo CONVERSA (cai direto no chat com o suporte) ──
  async function criarChamadoChat(categoria, urgencia) {
    setEnviando(true)
    const catInfo = CATEGORIAS.find(c => c.value === categoria)

    const { data: chamado } = await supabase.from('chamados_ti').insert({
      colaborador_id: colaborador.id, colaborador_nome: colaborador.nome,
      assunto: catInfo?.label || 'Outro assunto', categoria, urgencia,
      status: 'em_atendimento_ia',
    }).select().single()

    const abertura = mensagemAberturaCategoria(categoria, urgencia)
    await supabase.from('chamados_ti_mensagens').insert({
      chamado_id: chamado.id, autor_tipo: 'ia', autor_nome: 'Suporte', mensagem: abertura,
    })

    setFluxoNovo(null)
    setEnviando(false)
    await carregarChamados()
    abrirChat(chamado)
  }

  // ── Criar chamado, no modo DIRETO (só registra, sem conversar) ──
  async function criarChamadoDireto(categoria, urgencia, descricao) {
    if (!descricao.trim()) { alert('Descreve rapidinho o que você precisa.'); return }
    setEnviando(true)
    const catInfo = CATEGORIAS.find(c => c.value === categoria)

    const { data: chamado } = await supabase.from('chamados_ti').insert({
      colaborador_id: colaborador.id, colaborador_nome: colaborador.nome,
      assunto: catInfo?.label || 'Outro assunto', categoria, urgencia,
      status: 'escalado',
    }).select().single()

    await supabase.from('chamados_ti_mensagens').insert({
      chamado_id: chamado.id, autor_tipo: 'colaborador', autor_nome: colaborador.nome, mensagem: descricao.trim(),
    })
    const confirmacao = urgencia === 'urgente'
      ? `Chamado #${String(chamado.numero).padStart(5, '0')} registrado! Já sinalizei como urgente — se for algo muito grave, pode ir direto na sala de Tecnologia e Inovação (TI) que já te atendem na hora. Assim que possível alguém continua por aqui também. 👍`
      : `Chamado #${String(chamado.numero).padStart(5, '0')} registrado! Assim que possível alguém do time continua por aqui mesmo. 👍`
    await supabase.from('chamados_ti_mensagens').insert({
      chamado_id: chamado.id, autor_tipo: 'ia', autor_nome: 'Suporte', mensagem: confirmacao,
    })

    setFluxoNovo(null); setDescricaoDireto('')
    setEnviando(false)
    await carregarChamados()
    abrirChat(chamado)
  }

  async function processarRespostaIA(chamado, historicoAtual) {
    setDigitando(true)
    try {
      const resultado = await responderChamadoIA(chamado.categoria, chamado.assunto, historicoAtual, chamado.urgencia)
      // pequena pausa artificial pra parecer conversa real, não instantâneo
      await new Promise(r => setTimeout(r, 600 + Math.random() * 500))
      await supabase.from('chamados_ti_mensagens').insert({
        chamado_id: chamado.id, autor_tipo: 'ia', autor_nome: 'Suporte', mensagem: resultado.resposta,
      })
      const novoStatus = resultado.acao === 'resolvido' ? 'resolvido'
        : resultado.acao === 'escalar' ? 'escalado' : 'em_atendimento_ia'
      await supabase.from('chamados_ti').update({
        status: novoStatus,
        resolvido_por: novoStatus === 'resolvido' ? 'ia' : null,
        resolvido_em: novoStatus === 'resolvido' ? new Date().toISOString() : null,
        atualizado_em: new Date().toISOString(),
      }).eq('id', chamado.id)
    } catch (e) {
      await new Promise(r => setTimeout(r, 500))
      await supabase.from('chamados_ti_mensagens').insert({
        chamado_id: chamado.id, autor_tipo: 'ia', autor_nome: 'Suporte',
        mensagem: 'Deu uma travada aqui do meu lado. Vou chamar o pessoal pra continuar te ajudando por aqui.',
      })
      await supabase.from('chamados_ti').update({ status: 'escalado', atualizado_em: new Date().toISOString() }).eq('id', chamado.id)
    }
    setDigitando(false)
  }

  const [novaMsg, setNovaMsg] = useState('')

  async function enviarMensagem() {
    if (!novaMsg.trim() || !chamadoAtivo) return
    const textoEnviado = novaMsg.trim()
    setNovaMsg('')

    const { data: msgSalva } = await supabase.from('chamados_ti_mensagens').insert({
      chamado_id: chamadoAtivo.id, autor_tipo: 'colaborador', autor_nome: colaborador.nome,
      mensagem: textoEnviado,
    }).select().single()

    // adiciona localmente em vez de rebuscar a conversa inteira do banco
    // (mais leve — menos dados trafegando a cada mensagem)
    const historicoAtualizado = [...mensagens, msgSalva]
    setMensagens(historicoAtualizado)

    if (chamadoAtivo.status === 'aberto' || chamadoAtivo.status === 'em_atendimento_ia') {
      await processarRespostaIA(chamadoAtivo, historicoAtualizado.map(m => ({ autor_tipo: m.autor_tipo, mensagem: m.mensagem })))
      const { data: chamadoAtualizado } = await supabase.from('chamados_ti').select('*').eq('id', chamadoAtivo.id).single()
      setChamadoAtivo(chamadoAtualizado)
    }
    await carregarChamados()
  }

  const [filtroStatus, setFiltroStatus] = useState('abertos')

  const chamadosFiltrados = chamados
    .filter(c =>
      !busca.trim() || c.assunto?.toLowerCase().includes(busca.toLowerCase()) ||
      String(c.numero).includes(busca.trim())
    )
    .filter(c => {
      if (filtroStatus === 'todos') return true
      if (filtroStatus === 'resolvidos') return c.status === 'resolvido'
      return c.status !== 'resolvido' // 'abertos'
    })
    .sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em))

  if (loading) return <div className={styles.estadoPage}><p className={styles.estado}>Carregando...</p></div>

  // ═══ TELA DE CHAT ═══
  if (chamadoAtivo) {
    const st = STATUS_LABEL[chamadoAtivo.status] || STATUS_LABEL.aberto
    const catInfo = CATEGORIAS.find(c => c.value === chamadoAtivo.categoria)
    return (
      <div className={styles.chatPage}>
        <div className={styles.chatHeader}>
          <button className={styles.btnVoltar} onClick={() => setChamadoAtivo(null)}>←</button>
          <div className={styles.chatHeaderInfo}>
            <p className={styles.chatHeaderTitulo}>{catInfo?.icone} {chamadoAtivo.assunto}</p>
            <div className={styles.chatHeaderBadges}>
              <span className={styles.badgeNumero}>#{String(chamadoAtivo.numero).padStart(5, '0')}</span>
              <span className={styles.badgeStatus} style={{ color: st.cor, background: st.cor + '20' }}>{st.label}</span>
              {chamadoAtivo.urgencia === 'urgente' && <span className={styles.badgeUrgente}>🔴 Urgente</span>}
            </div>
          </div>
          {chamadoAtivo.status !== 'resolvido' && (
            <button className={styles.btnExcluirChamado} onClick={() => setConfirmandoExclusao(chamadoAtivo)} title="Excluir chamado">
              🗑️
            </button>
          )}
        </div>

        <div className={styles.chatCorpo}>
          {mensagens.map(m => (
            <div key={m.id} className={`${styles.msgLinha} ${m.autor_tipo === 'colaborador' ? styles.msgLinhaMinha : ''}`}>
              <div className={`${styles.bolha} ${m.autor_tipo === 'colaborador' ? styles.bolhaMinha : styles.bolhaSuporte}`}>
                {m.autor_tipo !== 'colaborador' && (
                  <span className={styles.bolhaAutor}>{m.autor_tipo === 'tecnico' ? m.autor_nome : 'Suporte'}</span>
                )}
                <p className={styles.bolhaTexto}>{m.mensagem}</p>
                <span className={styles.bolhaHora}>
                  {new Date(m.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          ))}
          {digitando && (
            <div className={styles.msgLinha}>
              <div className={`${styles.bolha} ${styles.bolhaSuporte} ${styles.bolhaDigitando}`}>
                <span className={styles.dot}></span><span className={styles.dot}></span><span className={styles.dot}></span>
              </div>
            </div>
          )}
          <div ref={fimChatRef} />
        </div>

        {chamadoAtivo.status !== 'resolvido' ? (
          <div className={styles.chatInputWrap}>
            <input className={styles.chatInput} value={novaMsg} onChange={e => setNovaMsg(e.target.value)}
              placeholder="Digite sua mensagem..." onKeyDown={e => e.key === 'Enter' && enviarMensagem()} />
            <button className={styles.btnEnviar} onClick={enviarMensagem} disabled={!novaMsg.trim()}>➤</button>
          </div>
        ) : (
          <p className={styles.encerrado}>✅ Chamado resolvido</p>
        )}
      </div>
    )
  }

  // ═══ TELA INICIAL (Home) ═══
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerTopo}>
          <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.headerLogo} />
          <button className={styles.btnSair} onClick={onSair}>Sair</button>
        </div>
        <div className={styles.headerConteudo}>
          <div>
            <p className={styles.saudacao}>Oi, {colaborador.nome.split(' ')[0]}! 👋</p>
            <p className={styles.saudacaoSub}>Como podemos te ajudar hoje?</p>
          </div>
          {(meusEquipamentos.length > 0 || meusPerifericos.length > 0) && (
            <div className={styles.painelEquip}>
              <p className={styles.painelEquipTitulo}>🖥️ Meus itens</p>
              {meusEquipamentos.map(e => (
                <p key={e.id} className={styles.painelEquipItem}>
                  💻 {e.nome}{e.marca ? ` ${e.marca}` : ''}{e.modelo ? ` ${e.modelo}` : ''}
                </p>
              ))}
              {meusPerifericos.map(p => (
                <p key={p.id} className={styles.painelEquipItem}>⌨️ {p.insumo_nome}</p>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={styles.conteudo}>
        <div className={styles.categoriasGrid}>
          {CATEGORIAS.map(c => (
            <button key={c.value} className={styles.categoriaCard} onClick={() => setFluxoNovo({ categoria: c.value, modo: null, urgencia: null })}>
              <span className={styles.categoriaIcone}>{c.icone}</span>
              <span className={styles.categoriaLabel}>{c.label}</span>
            </button>
          ))}
        </div>

        <p className={styles.secaoTitulo}>Meus chamados</p>
        <div className={styles.filtroChips}>
          {[
            { id: 'abertos', label: '🟢 Em aberto' },
            { id: 'resolvidos', label: '✅ Resolvidos' },
            { id: 'todos', label: 'Todos' },
          ].map(f => (
            <button key={f.id} className={filtroStatus === f.id ? styles.chipAtivo : styles.chip}
              onClick={() => setFiltroStatus(f.id)}>{f.label}</button>
          ))}
        </div>
        <input className={styles.inputBusca} placeholder="🔍 Buscar chamado..." value={busca}
          onChange={e => setBusca(e.target.value)} />

        {chamadosFiltrados.length === 0 ? (
          <p className={styles.vazio}>{busca ? 'Nenhum chamado encontrado.' : 'Você ainda não abriu nenhum chamado.'}</p>
        ) : (
          <div className={styles.lista}>
            {chamadosFiltrados.map(c => {
              const st = STATUS_LABEL[c.status] || STATUS_LABEL.aberto
              const catInfo = CATEGORIAS.find(cat => cat.value === c.categoria)
              return (
                <button key={c.id} className={styles.chamadoItem} onClick={() => abrirChat(c)}>
                  <span className={styles.chamadoIcone}>{catInfo?.icone || '📌'}</span>
                  <div className={styles.chamadoInfo}>
                    <p className={styles.chamadoAssunto}>
                      {c.assunto} {c.urgencia === 'urgente' && <span className={styles.pontoUrgente}>🔴</span>}
                    </p>
                    <p className={styles.chamadoData}>#{String(c.numero).padStart(5, '0')} · {new Date(c.criado_em).toLocaleDateString('pt-BR')}</p>
                  </div>
                  <span className={styles.chamadoBadge} style={{ color: st.cor, background: st.cor + '18' }}>{st.label}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {fluxoNovo && (
        <>
          <div className={styles.backdrop} onClick={() => !enviando && setFluxoNovo(null)} />
          <div className={styles.modalUrgencia}>

            {/* Etapa 1: modo — solicitar (rápido) ou conversar */}
            {!fluxoNovo.modo && (
              <>
                <p className={styles.modalTitulo}>Como prefere resolver?</p>
                <p className={styles.modalTexto}>Registra rapidinho, ou já resolve conversando agora.</p>
                <div className={styles.urgenciaBotoes}>
                  <button className={styles.btnNormal} onClick={() => setFluxoNovo(f => ({ ...f, modo: 'direto' }))}>
                    📝 Solicitar atendimento
                  </button>
                  <button className={styles.btnSecundario} onClick={() => setFluxoNovo(f => ({ ...f, modo: 'chat' }))}>
                    💬 Conversar com o suporte
                  </button>
                </div>
              </>
            )}

            {/* Etapa 2: urgência (comum aos dois modos) */}
            {fluxoNovo.modo && !fluxoNovo.urgencia && (
              <>
                <p className={styles.modalTitulo}>Isso é urgente?</p>
                <p className={styles.modalTexto}>Se for algo que está te impedindo de trabalhar agora, marca como urgente.</p>
                <div className={styles.urgenciaBotoes}>
                  <button className={styles.btnUrgente} onClick={() => setFluxoNovo(f => ({ ...f, urgencia: 'urgente' }))} disabled={enviando}>
                    🔴 Sim, é urgente
                  </button>
                  <button className={styles.btnNormal} onClick={() => setFluxoNovo(f => ({ ...f, urgencia: 'normal' }))} disabled={enviando}>
                    Não, pode esperar
                  </button>
                </div>
              </>
            )}

            {/* Etapa 3 (só no modo chat): o useEffect acima já cria e abre o chat */}
            {fluxoNovo.modo === 'chat' && fluxoNovo.urgencia && (
              <p className={styles.modalTexto}>Abrindo conversa...</p>
            )}

            {/* Etapa 3 (só no modo direto): descreve o problema e envia */}
            {fluxoNovo.modo === 'direto' && fluxoNovo.urgencia && (
              <>
                <p className={styles.modalTitulo}>O que você precisa?</p>
                <textarea className={styles.textareaModal} rows={4} placeholder="Descreve rapidinho o que está acontecendo..."
                  value={descricaoDireto} onChange={e => setDescricaoDireto(e.target.value)} autoFocus />
                <button className={styles.btnNormal} style={{ marginTop: 12, width: '100%' }}
                  onClick={() => criarChamadoDireto(fluxoNovo.categoria, fluxoNovo.urgencia, descricaoDireto)}
                  disabled={enviando || !descricaoDireto.trim()}>
                  {enviando ? 'Enviando...' : 'Enviar chamado'}
                </button>
              </>
            )}
          </div>
        </>
      )}

      {confirmandoExclusao && (
        <>
          <div className={styles.backdrop} onClick={() => setConfirmandoExclusao(null)} />
          <div className={styles.modalUrgencia}>
            <p className={styles.modalTitulo}>🗑️ Excluir chamado?</p>
            <p className={styles.modalTexto}>
              "{confirmandoExclusao.assunto}" (#{String(confirmandoExclusao.numero).padStart(5, '0')}) será excluído. Essa ação não pode ser desfeita.
            </p>
            <div className={styles.urgenciaBotoes}>
              <button className={styles.btnUrgente} onClick={excluirChamado}>🗑️ Sim, excluir</button>
              <button className={styles.btnNormal} onClick={() => setConfirmandoExclusao(null)}>Cancelar</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}