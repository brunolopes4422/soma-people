import { DISC_INFO, ARQUETIPOS } from '../../lib/discService'
import styles from './MiniDisc.module.css'

/**
 * Mini visualização de DISC para cards (candidato e colaborador).
 * Mostra: barras D/I/S/C + perfil predominante.
 *
 * Props:
 *  - discPct: objeto { D, I, S, C, total, predominante, secundario, tipo }
 */
export default function MiniDisc({ discPct }) {
  if (!discPct || discPct.total === 0 || !discPct.predominante) {
    return <div className={styles.semDisc}>Sem teste DISC</div>
  }

  const letras = ['D', 'I', 'S', 'C']
  const maxVal = Math.max(...letras.map(l => discPct[l] || 0)) || 100

  // perfil: arquétipo do predominante (ou combinado)
  const pred = discPct.predominante
  const arquetipo = ARQUETIPOS[pred]?.titulo || DISC_INFO[pred]?.nome || ''
  const perfilTexto = discPct.tipo === 'combinado' && discPct.secundario
    ? `${arquetipo} · ${pred}${discPct.secundario}`
    : arquetipo

  return (
    <div className={styles.miniDisc}>
      <div className={styles.barras}>
        {letras.map(l => {
          const val = discPct[l] || 0
          return (
            <div key={l} className={styles.barraCol} title={`${DISC_INFO[l].nome}: ${val}%`}>
              <div className={styles.barraTrilho}>
                <div className={styles.barraFill}
                  style={{ height: `${(val / maxVal) * 100}%`, background: DISC_INFO[l].cor }} />
              </div>
              <span className={styles.barraLetra} style={{ color: DISC_INFO[l].cor }}>{l}</span>
            </div>
          )
        })}
      </div>
      <div className={styles.info}>
        <span className={styles.perfil}>{perfilTexto}</span>
      </div>
    </div>
  )
}