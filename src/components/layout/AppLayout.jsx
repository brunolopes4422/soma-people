import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { podeVer } from '../../lib/permissoes'
import { supabase } from '../../lib/supabase'
import TrocarSenhaObrigatoria from './TrocarSenhaObrigatoria'
import styles from './AppLayout.module.css'

const NAV = [
  {
    grupo: 'Equipe',
    itens: [
      { to: '/equipe',        label: 'Dashboard',        icon: '📊' },
      { to: '/colaboradores', label: 'Colaboradores',   icon: '👥' },
      { to: '/uniformes',     label: 'Uniformes',        icon: '👕' },
      { to: '/relatorios',    label: 'Relatórios',       icon: '📈' },
    ]
  },
  {
    grupo: 'Departamento Pessoal',
    itens: [
      { to: '/dp/ferias', label: 'Férias e folgas', icon: '🏖️', permissao: 'acessarDP' },
      { to: '/dp/atestados', label: 'Atestados', icon: '🩺', permissao: 'acessarDP' },
    ]
  },
  {
    grupo: 'Liderança',
    itens: [
      { to: '/lideres', label: 'Ficha técnica e PDI', icon: '🧭', permissao: 'acessarLideres' },
    ]
  },
  {
    grupo: 'Avaliações',
    itens: [
      { to: '/formularios', label: 'Formulários', icon: '📋' },
    ]
  },
  {
    grupo: 'Talentos',
    itens: [
      { to: '/talentos',         label: 'Recrutamento',      icon: '🎯' },
    ]
  },
  {
    grupo: 'Sistema',
    itens: [
      { to: '/usuarios',  label: 'Usuários',  icon: '👤', restrito: true },
      { to: '/config-ia', label: 'Configuração da IA', icon: '🤖', restrito: true },
      { to: '/cargos',    label: 'Setores e cargos', icon: '🏷️', restrito: true },
      { to: '/auditoria', label: 'Auditoria', icon: '🔒', restrito: true },
    ]
  },
]

