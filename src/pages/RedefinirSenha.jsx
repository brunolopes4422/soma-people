import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import styles from './Login.module.css'
import x from './LoginExtra.module.css'

// Destino do link "Esqueci minha senha". O Supabase abre uma sessão de recuperação ao chegar aqui.
export default function RedefinirSenha() {
  const navigate = useNavigate()
  const [pronto, setPronto]     = useState(false)   // sessão de recuperação válida
  const [expirou, setExpirou]   = useState(false)
  const [nova, setNova]         = useState('')
  const [conf, setConf]         = useState('')
  const [erro, setErro]         = useState('')
  const [loading, setLoading]   = useState(false)
  const [feito, setFeito]       = useState(false)

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((evento, session) => {
      if (evento === 'PASSWORD_RECOVERY' || (evento === 'SIGNED_IN' && session)) setPronto(true)
    })
    supabase.auth.getSession().then(({ data: { session } }) => { if (session) setPronto(true) })
    const t = setTimeout(() => setExpirou(true), 4000)   // sem sessão em 4s: link inválido/expirado
    return () => { subscription.unsubscribe(); clearTimeout(t) }
  }, [])

  async function salvar(e) {
    e.preventDefault()
    if (nova.length < 8) return setErro('Use pelo menos 8 caracteres.')
    if (nova !== conf)   return setErro('As senhas não conferem.')
    setLoading(true); setErro('')
    const { error } = await supabase.auth.updateUser({ password: nova, data: { trocar_senha: false } })
    setLoading(false)
    if (error) return setErro(/same|different/i.test(error.message)
      ? 'A nova senha precisa ser diferente da anterior.' : 'Não foi possível salvar: ' + error.message)
    setFeito(true)
    await supabase.auth.signOut()
    setTimeout(() => navigate('/login'), 2000)
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.logoWrap}><img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} /></div>
        <div className={styles.header}>
          <h1 className={styles.titulo}>{feito ? 'Senha alterada!' : 'Criar nova senha'}</h1>
          <p className={styles.subtitulo}>{feito ? 'Redirecionando para o login...' : 'Soma People — Gestão de pessoas'}</p>
        </div>

        {!feito && !pronto && !expirou && <p className={x.ajuda}>Validando o link…</p>}
        {!feito && !pronto && expirou && (
          <>
            <p className={styles.erro}>Link inválido ou expirado. Volte ao login e peça um novo, ou solicite uma senha provisória ao administrador.</p>
            <button className={styles.btnEntrar} onClick={() => navigate('/login')}>Voltar para o login</button>
          </>
        )}
        {!feito && pronto && (
          <form onSubmit={salvar} className={styles.form}>
            <div className={styles.campo}>
              <label className={styles.label}>Nova senha (mínimo 8 caracteres)</label>
              <input className={styles.input} type="password" value={nova} onChange={e => setNova(e.target.value)}
                autoFocus autoComplete="new-password" />
            </div>
            <div className={styles.campo}>
              <label className={styles.label}>Repita a nova senha</label>
              <input className={styles.input} type="password" value={conf} onChange={e => setConf(e.target.value)}
                autoComplete="new-password" />
            </div>
            {erro && <p className={styles.erro}>{erro}</p>}
            <button className={styles.btnEntrar} type="submit" disabled={loading}>
              {loading ? 'Salvando...' : 'Salvar nova senha'}
            </button>
          </form>
        )}
        <p className={styles.rodape}>Soma Contabilidade © {new Date().getFullYear()}</p>
      </div>
    </div>
  )
}