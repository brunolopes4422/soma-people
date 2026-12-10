// Peças compartilhadas do módulo Liderança
import { useCallback, useEffect, useRef, useState } from 'react'
import { FAIXAS, fx, faixaDe } from '../../lib/liderancaService'
import styles from './Lideres.module.css'

/** Carrega dados assíncronos com estado de loading/erro e recarga manual. */
export function useAsync(fn, deps = []) {
  const [estado, setEstado] = useState({ dados: null, carregando: true, erro: null })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const rodar = useCallback(async () => {
    setEstado(s => ({ ...s, carregando: true, erro: null }))
    try {
      const dados = await fn()
      if (alive.current) setEstado({ dados, carregando: false, erro: null })
    } catch (e) {
      if (alive.current) setEstado({ dados: null, carregando: false, erro: e.message || 'Erro ao carregar' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { rodar() }, [rodar])
  return { ...estado, recarregar: rodar }
}

export const Chip = ({ cor = 'gray', children }) => <span className={`${styles.chip} ${styles['c_' + cor]}`}>{children}</span>

export function FaixaChip({ nota }) {
  const f = FAIXAS[faixaDe(nota)]
  return <Chip cor={f.cor}>{nota == null ? f.label : `${fx(nota)} · ${f.label}`}</Chip>
}

export const Erro = ({ children }) => (children ? <div className={styles.erro} role="alert">{children}</div> : null)

/** Mensagem temporária de sucesso/erro para ações. */
export function useAviso() {
  const [aviso, setAviso] = useState(null)
  const t = useRef()
  const mostrar = useCallback((texto, erro = false) => {
    setAviso({ texto, erro }); clearTimeout(t.current); t.current = setTimeout(() => setAviso(null), erro ? 8000 : 4000)
  }, [])
  useEffect(() => () => clearTimeout(t.current), [])
  const el = aviso ? <div className={aviso.erro ? styles.erro : styles.ok} role={aviso.erro ? 'alert' : 'status'}>{aviso.texto}</div> : null
  return [el, mostrar]
}

export const iniciais = (nome = '') => nome.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase()
