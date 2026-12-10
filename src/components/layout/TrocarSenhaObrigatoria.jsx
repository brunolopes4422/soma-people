import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import styles from './TrocarSenhaObrigatoria.module.css'

// Senha provisória (criada em Usuários) → bloqueia o sistema até a pessoa definir a própria senha.
// Usa o mesmo marcador `trocar_senha` do portal da Central, então a troca vale para os dois.
export default function TrocarSenhaObrigatoria() {
  const { user, signOut } = useAuth()
  const [feito, setFeito]   = useState(false)
  const [nova, setNova]     = useState('')
  const [conf, setConf]     = useState('')
  const [erro, setErro]     = useState('')
  const [salvando, setSalvando] = useState(false)

  if (feito || user?.user_metadata?.trocar_senha !== true) return null

  async function salvar(e) {
    e.preventDefault()
    if (nova.length < 8) return setErro('Use pelo menos 8 caracteres.')
    if (nova !== conf)   return setErro('As senhas não conferem.')
    if (/^(12345678|senha123|soma1234)/i.test(nova)) return setErro('Escolha uma senha menos óbvia.')
    setSalvando(true); setErro('')
    const { error } = await supabase.auth.updateUser({ password: nova, data: { trocar_senha: false } })
    setSalvando(false)
    if (error) return setErro(/same|different/i.test(error.message)
      ? 'A nova senha precisa ser diferente da provisória.' : 'Não foi possível salvar: ' + error.message)
    setFeito(true)
  }

  return (
    <div className={styles.overlay}>
      <form className={styles.modal} onSubmit={salvar}>
        <h3 className={styles.titulo}>Crie a sua senha</h3>
        <p className={styles.desc}>
          Você entrou com uma senha provisória. Defina uma senha só sua para continuar.
        </p>
        <div className={styles.campo}>
          <label>Nova senha (mínimo 8 caracteres)</label>
          <input type="password" value={nova} onChange={e => setNova(e.target.value)} autoFocus autoComplete="new-password" />
        </div>
        <div className={styles.campo}>
          <label>Repita a nova senha</label>
          <input type="password" value={conf} onChange={e => setConf(e.target.value)} autoComplete="new-password" />
        </div>
        {erro && <p className={styles.erro}>{erro}</p>}
        <div className={styles.acoes}>
          <button type="submit" className={styles.btnSalvar} disabled={salvando}>
            {salvando ? 'Salvando...' : 'Salvar e continuar'}
          </button>
          <button type="button" className={styles.btnSair} onClick={signOut}>Sair</button>
        </div>
      </form>
    </div>
  )
}