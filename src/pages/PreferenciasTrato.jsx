import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import styles from './PreferenciasTrato.module.css'

export default function PreferenciasTrato() {
  const { token } = useParams()
  const [estado, setEstado] = useState('carregando') // carregando | valido | invalido | usado | enviado
  const [nome, setNome]     = useState('')
  const [gosta, setGosta]       = useState(['', '', ''])
  const [naoGosta, setNaoGosta] = useState(['', '', ''])
  const [obs, setObs]           = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => { validar() }, [token])

  async function validar() {
    const { data, error } = await supabase.rpc('obter_convite_preferencias', { p_token: token })
    const reg = Array.isArray(data) ? data[0] : data
    if (!error && reg?.nome) {
      setNome(reg.nome)
      setEstado(reg.ja_usado ? 'usado' : 'valido')
    } else {
      setEstado('invalido')
    }
  }

  function setItem(lista, setLista, i, valor) {
    const novo = [...lista]; novo[i] = valor; setLista(novo)
  }

  async function enviar() {
    const gFiltrado = gosta.map(g => g.trim()).filter(Boolean)
    const nFiltrado = naoGosta.map(n => n.trim()).filter(Boolean)
    if (gFiltrado.length === 0 && nFiltrado.length === 0 && !obs.trim()) {
      alert('Preencha ao menos uma preferência.')
      return
    }
    setSalvando(true)
    try {
      const { data, error } = await supabase.rpc('salvar_preferencias_trato', {
        p_token: token,
        p_gosta: gFiltrado,
        p_nao_gosta: nFiltrado,
        p_observacao: obs.trim() || null,
      })
      if (error || data === false) throw new Error('Não foi possível salvar')
      setEstado('enviado')
    } catch (e) {
      alert('Erro ao enviar: ' + e.message)
    }
    setSalvando(false)
  }

  if (estado === 'carregando') return <Tela><p className={styles.info}>Carregando...</p></Tela>
  if (estado === 'invalido')   return <Tela><Aviso icon="🔒" titulo="Link inválido" texto="Este link não é válido. Solicite um novo ao RH." /></Tela>
  if (estado === 'usado')      return <Tela><Aviso icon="✓" titulo="Já respondido" texto="Suas preferências já foram registradas. Obrigado!" /></Tela>
  if (estado === 'enviado')    return <Tela><Aviso icon="💛" titulo="Recebido, obrigado!" texto="Suas preferências foram registradas e vão ajudar o time a te tratar do seu jeito." /></Tela>

  const primeiroNome = nome.split(' ')[0]

  return (
    <Tela>
      <div className={styles.hero}>
        <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
        <h1 className={styles.titulo}>Olá, {primeiroNome}! 👋</h1>
        <p className={styles.subtitulo}>
          Queremos te tratar do jeito que você gosta. Conta pra gente algumas coisas
          que te deixam confortável — e outras que preferimos evitar.
        </p>
      </div>

      <div className={styles.card}>
        <h2 className={styles.secaoTitulo}>😊 3 coisas que eu gosto</h2>
        <p className={styles.secaoDica}>Ex: gosto que me chamem pelo nome completo, gosto de feedback direto...</p>
        {gosta.map((v, i) => (
          <input key={i} className={styles.input} value={v} maxLength={120}
            placeholder={`Coisa que gosto #${i+1}`}
            onChange={e => setItem(gosta, setGosta, i, e.target.value)} />
        ))}
      </div>

      <div className={styles.card}>
        <h2 className={styles.secaoTitulo}>🚫 3 coisas que eu não gosto</h2>
        <p className={styles.secaoDica}>Ex: não gosto de apelidos, não gosto de brincadeiras sobre X...</p>
        {naoGosta.map((v, i) => (
          <input key={i} className={styles.input} value={v} maxLength={120}
            placeholder={`Coisa que não gosto #${i+1}`}
            onChange={e => setItem(naoGosta, setNaoGosta, i, e.target.value)} />
        ))}
      </div>

      <div className={styles.card}>
        <h2 className={styles.secaoTitulo}>💬 Mais alguma coisa? (opcional)</h2>
        <textarea className={styles.textarea} rows={4} value={obs} maxLength={500}
          placeholder="Qualquer outra coisa que ajude a gente a te conhecer melhor..."
          onChange={e => setObs(e.target.value)} />
      </div>

      <button className={styles.btnEnviar} onClick={enviar} disabled={salvando}>
        {salvando ? 'Enviando...' : 'Enviar minhas preferências'}
      </button>
      <p className={styles.rodape}>Soma Prime Contabilidade</p>
    </Tela>
  )
}

function Tela({ children }) {
  return <div className={styles.page}><div className={styles.container}>{children}</div></div>
}
function Aviso({ icon, titulo, texto }) {
  return (
    <div className={styles.aviso}>
      <span className={styles.avisoIcon}>{icon}</span>
      <h2>{titulo}</h2>
      <p>{texto}</p>
    </div>
  )
}