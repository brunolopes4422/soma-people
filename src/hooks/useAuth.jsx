import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

// Só esses perfis têm acesso ao Soma People.
// Outros perfis (ex: 'inventario', 'colaborador') são de outros sistemas
// que compartilham o mesmo banco, mas não devem entrar aqui.
const PERFIS_COM_ACESSO_PEOPLE = ['super_admin', 'gestor', 'rh']

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null)
  const [perfil, setPerfil]   = useState(null)
  const [loading, setLoading] = useState(true)
  const [erroAcesso, setErroAcesso] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) carregarPerfil(session.user)
      else setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) carregarPerfil(session.user)
        else { setUser(null); setPerfil(null); setLoading(false) }
      }
    )
    return () => subscription.unsubscribe()
  }, [])

  // Busca o perfil no users_soma e valida se ele pode usar o Soma People.
  // Se não puder (perfil de outro sistema, ou sem cadastro), desloga na hora.
  async function carregarPerfil(authUser) {
    const { data } = await supabase
      .from('users_soma').select('*')
      .eq('auth_id', authUser.id).single()

    if (!data || !PERFIS_COM_ACESSO_PEOPLE.includes(data.perfil)) {
      await supabase.auth.signOut()
      setUser(null)
      setPerfil(null)
      setErroAcesso('Este usuário não tem acesso ao Soma People.')
      setLoading(false)
      return
    }

    setUser(authUser)
    setPerfil(data)
    setErroAcesso('')
    setLoading(false)
  }

  async function signIn(email, senha) {
    setErroAcesso('')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) throw error

    // Valida o perfil já aqui, de forma síncrona com o login —
    // evita a pessoa "entrar" por um instante antes de ser barrada.
    const { data: perfilData } = await supabase
      .from('users_soma').select('*')
      .eq('auth_id', data.user.id).single()

    if (!perfilData || !PERFIS_COM_ACESSO_PEOPLE.includes(perfilData.perfil)) {
      await supabase.auth.signOut()
      const err = new Error('sem_acesso')
      err.semAcesso = true
      throw err
    }

    setUser(data.user)
    setPerfil(perfilData)
  }

  async function signOut() {
    await supabase.auth.signOut()
    setUser(null)
    setPerfil(null)
  }

  // Mantém login como alias para compatibilidade
  const login  = signIn
  const logout = signOut

  return (
    <AuthContext.Provider value={{ user, perfil, loading, erroAcesso, signIn, signOut, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}