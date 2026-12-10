// src/pages/dp/ferias/FeriasLayout.jsx — casca do módulo: abas, guarda de acesso e dados compartilhados
import { NavLink, Outlet, Navigate } from 'react-router-dom'
import { useAuth } from '../../../hooks/useAuth'
import { podeVer } from '../../../lib/permissoes'
import { useFerias } from './useFerias'
import styles from './Ferias.module.css'

export default function FeriasLayout() {
  const { perfil } = useAuth()
  const f = useFerias()
  if (!perfil) return null
  if (!podeVer(perfil.perfil, 'acessarDP')) return <Navigate to="/" replace />

  const pend = f.kpis ? f.kpis.pendentesFerias + f.kpis.pendentesFolgas : 0
  const abas = [
    { to: '/dp/ferias', label: 'Painel', end: true },
    { to: '/dp/ferias/solicitacoes', label: 'Solicitações', badge: pend },
    { to: '/dp/ferias/controle', label: 'Controle por colaborador' },
    { to: '/dp/ferias/calendario', label: 'Calendário' },
    { to: '/dp/ferias/historico', label: 'Histórico' },
    { to: '/dp/ferias/implantacao', label: 'Implantação' },
    { to: '/dp/ferias/regras', label: 'Regras' },
  ]
  return (
    <div className={styles.page}>
      <h1 className={styles.titulo}>Férias e folgas</h1>
      <nav className={styles.abas}>
        {abas.map(a => (
          <NavLink key={a.to} to={a.to} end={a.end} className={({ isActive }) => `${styles.aba} ${isActive ? styles.abaAtiva : ''}`}>
            {a.label}{a.badge > 0 && <span className={styles.badgeNum}>{a.badge}</span>}
          </NavLink>
        ))}
      </nav>
      {f.erro && <div className={styles.erro}>{f.erro} — se for "relation does not exist", rode o SQL 334 no Supabase.</div>}
      {f.carregando ? <div className={styles.estado}>Carregando…</div> : f.dados && <Outlet context={{ ...f, perfil }} />}
    </div>
  )
}