export default function AppLayout() {
  const { perfil, signOut } = useAuth()
  const navigate = useNavigate()
  const [saindo, setSaindo]         = useState(false)
  const [menuAberto, setMenuAberto] = useState(false)
  const [navMobile, setNavMobile]   = useState(false)
  const [modalPerfil, setModalPerfil] = useState(false)
  const [modalSenha, setModalSenha]   = useState(false)
  const [nome, setNome]               = useState(perfil?.nome || '')
  const [senhaAtual, setSenhaAtual]   = useState('')
  const [novaSenha, setNovaSenha]     = useState('')
  const [salvando, setSalvando]       = useState(false)
  const [msg, setMsg]                 = useState('')

  async function handleSignOut() {
    setSaindo(true)
    await signOut()
    navigate('/login')
  }

  async function salvarNome() {
    if (!nome.trim()) return
    setSalvando(true); setMsg('')
    try {
      await supabase.from('users_soma').update({ nome }).eq('id', perfil.id)
      setMsg('Nome atualizado!')
      setTimeout(() => { setMsg(''); setModalPerfil(false) }, 1500)
    } catch (e) { setMsg('Erro: ' + e.message) }
    setSalvando(false)
  }

  async function alterarSenha() {
    if (!novaSenha || novaSenha.length < 6) {
      setMsg('A nova senha deve ter pelo menos 6 caracteres.'); return
    }
    setSalvando(true); setMsg('')
    try {
      const { error } = await supabase.auth.updateUser({ password: novaSenha })
      if (error) throw error
      setMsg('Senha alterada com sucesso!')
      setSenhaAtual(''); setNovaSenha('')
      setTimeout(() => { setMsg(''); setModalSenha(false) }, 1500)
    } catch (e) { setMsg('Erro: ' + e.message) }
    setSalvando(false)
  }

  return (
    <div className={styles.layout}>
      <TrocarSenhaObrigatoria />

      {/* Topbar mobile (só aparece no celular) */}
      <div className={styles.topbarMobile}>
        <button className={styles.hamburguer} onClick={() => setNavMobile(true)} aria-label="Abrir menu">☰</button>
        <img src="/SOMA_PRIME__1_.png" alt="Soma Prime" className={styles.logoMobile} />
        <div className={styles.topbarSpacer} />
      </div>

      {/* Backdrop para fechar o menu no mobile */}
      {navMobile && <div className={styles.navBackdrop} onClick={() => setNavMobile(false)} />}

      <aside className={`${styles.sidebar} ${navMobile ? styles.sidebarAberta : ''}`}>

        <div className={styles.logoWrap}>
          <img src="/SOMA_PRIME__1_.png" alt="Soma Prime" className={styles.logo} />
        </div>

        <nav className={styles.nav} onClick={() => setNavMobile(false)}>
          {NAV.map(grupo => {
            const itensVisiveis = grupo.itens.filter(item =>
              (!item.restrito  || podeVer(perfil?.perfil, 'gerirUsuarios')) &&
              (!item.permissao || podeVer(perfil?.perfil, item.permissao))
            )
            if (!itensVisiveis.length) return null
            return (
              <div key={grupo.grupo} className={styles.navGrupo}>
                <span className={styles.navGrupoLabel}>{grupo.grupo}</span>
                {itensVisiveis.map(item => (
                  <NavLink key={item.to} to={item.to}
                    end={item.to === '/talentos'}
                    className={({ isActive }) =>
                      isActive ? `${styles.navItem} ${styles.navAtivo}` : styles.navItem
                    }
                  >
                    <span className={styles.navIcon}>{item.icon}</span>
                    {item.label}
                  </NavLink>
                ))}
              </div>
            )
          })}
        </nav>

        {/* Footer com menu do usuário */}
        <div className={styles.sidebarFooter}>
          <button
            className={styles.userBtn}
            onClick={() => setMenuAberto(m => !m)}
          >
            <div className={styles.userAvatar}>
              {(perfil?.nome || '?').charAt(0).toUpperCase()}
            </div>
            <div className={styles.userTexto}>
              <span className={styles.userName}>{perfil?.nome}</span>
              <span className={styles.userPerfil}>{traduzirPerfil(perfil?.perfil)}</span>
            </div>
            <span className={styles.userChevron}>{menuAberto ? '▲' : '▼'}</span>
          </button>

          {menuAberto && (
            <div className={styles.userMenu}>
              <button className={styles.userMenuItem} onClick={() => { setModalPerfil(true); setMenuAberto(false); setNome(perfil?.nome || '') }}>
                ✏️ Editar nome
              </button>
              <button className={styles.userMenuItem} onClick={() => { setModalSenha(true); setMenuAberto(false) }}>
                🔑 Alterar senha
              </button>
              <div className={styles.userMenuDivisor} />
              <button className={`${styles.userMenuItem} ${styles.userMenuSair}`} onClick={handleSignOut} disabled={saindo}>
                {saindo ? '⏳ Saindo...' : '→ Sair do sistema'}
              </button>
            </div>
          )}
        </div>

      </aside>

      <main className={styles.main}>
        <div className={styles.topbarDesktop}>
        </div>
        <div className={styles.conteudo}>
          <Outlet />
        </div>
      </main>

      {/* Modal editar nome */}
      {modalPerfil && (
        <div className={styles.overlay} onClick={e => e.target === e.currentTarget && setModalPerfil(false)}>
          <div className={styles.modal}>
            <h3 className={styles.modalTitulo}>Editar nome</h3>
            <div className={styles.campo}>
              <label>Nome completo</label>
              <input value={nome} onChange={e => setNome(e.target.value)} autoFocus />
            </div>
            {msg && <p className={msg.includes('Erro') ? styles.erro : styles.sucesso}>{msg}</p>}
            <div className={styles.modalAcoes}>
              <button className={styles.btnSalvar} onClick={salvarNome} disabled={salvando}>
                {salvando ? 'Salvando...' : 'Salvar'}
              </button>
              <button className={styles.btnCancelar} onClick={() => setModalPerfil(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal alterar senha */}
      {modalSenha && (
        <div className={styles.overlay} onClick={e => e.target === e.currentTarget && setModalSenha(false)}>
          <div className={styles.modal}>
            <h3 className={styles.modalTitulo}>Alterar senha</h3>
            <div className={styles.campo}>
              <label>Nova senha (mínimo 6 caracteres)</label>
              <input type="password" value={novaSenha}
                onChange={e => setNovaSenha(e.target.value)}
                placeholder="••••••••" autoFocus />
            </div>
            {msg && <p className={msg.includes('Erro') ? styles.erro : styles.sucesso}>{msg}</p>}
            <div className={styles.modalAcoes}>
              <button className={styles.btnSalvar} onClick={alterarSenha} disabled={salvando}>
                {salvando ? 'Alterando...' : 'Alterar senha'}
              </button>
              <button className={styles.btnCancelar} onClick={() => setModalSenha(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function traduzirPerfil(p) {
  return { super_admin:'Super Admin', gestor:'Gestor', rh:'RH', colaborador:'Colaborador' }[p] || p || ''
}