import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import styles from './SinoAgenda.module.css'

// Sino de notificações: mostra eventos de hoje e dos próximos dias
export default function SinoAgenda({ tema = 'escuro' }) {
  const navigate = useNavigate()
  const [aberto, setAberto] = useState(false)
  const [eventos, setEventos] = useState([])
  const ref = useRef(null)

  useEffect(() => {
    carregar()
    // recarrega a cada 5 min
    const t = setInterval(carregar, 5 * 60 * 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    function fora(e) { if (ref.current && !ref.current.contains(e.target)) setAberto(false) }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [])

  async function carregar() {
    const hoje = new Date().toISOString().slice(0, 10)
    const limite = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)
    const { data } = await supabase
      .from('eventos_agenda')
      .select('id, titulo, tipo, data_evento, hora_evento, concluido')
      .gte('data_evento', hoje).lte('data_evento', limite)
      .eq('concluido', false)
      .order('data_evento').order('hora_evento')
    setEventos(data ?? [])
  }

  const hojeStr = new Date().toISOString().slice(0, 10)
  const deHoje = eventos.filter(e => e.data_evento === hojeStr)
  const qtd = deHoje.length

  const ICONES = { entrevista: '🗣️', teste_disc: '📊', conversa: '💬', reuniao: '👥', tarefa: '✓', outro: '📌' }

  function formatarDia(dataStr) {
    if (dataStr === hojeStr) return 'Hoje'
    const amanha = new Date(Date.now() + 864e5).toISOString().slice(0, 10)
    if (dataStr === amanha) return 'Amanhã'
    const d = new Date(dataStr + 'T00:00')
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
  }

  return (
    <div className={styles.wrap} ref={ref}>
      <button className={`${styles.sino} ${tema === 'claro' ? styles.sinoClaro : ''}`} onClick={() => setAberto(a => !a)} aria-label="Notificações">
        🔔
        {qtd > 0 && <span className={styles.badge}>{qtd}</span>}
      </button>

      {aberto && (
        <div className={styles.dropdown}>
          <div className={styles.dropHeader}>
            <span>Agenda</span>
            <button className={styles.verTudo} onClick={() => { setAberto(false); navigate('/agenda') }}>Ver tudo →</button>
          </div>
          {eventos.length === 0 ? (
            <p className={styles.vazio}>Nenhum compromisso nos próximos dias.</p>
          ) : (
            <div className={styles.lista}>
              {eventos.map(e => (
                <div key={e.id} className={styles.item} onClick={() => { setAberto(false); navigate('/agenda') }}>
                  <span className={styles.itemIcone}>{ICONES[e.tipo] || '📌'}</span>
                  <div className={styles.itemInfo}>
                    <span className={styles.itemTitulo}>{e.titulo}</span>
                    <span className={styles.itemMeta}>
                      {formatarDia(e.data_evento)}{e.hora_evento ? ` · ${e.hora_evento.slice(0, 5)}` : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}