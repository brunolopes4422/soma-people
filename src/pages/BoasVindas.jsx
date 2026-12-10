import { useEffect, useState, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import styles from './BoasVindas.module.css'

// ⚙️ ID do vídeo do YouTube (não listado). Ex: youtu.be/AbC123 → 'AbC123'
const YOUTUBE_ID = 'yonKc18R9pU'

// ⚙️ EDITE AQUI o conteúdo institucional (é o mesmo para todos)
const SOBRE_SOMA = {
  titulo: 'Sobre a Soma Prime',
  paragrafos: [
    'A Soma Prime Contabilidade nasceu com o propósito de ir além dos números: somamos conhecimento, tecnologia e pessoas para entregar uma contabilidade moderna, humana e estratégica.',
    'Nossa cultura é feita de colaboração, excelência e cuidado com cada cliente e cada colega. Aqui, cada pessoa faz parte de um time que cresce junto.',
  ],
}

// Plataformas principais do dia a dia
const FERRAMENTAS = [
  { nome: 'ZapContábil', descricao: 'Nossa plataforma de WhatsApp', url: 'https://leonorfroes.zapcontabil.chat/', icone: '💬' },
  { nome: 'GClick', descricao: 'Nosso sistema de controle', url: 'https://appp.gclick.com.br/', icone: '🗂️' },
]

// Ferramentas do dia a dia / links úteis
const LINKS_UTEIS = [
  { nome: 'Sistema SCI Único', descricao: 'Acessado via área remota (VPN/Área de Trabalho Remota)', url: '#' },
  { nome: 'Emissão de DAS (Simples Nacional)', descricao: 'Portal do Simples Nacional', url: 'https://www8.receita.fazenda.gov.br/SimplesNacional/' },
  { nome: 'e-CAC (Receita Federal)', descricao: 'Centro Virtual de Atendimento', url: 'https://cav.receita.fazenda.gov.br/' },
  { nome: 'Portal GOV.BR', descricao: 'Serviços do governo', url: 'https://www.gov.br/' },
]

// Descrições dos perfis DISC (fit cultural)
const PERFIL_LABEL = {
  D: { nome: 'Executor', cor: '#C03030', descricao: 'Você é movido a resultados, gosta de desafios e toma decisões com agilidade.' },
  I: { nome: 'Comunicador', cor: '#B07D20', descricao: 'Você inspira e conecta pessoas, traz entusiasmo e leveza ao ambiente.' },
  S: { nome: 'Cooperador', cor: '#1A7A4A', descricao: 'Você traz estabilidade, empatia e constância, fortalecendo o time.' },
  C: { nome: 'Analista', cor: '#2563EB', descricao: 'Você preza pela qualidade, organização e precisão em tudo que faz.' },
}

export default function BoasVindas() {
  const { token } = useParams()
  const [estado, setEstado] = useState('carregando')  // carregando | valido | invalido
  const [nome, setNome] = useState('')
  const [disc, setDisc] = useState(null)
  const [emailCorp, setEmailCorp] = useState('')
  const [usuarioGclick, setUsuarioGclick] = useState('')
  const [usuarioSU, setUsuarioSU] = useState('')
  const [videoTerminou, setVideoTerminou] = useState(false)
  const [videoIniciado, setVideoIniciado] = useState(false)
  const playerRef = useRef(null)
  const playerDivRef = useRef(null)

  useEffect(() => { validar() }, [token])

  // Carrega a IFrame API do YouTube; player só é criado quando a pessoa clica na capa
  useEffect(() => {
    if (estado !== 'valido' || !videoIniciado) return

    function criarPlayer() {
      if (!playerDivRef.current || playerRef.current) return
      playerRef.current = new window.YT.Player(playerDivRef.current, {
        videoId: YOUTUBE_ID,
        playerVars: {
          autoplay: 1, mute: 0, rel: 0, modestbranding: 1,
          controls: 1, playsinline: 1, fs: 1,
        },
        events: {
          onReady: (e) => { e.target.playVideo() },
          onStateChange: (e) => {
            if (e.data === window.YT.PlayerState.ENDED) setVideoTerminou(true)
          },
        },
      })
    }

    if (window.YT && window.YT.Player) {
      criarPlayer()
    } else {
      const tag = document.createElement('script')
      tag.src = 'https://www.youtube.com/iframe_api'
      document.body.appendChild(tag)
      window.onYouTubeIframeAPIReady = criarPlayer
    }
  }, [estado, videoIniciado])

  async function validar() {
    const { data, error } = await supabase.rpc('obter_boasvindas', { p_token: token })
    const registro = Array.isArray(data) ? data[0] : data

    if (!error && registro?.nome) {
      setNome(registro.nome || '')
      setDisc(registro.disc_pct || null)
      setEmailCorp(registro.email_corporativo || '')
      setUsuarioGclick(registro.usuario_gclick || '')
      setUsuarioSU(registro.usuario_sistema_unico || '')
      setEstado('valido')
    } else {
      setEstado('invalido')
    }
  }

  if (estado === 'carregando') return (
    <div className={styles.page}><div className={styles.container}><p className={styles.carregando}>Carregando...</p></div></div>
  )

  if (estado === 'invalido') return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.aviso}>
          <span className={styles.avisoIcon}>🔒</span>
          <h2>Link inválido</h2>
          <p>Este link de boas-vindas não é válido. Solicite um novo ao RH.</p>
        </div>
      </div>
    </div>
  )

  const primeiroNome = nome.split(' ')[0]
  const perfilDisc = disc?.predominante ? PERFIL_LABEL[disc.predominante] : null

  return (
    <div className={styles.page}>
      <div className={styles.container}>

        {/* Hero + vídeo em destaque */}
        <div className={styles.hero}>
          <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
          <h1 className={styles.heroTitulo}>Bem-vindo(a), {primeiroNome}! 🎉</h1>
          <p className={styles.heroSubtitulo}>Uma palavra de boas-vindas da nossa CEO Leonor Froes</p>
        </div>

        <div className={styles.videoBloco}>
          <div className={styles.videoWrap}>
            {!videoIniciado ? (
              <button className={styles.capa} onClick={() => setVideoIniciado(true)}
                style={{ backgroundImage: `url(https://img.youtube.com/vi/${YOUTUBE_ID}/maxresdefault.jpg)` }}>
                <div className={styles.capaOverlay}>
                  <span className={styles.capaPlay}>▶</span>
                  <span className={styles.capaTexto}>Temos uma mensagem para você</span>
                  <span className={styles.capaSub}>Clique para assistir</span>
                </div>
              </button>
            ) : (
              <div ref={playerDivRef} className={styles.video} />
            )}
          </div>
          {videoIniciado && (!videoTerminou ? (
            <p className={styles.videoAviso}>▶ Assista à mensagem completa para continuar</p>
          ) : (
            <p className={styles.videoOk}>✓ Obrigado por assistir! Role para conhecer mais</p>
          ))}
        </div>

        {/* Conteúdo liberado só após o vídeo terminar */}
        <div className={`${styles.conteudo} ${videoTerminou ? styles.liberado : styles.bloqueado}`}>

          {perfilDisc && (
            <div className={styles.fitCard}>
              <span className={styles.fitTag}>Seu perfil comportamental</span>
              <h3 className={styles.fitTitulo}>Você é um perfil <strong style={{ color: perfilDisc.cor }}>{perfilDisc.nome}</strong></h3>
              <p className={styles.fitTexto}>{perfilDisc.descricao}</p>
            </div>
          )}

          <div className={styles.secaoCard}>
            <h2 className={styles.secaoTitulo}>{SOBRE_SOMA.titulo}</h2>
            {SOBRE_SOMA.paragrafos.map((p, i) => <p key={i} className={styles.secaoTexto}>{p}</p>)}
          </div>

          {/* Acesso do colaborador */}
          <div className={styles.secaoCard}>
            <h2 className={styles.secaoTitulo}>Seu acesso</h2>
            <div className={styles.acessoBox}>
              <div className={styles.acessoLinha}>
                <span className={styles.acessoLabel}>Seu e-mail corporativo</span>
                {emailCorp
                  ? <span className={styles.acessoValor}>{emailCorp}</span>
                  : <span className={styles.acessoPendente}>Consulte seu líder para receber seu e-mail</span>}
              </div>
              <div className={styles.acessoLinha}>
                <span className={styles.acessoLabel}>Senha padrão</span>
                <span className={styles.acessoValor}>Soma@4425</span>
              </div>
              <p className={styles.acessoNota}>Recomendamos alterar a senha padrão no primeiro acesso.</p>
            </div>
          </div>

          <div className={styles.secaoCard}>
            <h2 className={styles.secaoTitulo}>Nossas plataformas</h2>
            <div className={styles.ferramentasGrid}>
              {FERRAMENTAS.map(f => (
                <a key={f.nome} href={f.url} target="_blank" rel="noreferrer" className={styles.ferramentaItem}>
                  <span className={styles.ferramentaIcone}>{f.icone}</span>
                  <div>
                    <span className={styles.ferramentaNome}>{f.nome}</span>
                    <span className={styles.ferramentaDesc}>{f.descricao}</span>
                  </div>
                </a>
              ))}
            </div>
            {/* Acesso específico do GClick */}
            <div className={styles.gclickBox}>
              <span className={styles.acessoLabel}>Seu usuário no GClick</span>
              {usuarioGclick
                ? <span className={styles.acessoValor}>{usuarioGclick}</span>
                : <span className={styles.acessoPendente}>Consulte seu líder para receber seu usuário do GClick</span>}
              <p className={styles.acessoNota}>No GClick, o acesso é feito pelo usuário (não pelo e-mail), com a mesma senha padrão.</p>
            </div>
          </div>

          <div className={styles.secaoCard}>
            <h2 className={styles.secaoTitulo}>Ferramentas do dia a dia</h2>
            <div className={styles.linksLista}>
              {LINKS_UTEIS.map(l => (
                <a key={l.nome} href={l.url} target="_blank" rel="noreferrer" className={styles.linkItem}>
                  <div>
                    <span className={styles.linkNome}>{l.nome}</span>
                    {l.descricao && <span className={styles.linkDesc}>{l.descricao}</span>}
                  </div>
                  <span className={styles.linkSeta}>→</span>
                </a>
              ))}
            </div>
            {/* Acesso do Sistema Único (SCI) */}
            <div className={styles.gclickBox}>
              <span className={styles.acessoLabel}>Seu usuário no Sistema Único (SCI)</span>
              {usuarioSU
                ? <span className={styles.acessoValor}>{usuarioSU}</span>
                : <span className={styles.acessoPendente}>Consulte seu gestor para receber seu usuário do Sistema Único</span>}
              <p className={styles.acessoNota}>O Sistema Único é acessado via área de trabalho remota, usando este usuário e a senha padrão. Se não funcionar, consulte seu gestor.</p>
            </div>
          </div>

          <div className={styles.fechamento}>
            <p className={styles.fechamentoTexto}>
              Estamos muito felizes por ter você conosco, <strong>{primeiroNome}</strong>.<br/>
              Seja bem-vindo(a) à família Soma Prime! 💛
            </p>
          </div>
        </div>

        <p className={styles.rodape}>Soma Prime Contabilidade</p>
      </div>
    </div>
  )
}