// Indicador mensal: 0,4×Entrega + 0,3×Qualidade + 0,3×Postura (nota 0–10)
import { useMemo, useState } from 'react'
import { calcIndicador, exigeEvidencia, faixaDe, FAIXAS, fx, mesISO, mesTxt, salvarIndicador } from '../../../lib/liderancaService'
import { FaixaChip } from '../LideresUI'
import styles from '../Lideres.module.css'

const COR = { fraco: 'var(--red)', medio: 'var(--amber)', otimo: 'var(--green)', sem_nota: 'var(--text-3)' }

function mesesOpcoes(existentes) {
  const base = new Date(), out = []
  for (let i = 0; i < 12; i++) { const d = new Date(base.getFullYear(), base.getMonth() - i, 1); out.push(mesISO(d)) }
  existentes.forEach(m => { if (!out.includes(m)) out.push(m) })
  return out.sort().reverse()
}

export default function IndicadorTab({ d, id, propria, mostrar, recarregar }) {
  const porMes = useMemo(() => Object.fromEntries(d.indicadores.map(i => [String(i.mes).slice(0, 10), i])), [d.indicadores])
  const [mes, setMes] = useState(mesISO())
  const atual = porMes[mes]
  const [f, setF] = useState(() => ({ previstas: '', no_prazo: '', retrabalho: '', postura: '', evidencia: '' }))
  const [chave, setChave] = useState('')
  const [salvando, setSalvando] = useState(false)

  // ao trocar de mês, recarrega o formulário com o que já existe
  if (chave !== mes) {
    setChave(mes)
    setF(atual ? { previstas: atual.previstas, no_prazo: atual.no_prazo, retrabalho: atual.retrabalho, postura: atual.postura, evidencia: atual.evidencia || '' }
      : { previstas: '', no_prazo: '', retrabalho: '', postura: '', evidencia: '' })
  }
  const calc = calcIndicador(f)
  const faixa = faixaDe(calc?.nota ?? null)
  const set = (k) => (e) => setF(s => ({ ...s, [k]: e.target.value }))

  async function salvar(e) {
    e.preventDefault()
    if (!calc) return mostrar('Preencha previstas, no prazo, retrabalho e postura.', true)
    if (+f.no_prazo > +f.previstas) return mostrar('Entregas no prazo não pode passar das previstas.', true)
    if (exigeEvidencia(f.postura) && !f.evidencia.trim()) return mostrar('Escreva a evidência: a postura está abaixo de 5 ou acima de 9.', true)
    setSalvando(true)
    try { await salvarIndicador({ colaborador_id: id, mes, ...f }); await recarregar(); mostrar(`Indicador de ${mesTxt(mes)} salvo: ${fx(calc.nota)}.`) }
    catch (er) { mostrar(er.message, true) } finally { setSalvando(false) }
  }

  return (
    <>
      {!propria && (
        <form className={styles.painel} onSubmit={salvar}>
          <div className={styles.painelHead}>
            <h2>Fechar o mês</h2>
            <select className={styles.sel} value={mes} onChange={e => setMes(e.target.value)} aria-label="Mês">
              {mesesOpcoes(Object.keys(porMes)).map(m => <option key={m} value={m}>{mesTxt(m)}{porMes[m] ? ' · já lançado' : ''}</option>)}
            </select>
          </div>
          <div className={styles.form}>
            <label className={styles.campo}>Entregas previstas<input className={styles.inp} type="number" min="1" value={f.previstas} onChange={set('previstas')} /></label>
            <label className={styles.campo}>Entregas no prazo<input className={styles.inp} type="number" min="0" value={f.no_prazo} onChange={set('no_prazo')} /></label>
            <label className={styles.campo}>Retrabalhos no mês<input className={styles.inp} type="number" min="0" value={f.retrabalho} onChange={set('retrabalho')} /><small>cada retrabalho tira 1 ponto da qualidade</small></label>
            <label className={styles.campo}>Postura e cultura (0–10)<input className={styles.inp} type="number" min="0" max="10" step="0.5" value={f.postura} onChange={set('postura')} /><small>abaixo de 5 ou acima de 9 exige evidência</small></label>
            <label className={`${styles.campo} ${styles.formLargo}`}>Evidência da postura
              <textarea className={styles.txt} value={f.evidencia} onChange={set('evidencia')} placeholder="Fato observável que sustenta a nota (data, situação, resultado)." /></label>
          </div>
          <div className={styles.painelCorpo} style={{ paddingTop: 0 }}>
            <div className={styles.simula}>
              <div className={styles.sim}><b>{calc ? fx(calc.entrega) : '—'}</b><span>Entrega · 40%</span></div>
              <div className={styles.sim}><b>{calc ? fx(calc.qualidade) : '—'}</b><span>Qualidade · 30%</span></div>
              <div className={styles.sim}><b>{calc ? fx(calc.postura) : '—'}</b><span>Postura · 30%</span></div>
              <div className={styles.sim}><b style={{ color: COR[faixa] }}>{calc ? fx(calc.nota) : '—'}</b><span>Indicador · {FAIXAS[faixa].label}</span></div>
            </div>
          </div>
          <div className={styles.acoes}>
            <button className={`${styles.btn} ${styles.btnPrim}`} disabled={salvando}>{atual ? 'Atualizar mês' : 'Salvar mês'}</button>
            {atual && <span className={styles.hint}>Alterar um mês já lançado fica registrado na auditoria.</span>}
          </div>
        </form>
      )}

      <div className={styles.painel}>
        <div className={styles.painelHead}><h2>Histórico</h2></div>
        <div className={styles.painelCorpo}>
          {d.indicadores.length === 0 ? <div className={styles.vazio}>Nenhum mês fechado ainda.</div> : d.indicadores.map(i => (
            <div className={styles.hist} key={i.id}>
              <span>{mesTxt(i.mes)}</span>
              <span className={styles.barra}><span style={{ width: `${Math.min(100, i.nota * 10)}%`, background: COR[faixaDe(i.nota)] }} /></span>
              <FaixaChip nota={i.nota} />
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
