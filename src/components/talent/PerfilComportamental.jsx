import { DISC_INFO, ARQUETIPOS } from '../../lib/discService'
import MiniDisc from './MiniDisc'
import styles from './PerfilComportamental.module.css'

/**
 * Perfil comportamental completo (reutilizável):
 * - DISC: gráfico + descrição derivada do cálculo real (disc_pct + arquétipos)
 * - Eneagrama: texto gerado (se houver)
 * - Análise integrada: resumo (se houver)
 *
 * Props: analiseJson = objeto analise_json do candidato/colaborador
 */
export default function PerfilComportamental({ analiseJson }) {
  const analise  = analiseJson || {}
  const discPct  = analise.disc_pct && analise.disc_pct.total > 0 ? analise.disc_pct : null
  const eneagrama = analise.eneagrama
  const integrada = analise.analise_integrada

  const disc = discPct ? discDerivado(discPct) : analise.disc

  if (!discPct && !disc && !eneagrama && !integrada) {
    return <p className={styles.vazio}>Perfil comportamental ainda não realizado.</p>
  }

  return (
    <div className={styles.wrap}>

      {/* DISC — gráfico + descrição */}
      {discPct && <MiniDisc discPct={discPct} />}

      {disc && (
        <div className={styles.bloco}>
          <div className={styles.blocoHeader}>
            <span className={styles.blocoIcone}>📊</span>
            <span className={styles.blocoTitulo}>DISC</span>
            {disc.perfil_predominante && <span className={styles.tagDisc}>{disc.perfil_predominante}</span>}
          </div>
          {disc.perfil_secundario && <p className={styles.secundario}>Secundário: {disc.perfil_secundario}</p>}
          {disc.descricao && <p className={styles.descricao}>{disc.descricao}</p>}
          <div className={styles.colunas}>
            {disc.pontos_fortes?.length > 0 && (
              <div>
                <p className={styles.subtitulo}>Pontos fortes</p>
                <div className={styles.chipRow}>{disc.pontos_fortes.map((p,i) => <span key={i} className={styles.chipVerde}>{p}</span>)}</div>
              </div>
            )}
            {disc.pontos_atencao?.length > 0 && (
              <div>
                <p className={styles.subtitulo}>Pontos de atenção</p>
                <div className={styles.chipRow}>{disc.pontos_atencao.map((p,i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}</div>
              </div>
            )}
          </div>
          {disc.recomendacao_gestao && (
            <div className={styles.recBox}>
              <p className={styles.recLabel}>Recomendação para gestão</p>
              <p className={styles.recTexto}>{disc.recomendacao_gestao}</p>
            </div>
          )}
        </div>
      )}

      {/* Eneagrama */}
      {eneagrama && (
        <div className={styles.bloco}>
          <div className={styles.blocoHeader}>
            <span className={styles.blocoIcone}>🔮</span>
            <span className={styles.blocoTitulo}>Eneagrama</span>
            {eneagrama.perfil_predominante && <span className={styles.tagEnea}>{eneagrama.perfil_predominante}</span>}
          </div>
          {eneagrama.asa && <p className={styles.secundario}>Asa: {eneagrama.asa}</p>}
          {eneagrama.descricao && <p className={styles.descricao}>{eneagrama.descricao}</p>}
          <div className={styles.colunas}>
            {eneagrama.pontos_fortes?.length > 0 && (
              <div>
                <p className={styles.subtitulo}>Pontos fortes</p>
                <div className={styles.chipRow}>{eneagrama.pontos_fortes.map((p,i) => <span key={i} className={styles.chipVerde}>{p}</span>)}</div>
              </div>
            )}
            {eneagrama.pontos_atencao?.length > 0 && (
              <div>
                <p className={styles.subtitulo}>Pontos de atenção</p>
                <div className={styles.chipRow}>{eneagrama.pontos_atencao.map((p,i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}</div>
              </div>
            )}
          </div>
          {eneagrama.recomendacao_gestao && (
            <div className={styles.recBox}>
              <p className={styles.recLabel}>Recomendação para gestão</p>
              <p className={styles.recTexto}>{eneagrama.recomendacao_gestao}</p>
            </div>
          )}
        </div>
      )}

      {/* Análise integrada */}
      {integrada?.resumo_executivo && (
        <div className={styles.integradaBox}>
          <div className={styles.blocoHeader}>
            <span className={styles.blocoIcone}>🧭</span>
            <span className={styles.blocoTitulo}>Análise integrada</span>
          </div>
          <p className={styles.descricao}>{integrada.resumo_executivo}</p>
          <div className={styles.colunas}>
            {integrada.pontos_fortes?.length > 0 && (
              <div>
                <p className={styles.subtitulo}>Pontos fortes</p>
                <div className={styles.chipRow}>{integrada.pontos_fortes.map((p,i) => <span key={i} className={styles.chipVerde}>{p}</span>)}</div>
              </div>
            )}
            {integrada.pontos_atencao?.length > 0 && (
              <div>
                <p className={styles.subtitulo}>Pontos de atenção</p>
                <div className={styles.chipRow}>{integrada.pontos_atencao.map((p,i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// Deriva o texto do DISC do cálculo real (mesma lógica da ficha)
function discDerivado(discPct) {
  const pred = discPct.predominante
  const sec  = discPct.secundario
  const arqP = ARQUETIPOS[pred]
  if (!arqP) return null
  const infoP = DISC_INFO[pred]
  const infoS = sec ? DISC_INFO[sec] : null
  return {
    perfil_predominante: `${pred} — ${infoP.nome}`,
    perfil_secundario: infoS ? `${sec} — ${infoS.nome}` : null,
    descricao: arqP.descricao,
    pontos_fortes: infoP.tags || [],
    pontos_atencao: (arqP.desenvolver || []).map(d => d.replace(/;$/, '')),
    recomendacao_gestao: arqP.valor_org,
  }
}