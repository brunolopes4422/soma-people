import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { podeVer } from '../lib/permissoes'
import MiniDisc from '../components/talent/MiniDisc'
import styles from './ListaColaboradores.module.css'

export default function ListaColaboradores() {
  const navigate = useNavigate()
  const { perfil } = useAuth()
  const [colaboradores, setColaboradores] = useState([])
  const [loading, setLoading]             = useState(true)
  const [busca, setBusca]                 = useState('')
  const [filtroDept, setFiltroDept]       = useState('todos')
  const [filtroStatus, setFiltroStatus]   = useState('ativo')

  useEffect(() => { carregar() }, [])

  async function carregar() {
    setLoading(true)
    const { data } = await supabase
      .from('colaboradores')
      .select('id, nome, cargo, departamento, status, score_geral, foto_url, data_admissao, analise_json, email_corporativo, whatsapp')
      .order('nome')
    setColaboradores(data ?? [])
    setLoading(false)
  }

  const departamentos = ['todos', ...new Set(colaboradores.map(c => c.departamento).filter(Boolean))]

  const termo = busca.trim().toLowerCase()
  const filtrados = colaboradores.filter(c => {
    const matchBusca  = !termo || [c.nome, c.cargo, c.email_corporativo].some(v => (v || '').toLowerCase().includes(termo))
    const matchDept   = filtroDept === 'todos' || c.departamento === filtroDept
    const matchStatus = filtroStatus === 'todos' || c.status === filtroStatus
    return matchBusca && matchDept && matchStatus
  })

  const ativos  = colaboradores.filter(c => c.status === 'ativo').length
  const comDisc = colaboradores.filter(c => c.analise_json?.disc_pct?.total > 0).length

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Colaboradores</h1>
          <p className={styles.subtitle}>
            {ativos} ativos · {comDisc} com DISC mapeado
          </p>
        </div>
        {podeVer(perfil?.perfil, 'editarColaborador') && (
          <button className={styles.btnNovo} onClick={() => navigate('/colaboradores/novo')}>
            + Novo colaborador
          </button>
        )}
      </div>

      <div className={styles.toolbar}>
        <input className={styles.busca} placeholder="Buscar por nome, cargo ou e-mail..."
          value={busca} onChange={e => setBusca(e.target.value)} />
        <div className={styles.filtroGrupo}>
          {['ativo','afastado','desligado','todos'].map(s => (
            <button key={s}
              className={`${styles.filtro} ${filtroStatus === s ? styles.filtroOn : ''}`}
              onClick={() => setFiltroStatus(s)}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <select className={styles.select} value={filtroDept} onChange={e => setFiltroDept(e.target.value)}>
          {departamentos.map(d => (
            <option key={d} value={d}>{d === 'todos' ? 'Todos os departamentos' : d}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className={styles.estado}>Carregando...</p>
      ) : filtrados.length === 0 ? (
        <p className={styles.estado}>Nenhum colaborador encontrado.</p>
      ) : (
        <div className={styles.grid}>
          {filtrados.map(c => <CardColaborador key={c.id} c={c} onAbrir={() => navigate(`/colaboradores/${c.id}`)} />)}
        </div>
      )}
    </div>
  )
}

// Card inteiro clicável (abre a ficha completa). O botão invisível por cima cobre o card;
// os botões de copiar / WhatsApp ficam acima dele (z-index) e não abrem a ficha.
function CardColaborador({ c, onAbrir }) {
  const [copiado, setCopiado] = useState(false)
  const wa = linkWhatsApp(c.whatsapp)

  async function copiarEmail() {
    try { await navigator.clipboard.writeText(c.email_corporativo); setCopiado(true); setTimeout(() => setCopiado(false), 1500) } catch { /* sem permissão da área de transferência */ }
  }

  return (
    <div className={styles.card}>
      <button className={styles.cardLink} onClick={onAbrir} aria-label={`Abrir cadastro de ${c.nome}`} />

      <div className={styles.cardCorpo}>
        <div className={styles.cardTopo}>
          <div className={styles.avatar}>
            {c.foto_url ? <img src={c.foto_url} alt="" /> : iniciais(c.nome)}
          </div>
          <div className={styles.cardInfo}>
            <span className={styles.cardNome}>{c.nome}</span>
            <span className={styles.cardCargo}>{c.cargo || '—'}</span>
            <span className={styles.cardDept}>{c.departamento || '—'}</span>
          </div>
        </div>

        <div className={styles.contatos}>
          <div className={styles.contatoLinha}>
            <span className={styles.contatoIcone} aria-hidden="true">✉</span>
            {c.email_corporativo
              ? <>
                  <span className={styles.contatoTexto} title={c.email_corporativo}>{c.email_corporativo}</span>
                  <button className={styles.miniBtn} onClick={copiarEmail}>{copiado ? 'Copiado ✓' : 'Copiar'}</button>
                </>
              : <span className={styles.contatoVazio}>e-mail não informado</span>}
          </div>
          <div className={styles.contatoLinha}>
            <span className={styles.contatoIcone} aria-hidden="true">💬</span>
            {c.whatsapp
              ? <>
                  <span className={styles.contatoTexto}>{formatarFone(c.whatsapp)}</span>
                  {wa && <a className={styles.miniBtn} href={wa} target="_blank" rel="noreferrer">Abrir</a>}
                </>
              : <span className={styles.contatoVazio}>WhatsApp não informado</span>}
          </div>
        </div>

        <div className={styles.discWrap}>
          <MiniDisc discPct={c.analise_json?.disc_pct} />
        </div>

        <div className={styles.cardRodape}>
          <span className={`${styles.statusBadge} ${styles['status_' + c.status]}`}>{c.status}</span>
          {c.data_admissao && <span className={styles.cardDesde}>desde {mesAno(c.data_admissao)}</span>}
        </div>
      </div>
    </div>
  )
}

function iniciais(nome) { return (nome || '?').split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() }

// datas 'YYYY-MM-DD' sempre locais (new Date('YYYY-MM-DD') seria UTC e erraria 1 dia)
const mesAno = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
  .toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '')

function formatarFone(f) {
  const d = String(f || '').replace(/\D/g, '')
  const n = d.length > 11 && d.startsWith('55') ? d.slice(2) : d
  if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`
  if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`
  return f || ''
}

function linkWhatsApp(f) {
  const d = String(f || '').replace(/\D/g, '')
  if (d.length < 10) return null
  return `https://wa.me/${d.startsWith('55') && d.length > 11 ? d : '55' + d}`
}