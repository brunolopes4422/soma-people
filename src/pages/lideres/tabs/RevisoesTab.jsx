// Revisão trimestral: fotografia fechada NO SERVIDOR (lid_fechar_revisao); trimestre encerrado é imutável
import { useState } from 'react'
import { fecharRevisao, triAtual, triTxt, fx, dataHoraBR, NIVEIS } from '../../../lib/liderancaService'
import { Chip, FaixaChip } from '../LideresUI'
import styles from '../Lideres.module.css'

const nv = (v) => (v == null ? 0 : Number(v))

/** Quantas competências subiram/desceram em relação à revisão anterior. */
function evolucao(rev, anterior) {
  if (!anterior) return null
  const prev = new Map((anterior.snapshot?.competencias || []).map(c => [c.competencia_id, nv(c.atual)]))
  let sobe = 0, desce = 0
  for (const c of rev.snapshot?.competencias || []) {
    if (!prev.has(c.competencia_id)) continue
    const a = nv(c.atual), b = prev.get(c.competencia_id)
    if (a > b) sobe++; else if (a < b) desce++
  }
  return { sobe, desce }
}

export default function RevisoesTab({ d, id, propria, mostrar, recarregar }) {
  const [aberta, setAberta] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const tri = triAtual()
  const tem = d.revisoes.some(r => r.tri === tri)

  async function fechar() {
    setSalvando(true)
    try { await fecharRevisao(id); await recarregar(); mostrar(tem ? `Revisão do ${triTxt(tri)} atualizada.` : `Revisão do ${triTxt(tri)} fechada.`) }
    catch (e) { mostrar(e.message, true) } finally { setSalvando(false) }
  }

  return (
    <>
      {!propria && (
        <div className={styles.painel}>
          <div className={styles.painelHead}><h2>Revisão do {triTxt(tri)}</h2></div>
          <div className={styles.painelCorpo}>
            <p className={styles.hint} style={{ marginBottom: 12 }}>
              Guarda uma cópia da ficha de agora (níveis, lacunas, indicadores do trimestre e PDI aberto). Você pode atualizar enquanto o trimestre
              não termina; depois disso a revisão fica travada e serve de base para encaminhamentos.
            </p>
            <button className={`${styles.btn} ${styles.btnPrim}`} onClick={fechar} disabled={salvando}>
              {salvando ? 'Salvando…' : tem ? `Atualizar revisão do ${triTxt(tri)}` : `Fechar revisão do ${triTxt(tri)}`}
            </button>
          </div>
        </div>
      )}

      <div className={styles.painel}>
        <div className={styles.painelHead}><h2>Histórico de revisões</h2></div>
        {d.revisoes.length === 0 ? <div className={styles.vazio}>Nenhuma revisão fechada ainda.</div> : (
          <div className={styles.scroll}>
            <table className={styles.tab}>
              <thead><tr><th>Trimestre</th><th className={styles.num}>Lacunas</th><th>Média do indicador</th><th className={styles.num}>PDI aberto</th>
                <th className={styles.num}>Evoluíram</th><th className={styles.num}>Regrediram</th><th>Fechada por</th><th /></tr></thead>
              <tbody>
                {d.revisoes.map((r, i) => {
                  const ev = evolucao(r, d.revisoes[i + 1])
                  return (
                    <FragRev key={r.id} r={r} ev={ev} nomes={d.nomes} aberta={aberta === r.id} alternar={() => setAberta(aberta === r.id ? null : r.id)} />
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

function FragRev({ r, ev, nomes, aberta, alternar }) {
  const comps = r.snapshot?.competencias || []
  return (
    <>
      <tr>
        <td className={styles.nome}>{triTxt(r.tri)}<small>degrau {r.degrau} · {r.setor_nome}</small></td>
        <td className={styles.num}>{r.lacunas}</td>
        <td>{r.meses_com_nota ? <FaixaChip nota={r.nota_media} /> : <span className={styles.mudo}>sem nota</span>}</td>
        <td className={styles.num}>{r.pdi_abertos}</td>
        <td className={styles.num}>{ev ? ev.sobe : '—'}</td>
        <td className={styles.num}>{ev ? (ev.desce ? <span className={styles.atrasado}>{ev.desce}</span> : 0) : '—'}</td>
        <td>{nomes[r.criado_por] || nomes[r.avaliador_id] || '—'}<div className={styles.mudo}>{dataHoraBR(r.atualizado_em)}</div></td>
        <td><button className={styles.linkBtn} onClick={alternar}>{aberta ? 'ocultar' : 'ver ficha'}</button></td>
      </tr>
      {aberta && (
        <tr><td colSpan={8} style={{ background: 'var(--bg)' }}>
          <table className={styles.tab}>
            <thead><tr><th>Atividade</th><th>Exigido</th><th>Atual</th><th /></tr></thead>
            <tbody>{comps.map(c => (
              <tr key={c.competencia_id}>
                <td>{c.atividade}</td><td>{c.exigido ?? '—'}</td>
                <td title={NIVEIS[c.atual] || ''}>{c.atual ?? '—'}</td>
                <td>{c.exigido != null && c.atual != null && c.atual < c.exigido && <Chip cor="red">Lacuna</Chip>}</td>
              </tr>))}</tbody>
          </table>
          {(r.snapshot?.indicadores || []).length > 0 && (
            <p className={styles.hint} style={{ marginTop: 8 }}>
              Indicadores do trimestre: {(r.snapshot.indicadores).map(i => `${String(i.mes).slice(0, 7)} → ${fx(i.nota)}`).join(' · ')}
            </p>
          )}
        </td></tr>
      )}
    </>
  )
}
