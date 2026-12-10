// src/pages/lideres/LideresLayout.jsx — casca do módulo: acesso (vem do banco), título e abas
import { NavLink, Outlet, Navigate, useOutletContext } from 'react-router-dom'
import { getAcesso } from '../../lib/liderancaService'
import { useAsync } from './LideresUI'
import styles from './Lideres.module.css'

export const useAcesso = () => useOutletContext().acesso
export const ehGestao = (a) => !!a && (a.global || (a.setores || []).length > 0)

export default function LideresLayout() {
  const { dados: acesso, carregando, erro } = useAsync(getAcesso, [])

  if (carregando) return <div className={styles.estado}>Carregando…</div>
  if (erro) return <div className={styles.page}><div className={styles.erro}>{erro}</div></div>

  const gestao = ehGestao(acesso)
  const minha = !!acesso.colaborador_id
  if (!gestao && !minha && !acesso.rh) {
    return (
      <div className={styles.page}>
        <h1 className={styles.titulo}>Liderança</h1>
        <div className={styles.aviso}>Seu usuário ainda não tem um papel de liderança nem um cadastro de colaborador vinculado. Peça à Direção para atribuir o papel em <b>Liderança → Papéis</b>.</div>
      </div>
    )
  }

  const abas = [
    gestao && { to: '/lideres', label: 'Painel da equipe', end: true },
    minha && { to: '/lideres/minha-ficha', label: 'Minha ficha' },
    (gestao || acesso.rh) && { to: '/lideres/encaminhamentos', label: acesso.rh && !gestao ? 'Enviados ao DP' : 'Encaminhamentos' },
    (gestao || acesso.rh) && { to: '/lideres/relatorios', label: 'Relatórios' },
    acesso.global && { to: '/lideres/auditoria', label: 'Auditoria' },
    acesso.direcao && { to: '/lideres/papeis', label: 'Papéis' },
  ].filter(Boolean)

  return (
    <div className={styles.page}>
      <h1 className={styles.titulo}>Liderança</h1>
      <p className={styles.sub}>Ficha técnica, indicador de performance e PDI por colaborador · revisão a cada trimestre ({acesso.trimestre.replace('-T', ' · T')})</p>
      <nav className={styles.abas}>
        {abas.map(a => (
          <NavLink key={a.to} to={a.to} end={a.end}
            className={({ isActive }) => `${styles.aba} ${isActive ? styles.abaAtiva : ''}`}>{a.label}</NavLink>
        ))}
      </nav>
      <Outlet context={{ acesso }} />
    </div>
  )
}

/** Rota index: gestão vai ao painel; colaborador à própria ficha; RH (sem os dois) aos encaminhamentos enviados ao DP. */
export function LideresInicio({ children }) {
  const acesso = useAcesso()
  if (ehGestao(acesso)) return children
  return <Navigate to={acesso.colaborador_id ? '/lideres/minha-ficha' : '/lideres/encaminhamentos'} replace />
}
