import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import styles from './Login.module.css'

export default function DefinirSenha() {
  const navigate = useNavigate()
  const [senha, setSenha]         = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [loading, setLoading]     = useState(false)
  const [erro, setErro]           = useState('')
  const [pronto, setPronto]       = useState(false)
  const [sessaoOk, setSessaoOk]   = useState(false)

  useEffect(() => {
    // Verifica se veio com token válido na URL
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setSessaoOk(true)
      else {
        // Tenta pegar da hash da URL (magic link)
        const hash = window.location.hash
        if (hash.includes('access_token')) {
          setSessaoOk(true)
        } else {
          setErro('Link inválido ou expirado. Solicite um novo convite.')
        }
      }
    })
  }, [])

  async function definir() {
    if (!senha || senha.length < 6) {
      setErro('A senha deve ter pelo menos 6 caracteres.'); return
    }
    if (senha !== confirmar) {
      setErro('As senhas não coincidem.'); return
    }
    setLoading(true); setErro('')
    try {
      const { error } = await supabase.auth.updateUser({ password: senha })
      if (error) throw error

      // Atualiza auth_id na tabela users_soma
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        await supabase.from('users_soma')
          .update({ auth_id: user.id })
          .eq('email', user.email)
      }

      setPronto(true)
      setTimeout(() => navigate('/'), 2000)
    } catch (e) {
      setErro('Erro: ' + e.message)
    }
    setLoading(false)
  }

  if (pronto) return (
    <div className={styles.page}>
      <div className={styles.card}>
        <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
        <div className={styles.header}>
          <h1 className={styles.titulo}>Senha definida!</h1>
          <p className={styles.subtitulo}>Redirecionando para o sistema...</p>
        </div>
      </div>
    </div>
  )

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.logoWrap}>
          <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
        </div>
        <div className={styles.header}>
          <h1 className={styles.titulo}>Criar senha de acesso</h1>
          <p className={styles.subtitulo}>Defina sua senha para acessar o Soma People</p>
        </div>

        {erro && !sessaoOk ? (
          <p className={styles.erro}>{erro}</p>
        ) : (
          <div className={styles.form}>
            <div className={styles.campo}>
              <label className={styles.label}>Nova senha</label>
              <input className={styles.input} type="password"
                value={senha} onChange={e => setSenha(e.target.value)}
                placeholder="Mínimo 6 caracteres" autoFocus />
            </div>
            <div className={styles.campo}>
              <label className={styles.label}>Confirmar senha</label>
              <input className={styles.input} type="password"
                value={confirmar} onChange={e => setConfirmar(e.target.value)}
                placeholder="Repita a senha"
                onKeyDown={e => e.key === 'Enter' && definir()} />
            </div>
            {erro && <p className={styles.erro}>{erro}</p>}
            <button className={styles.btnEntrar} onClick={definir} disabled={loading}>
              {loading ? 'Salvando...' : 'Definir senha e entrar'}
            </button>
          </div>
        )}

        <p className={styles.rodape}>Soma Contabilidade © {new Date().getFullYear()}</p>
      </div>
    </div>
  )
}