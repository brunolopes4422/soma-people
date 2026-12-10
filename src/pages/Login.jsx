import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import styles from './Login.module.css'
import x from './LoginExtra.module.css'

export default function Login() {
  const { signIn } = useAuth()
  const navigate   = useNavigate()
  const [modo, setModo]         = useState('entrar')      // 'entrar' | 'recuperar'
  const [email, setEmail]       = useState('')
  const [senha, setSenha]       = useState('')
  const [erro, setErro]         = useState('')
  const [info, setInfo]         = useState('')
  const [loading, setLoading]   = useState(false)

  async function handleLogin(e) {
    e.preventDefault()
    setErro(''); setLoading(true)
    try {
      await signIn(email.trim(), senha)
      navigate('/')
    } catch (err) {
      setErro(err.semAcesso ? 'Este usuário não tem acesso ao Soma People.' : 'Email ou senha incorretos.')
    }
    setLoading(false)
  }

  async function handleRecuperar(e) {
    e.preventDefault()
    setErro(''); setInfo(''); setLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    })
    setLoading(false)
    if (error) {
      // limite de envios do Supabase ou e-mail não configurado: não revela se o e-mail existe
      setErro('Não foi possível enviar agora. Peça ao administrador uma nova senha provisória.')
      return
    }
    // mesma resposta exista ou não o e-mail (não permite descobrir quem tem conta)
    setInfo('Se este e-mail estiver cadastrado, você receberá um link para criar uma nova senha. ' +
            'Se não chegar em alguns minutos (confira o spam), peça ao administrador uma nova senha provisória.')
  }

  function trocarModo(m) { setModo(m); setErro(''); setInfo('') }

  return (
    <div className={styles.page}>
      <div className={styles.card}>

        <div className={styles.logoWrap}>
          <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
        </div>

        <div className={styles.header}>
          <h1 className={styles.titulo}>{modo === 'entrar' ? 'Acesso ao sistema' : 'Recuperar senha'}</h1>
          <p className={styles.subtitulo}>Soma People — Gestão de pessoas</p>
        </div>

        {modo === 'entrar' ? (
          <form onSubmit={handleLogin} className={styles.form}>
            <div className={styles.campo}>
              <label className={styles.label}>Email</label>
              <input className={styles.input} type="email" value={email}
                onChange={e => setEmail(e.target.value)} placeholder="seu@email.com"
                required autoFocus autoComplete="username" />
            </div>
            <div className={styles.campo}>
              <label className={styles.label}>Senha</label>
              <input className={styles.input} type="password" value={senha}
                onChange={e => setSenha(e.target.value)} placeholder="••••••••"
                required autoComplete="current-password" />
            </div>
            {erro && <p className={styles.erro}>{erro}</p>}
            <button className={styles.btnEntrar} type="submit" disabled={loading}>
              {loading ? 'Entrando...' : 'Entrar'}
            </button>
            <button type="button" className={x.linkSecundario} onClick={() => trocarModo('recuperar')}>
              Esqueci minha senha
            </button>
          </form>
        ) : (
          <form onSubmit={handleRecuperar} className={styles.form}>
            <p className={x.ajuda}>Informe o e-mail do seu acesso. Enviaremos um link para criar uma nova senha.</p>
            <div className={styles.campo}>
              <label className={styles.label}>Email</label>
              <input className={styles.input} type="email" value={email}
                onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" required autoFocus />
            </div>
            {erro && <p className={styles.erro}>{erro}</p>}
            {info && <p className={x.ok}>{info}</p>}
            <button className={styles.btnEntrar} type="submit" disabled={loading || !!info}>
              {loading ? 'Enviando...' : 'Enviar link'}
            </button>
            <button type="button" className={x.linkSecundario} onClick={() => trocarModo('entrar')}>
              Voltar para o login
            </button>
          </form>
        )}

        <p className={styles.rodape}>
          Soma Contabilidade © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  )
}