import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { interpretarBusca } from '../../lib/iaService'
import MiniDisc from '../../components/talent/MiniDisc'
import styles from './BancoTalentos.module.css'

export default function BancoTalentos() {
  const navigate = useNavigate()
  const { perfil } = useAuth()
  const [candidatos, setCandidatos]   = useState([])
  const [loading, setLoading]         = useState(true)
  const [busca, setBusca]             = useState('')
  const [buscando, setBuscando]       = useState(false)
  const [filtroNivel, setFiltroNivel] = useState('todos')
  const [filtroStatus, setFiltroStatus] = useState('todos')
  const [filtroSetor, setFiltroSetor]   = useState('todos')
  const [filtroAprendiz, setFiltroAprendiz] = useState(false)
  const [deletando, setDeletando]     = useState(null)
  const [filtroRetorno, setFiltroRetorno] = useState('todos')   // todos | pendente | retornado
  const [ordem, setOrdem]             = useState('recentes')  // recentes | antigos | fila | nome

  useEffect(() => { carregar() }, [])

  async function carregar() {
    setLoading(true)
    const { data } = await supabase
      .from('candidatos').select('*')
      .order('created_at', { ascending: false })
    setCandidatos(data ?? [])
    setLoading(false)
  }

  // Marca/desmarca "retorno dado". Otimista: atualiza a tela e desfaz se o banco recusar.
  async function alternarRetorno(c) {
    const dado = c.retorno_status === 'retornado'
    const novo = dado
      ? { retorno_status: 'pendente',   retorno_em: null,                       retorno_por: null }
      : { retorno_status: 'retornado',  retorno_em: new Date().toISOString(),   retorno_por: perfil?.nome ?? null }
    const antes = { retorno_status: c.retorno_status, retorno_em: c.retorno_em, retorno_por: c.retorno_por }
    setCandidatos(prev => prev.map(x => x.id === c.id ? { ...x, ...novo } : x))
    const { error } = await supabase.from('candidatos').update(novo).eq('id', c.id)
    if (error) {
      setCandidatos(prev => prev.map(x => x.id === c.id ? { ...x, ...antes } : x))
      alert('Não foi possível salvar o retorno: ' + error.message)
    }
  }

  async function buscarComIA() {
    if (!busca.trim()) return
    setBuscando(true)
    try {
      const filtros = await interpretarBusca(busca)
      setFiltroNivel(filtros.nivel === 'qualquer' ? 'todos' : filtros.nivel)
    } catch {}
    setBuscando(false)
  }

  const filtrados = candidatos.filter(c => {
    // "todos" mostra o processo ativo (esconde contratados e rejeitados)
    const matchStatus =
      filtroStatus === 'todos'        ? (c.status !== 'convertido' && c.status !== 'rejeitado')
      : filtroStatus === 'convertido' ? c.status === 'convertido'
      : filtroStatus === 'rejeitado'  ? c.status === 'rejeitado'
      : c.status === filtroStatus
    const matchNivel  = filtroNivel === 'todos' || c.nivel === filtroNivel
    const setor = c.analise_json?.setor_pretendido || ''
    const matchSetor  = filtroSetor === 'todos' || setor === filtroSetor
    const matchAprendiz = !filtroAprendiz || ehJovemAprendiz(c)
    const matchBusca  = !busca || c.nome.toLowerCase().includes(busca.toLowerCase()) ||
                        (c.analise_json?.area_indicada || '').toLowerCase().includes(busca.toLowerCase()) ||
                        setor.toLowerCase().includes(busca.toLowerCase())
    const matchRetorno = filtroRetorno === 'todos' || (c.retorno_status || 'pendente') === filtroRetorno
    return matchStatus && matchNivel && matchSetor && matchAprendiz && matchBusca && matchRetorno
  })
  .sort((a, b) => {
    const da = new Date(a.created_at).getTime(), db = new Date(b.created_at).getTime()
    if (ordem === 'antigos') return da - db
    if (ordem === 'nome')    return a.nome.localeCompare(b.nome, 'pt-BR')
    if (ordem === 'fila') {   // quem está esperando resposta há mais tempo vem primeiro; já respondidos vão pro fim
      const pa = (a.retorno_status || 'pendente') === 'pendente', pb = (b.retorno_status || 'pendente') === 'pendente'
      if (pa !== pb) return pa ? -1 : 1
      return da - db
    }
    return db - da             // recentes
  })

  const semRetorno = candidatos.filter(c =>
    (c.retorno_status || 'pendente') === 'pendente' && c.status !== 'convertido' && c.status !== 'rejeitado').length

  // Setores pretendidos únicos (para o filtro)
  const setoresDisponiveis = ['todos', ...Array.from(new Set(
    candidatos.map(c => c.analise_json?.setor_pretendido).filter(Boolean)
  )).sort()]

  // Rótulos amigáveis dos status
  const LABEL_STATUS = {
    todos: 'Todos', novo: 'Novos', analisado: 'Analisando',
    aprovado: 'Banco de talentos', rejeitado: 'Rejeitados', convertido: 'Contratados',
  }

  // Jovem Aprendiz = escolheu no formulário OU o RH marcou manualmente
  function ehJovemAprendiz(c) {
    return c.analise_json?.setor_pretendido === 'Jovem Aprendiz'
        || c.analise_json?.marcado_aprendiz === true
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Recrutamento</h1>
          <p className={styles.subtitle}>
            {filtrados.length} exibidos · {candidatos.filter(c => c.status === 'novo').length} novos aguardando análise · {semRetorno} sem retorno
          </p>
        </div>
      </div>

      <div className={styles.buscaBox}>
        <input className={styles.buscaInput}
          placeholder='Busca inteligente: "quero alguém comunicativo para comercial"'
          value={busca} onChange={e => setBusca(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && buscarComIA()} />
        <button className={styles.btnBuscar} onClick={buscarComIA} disabled={buscando}>
          {buscando ? '⏳' : '🔍 Buscar com IA'}
        </button>
      </div>

      <div className={styles.filtros}>
        {['todos','novo','analisado','aprovado','rejeitado','convertido'].map(s => (
          <button key={s}
            className={`${styles.filtro} ${filtroStatus === s ? styles.filtroOn : ''}`}
            onClick={() => setFiltroStatus(s)}>{LABEL_STATUS[s]}</button>
        ))}
        <div className={styles.sep} />
        <button
          className={`${styles.filtro} ${filtroAprendiz ? styles.filtroOn : ''}`}
          onClick={() => setFiltroAprendiz(v => !v)}>
          🎓 Jovem Aprendiz
        </button>
      </div>

      <div className={styles.filtrosSecundarios}>
        <select className={styles.selectFiltro} value={filtroSetor} onChange={e => setFiltroSetor(e.target.value)}>
          {setoresDisponiveis.map(s => (
            <option key={s} value={s}>{s === 'todos' ? 'Todos os setores desejados' : s}</option>
          ))}
        </select>
        <select className={styles.selectFiltro} value={filtroNivel} onChange={e => setFiltroNivel(e.target.value)}>
          {['todos','iniciante','medio','avancado'].map(n => (
            <option key={n} value={n}>{n === 'todos' ? 'Todos os níveis' : n}</option>
          ))}
        </select>
        <select className={styles.selectFiltro} value={filtroRetorno} onChange={e => setFiltroRetorno(e.target.value)}>
          <option value="todos">Retorno: todos</option>
          <option value="pendente">⏳ Sem retorno</option>
          <option value="retornado">✓ Retorno dado</option>
        </select>
        <select className={styles.selectFiltro} value={ordem} onChange={e => setOrdem(e.target.value)}>
          <option value="recentes">Mais recentes primeiro</option>
          <option value="antigos">Mais antigos primeiro</option>
          <option value="fila">Aguardando retorno há mais tempo</option>
          <option value="nome">Nome (A–Z)</option>
        </select>
      </div>

      {loading ? <p className={styles.estado}>Carregando...</p>
      : filtrados.length === 0 ? <p className={styles.estado}>Nenhum candidato encontrado.</p>
      : (
        <div className={styles.grid}>
          {filtrados.map((c, i) => {
            const discPct = c.analise_json?.disc_pct
            const retornado = c.retorno_status === 'retornado'
            const dias = diasDesde(c.created_at)
            const atrasado = !retornado && dias >= 7 && c.status !== 'convertido' && c.status !== 'rejeitado'
            return (
              <div key={c.id} className={styles.card}>
                <div className={styles.cardTopo}>
                  <span className={styles.pos}>#{i+1}</span>
                  <div className={styles.avatar}
                    onClick={() => navigate(`/talentos/${c.id}`)} style={{cursor:'pointer'}}>
                    {iniciais(c.nome)}
                  </div>
                  <div className={styles.cardInfo}
                    onClick={() => navigate(`/talentos/${c.id}`)} style={{cursor:'pointer'}}>
                    <span className={styles.cardNome}>{c.nome}</span>
                    {c.analise_json?.setor_pretendido && (
                      <span className={styles.cardCargo}>🎯 {c.analise_json.setor_pretendido}</span>
                    )}
                    <span className={styles.cardEmail}>{c.email}</span>
                  </div>
                </div>

                <div className={styles.cardData} title={new Date(c.created_at).toLocaleString('pt-BR')}>
                  <span>📅 Enviou em {new Date(c.created_at).toLocaleDateString('pt-BR')}</span>
                  <span className={styles.cardDataRel}>{textoDias(dias)}</span>
                </div>

                {c.telefone && (
                  <a className={styles.cardWhatsapp}
                    href={`https://wa.me/55${(c.telefone || '').replace(/\D/g, '')}`}
                    target="_blank" rel="noreferrer"
                    onClick={e => e.stopPropagation()}>
                    💬 {c.telefone}
                  </a>
                )}

                <div className={styles.discWrap}>
                  <MiniDisc discPct={discPct} />
                </div>

                {c.analise_json?.perfil && (
                  <p className={styles.perfil}>{c.analise_json.perfil}</p>
                )}

                <div className={styles.cardAcoes}>
                  <span className={`${styles.statusBadge} ${styles['status_' + c.status]}`}>
                    {LABEL_STATUS[c.status] || c.status}
                  </span>
                  {ehJovemAprendiz(c) && (
                    <span className={styles.badgeAprendiz}>🎓 Aprendiz</span>
                  )}
                </div>

                <button
                  className={`${styles.btnRetorno} ${retornado ? styles.btnRetornoOk : atrasado ? styles.btnRetornoAtraso : ''}`}
                  onClick={() => alternarRetorno(c)}
                  title={retornado ? 'Clique para desfazer' : 'Clique quando responder o candidato'}>
                  {retornado
                    ? `✓ Retorno dado em ${new Date(c.retorno_em).toLocaleDateString('pt-BR')}${c.retorno_por ? ' · ' + c.retorno_por.split(' ')[0] : ''}`
                    : atrasado ? `⏳ Sem retorno há ${dias} dias` : '⏳ Sem retorno — marcar como respondido'}
                </button>

                <div className={styles.cardBotoes}>
                  {c.status === 'convertido' && c.colaborador_id ? (
                    <button className={styles.btnVerFicha} onClick={() => navigate(`/colaboradores/${c.colaborador_id}`)}>
                      Ver colaborador →
                    </button>
                  ) : (
                    <button className={styles.btnVerFicha} onClick={() => navigate(`/talentos/${c.id}`)}>
                      Ver ficha →
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// dias corridos (calendário local) desde a data de envio
function diasDesde(iso) {
  const d = new Date(iso), h = new Date()
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  const b = Date.UTC(h.getFullYear(), h.getMonth(), h.getDate())
  return Math.max(0, Math.round((b - a) / 86400000))
}
function textoDias(n) { return n === 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias` }

function iniciais(nome) { return (nome||'?').split(' ').slice(0,2).map(n=>n[0]).join('').toUpperCase() }