// PDI: no máximo 3 ações abertas por pessoa (regra também garantida no banco)
import { useState } from 'react'
import {
  PDI_DIAG, PDI_ORIGEM, PDI_STATUS, salvarPdi, excluirPdi, sugestaoPdi, hojeISO, dataBR, somarDias,
} from '../../../lib/liderancaService'
import { Chip } from '../LideresUI'
import styles from '../Lideres.module.css'

const VAZIO = () => ({ id: null, competencia_id: null, origem: 'lacuna', diagnostico: 'nao_pode', acao: '', como_medir: '', responsavel: '', prazo: somarDias(hojeISO(), 60), status: 'nao_iniciado' })

export default function PdiTab({ d, id, propria, mostrar, recarregar }) {
  const [form, setForm] = useState(null)
  const hoje = hojeISO()
  const abertas = d.pdi.filter(p => p.status !== 'concluido')
  const lacunas = d.itens.filter(h => h.exigido != null && h.atual != null && h.atual < h.exigido)
  const semAcao = lacunas.filter(h => !abertas.some(p => p.competencia_id === h.competencia_id))
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))

  async function salvar(e) {
    e.preventDefault()
    if (!form.acao.trim() || !form.prazo) return mostrar('Preencha a ação e o prazo.', true)
    try { await salvarPdi({ ...form, colaborador_id: id }); setForm(null); await recarregar(); mostrar('Ação salva.') }
    catch (er) { mostrar(er.message, true) }
  }
  async function excluir(p) {
    if (!window.confirm(`Excluir a ação “${p.acao.slice(0, 60)}”? A exclusão fica na auditoria.`)) return
    try { await excluirPdi(p.id); await recarregar(); mostrar('Ação excluída.') } catch (er) { mostrar(er.message, true) }
  }
  async function concluir(p) {
    try { await salvarPdi({ ...p, status: 'concluido' }); await recarregar() } catch (er) { mostrar(er.message, true) }
  }

  return (
    <>
      {!propria && semAcao.length > 0 && !form && (
        <div className={styles.painel}>
          <div className={styles.painelHead}><h2>Lacunas sem ação no PDI ({semAcao.length})</h2>
            <span className={styles.hint}>{abertas.length >= 3 ? 'Limite de 3 ações abertas atingido.' : `Cabem mais ${3 - abertas.length} ação(ões) aberta(s).`}</span></div>
          {semAcao.map(h => (
            <div className={styles.item} key={h.competencia_id}>
              <div className={styles.itemTopo}>
                <span className={styles.itemTitulo}>{h.atividade}</span>
                <span><Chip cor="red">atual {h.atual} · exigido {h.exigido}</Chip>{' '}
                  <button className={styles.btn} disabled={abertas.length >= 3} onClick={() => setForm({ ...VAZIO(), ...sugestaoPdi(h) })}>Sugerir ação</button></span>
              </div>
            </div>
          ))}
        </div>
      )}

      {form && !propria && (
        <form className={styles.painel} onSubmit={salvar}>
          <div className={styles.painelHead}><h2>{form.id ? 'Editar ação' : 'Nova ação'}</h2></div>
          <div className={styles.form}>
            <label className={`${styles.campo} ${styles.formLargo}`}>Ação<textarea className={styles.txt} value={form.acao} onChange={set('acao')} /></label>
            <label className={`${styles.campo} ${styles.formLargo}`}>Como medir<textarea className={styles.txt} value={form.como_medir || ''} onChange={set('como_medir')} placeholder="Evidência observável de que a lacuna fechou." /></label>
            <label className={styles.campo}>Origem<select className={styles.sel} value={form.origem} onChange={set('origem')}>{Object.entries(PDI_ORIGEM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className={styles.campo}>Diagnóstico<select className={styles.sel} value={form.diagnostico || ''} onChange={set('diagnostico')}><option value="">—</option>{Object.entries(PDI_DIAG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className={styles.campo}>Responsável<input className={styles.inp} value={form.responsavel || ''} onChange={set('responsavel')} /></label>
            <label className={styles.campo}>Prazo<input className={styles.inp} type="date" value={form.prazo} onChange={set('prazo')} /></label>
            <label className={styles.campo}>Status<select className={styles.sel} value={form.status} onChange={set('status')}>{Object.entries(PDI_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          <div className={styles.acoes}>
            <button className={`${styles.btn} ${styles.btnPrim}`}>Salvar ação</button>
            <button type="button" className={styles.btn} onClick={() => setForm(null)}>Cancelar</button>
          </div>
        </form>
      )}

      <div className={styles.painel}>
        <div className={styles.painelHead}>
          <h2>Plano de desenvolvimento ({abertas.length}/3 abertas)</h2>
          {!propria && !form && <button className={styles.btn} disabled={abertas.length >= 3} onClick={() => setForm(VAZIO())}>Nova ação</button>}
        </div>
        {d.pdi.length === 0 ? <div className={styles.vazio}>Nenhuma ação no PDI.</div> : d.pdi.map(p => {
          const atras = p.status !== 'concluido' && p.prazo < hoje
          const comp = d.itens.find(h => h.competencia_id === p.competencia_id)
          return (
            <div className={styles.item} key={p.id}>
              <div className={styles.itemTopo}>
                <span className={styles.itemTitulo}>{p.acao}</span>
                <Chip cor={p.status === 'concluido' ? 'green' : p.status === 'em_andamento' ? 'amber' : 'gray'}>{PDI_STATUS[p.status]}</Chip>
              </div>
              <div className={styles.itemMeta}>
                {comp && <>Competência: {comp.atividade} · </>}Origem: {PDI_ORIGEM[p.origem]} · {p.diagnostico && <>{PDI_DIAG[p.diagnostico]} · </>}
                Prazo <span className={atras ? styles.atrasado : ''}>{dataBR(p.prazo)}{atras ? ' · atrasada' : ''}</span>
                {p.responsavel && <> · Responsável: {p.responsavel}</>}
                {p.como_medir && <><br />Medir: {p.como_medir}</>}
              </div>
              {!propria && (
                <div>
                  <button className={styles.linkBtn} onClick={() => setForm({ ...p })}>Editar</button>{' · '}
                  {p.status !== 'concluido' && <><button className={styles.linkBtn} onClick={() => concluir(p)}>Concluir</button>{' · '}</>}
                  <button className={styles.linkBtn} onClick={() => excluir(p)}>Excluir</button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
