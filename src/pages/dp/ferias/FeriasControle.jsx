// src/pages/dp/ferias/FeriasControle.jsx — visão por colaborador: situação, saldo, links
import { useMemo, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { SITUACAO, fmt, ordenarPorUrgencia, gerarLinks, urlLink, baixarCSV, linkWhatsApp } from '../../../lib/feriasService'
import styles from './Ferias.module.css'

const FILTROS = [['todos', 'Todos'], ['vencida', 'Vencidas'], ['vencendo', 'Vencendo'], ['disponivel', 'Disponíveis'], ['em_ferias', 'De férias agora'], ['sem_admissao', 'Sem admissão'], ['sem_link', 'Sem link']]

export default function FeriasControle() {
  const { resumo, dados, recarregar } = useOutletContext()
  const [sp, setSp] = useSearchParams()
  const filtro = sp.get('f') || 'todos'
  const [busca, setBusca] = useState('')
  const [depto, setDepto] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const deptos = useMemo(() => [...new Set(dados.colaboradores.map(c => c.departamento).filter(Boolean))].sort(), [dados])

  const linhas = useMemo(() => ordenarPorUrgencia(resumo).filter(r => {
    if (depto && r.colaborador.departamento !== depto) return false
    if (busca && !r.colaborador.nome.toLowerCase().includes(busca.toLowerCase())) return false
    if (filtro === 'todos') return true
    if (filtro === 'em_ferias') return !!r.deFeriasAgora
    if (filtro === 'sem_link') return !r.link
    return r.situacao === filtro
  }), [resumo, filtro, busca, depto])

  const gerar = async () => {
    setBusy(true); setMsg('')
    try { const n = await gerarLinks(); setMsg(`${n} link(s) novo(s) gerado(s).`); await recarregar() } catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }
  const copiar = async r => { await navigator.clipboard.writeText(urlLink(r.link.token)); setMsg(`Link de ${r.colaborador.nome} copiado.`) }
  const csv = () => baixarCSV(`controle-ferias-${new Date().toISOString().slice(0, 10)}.csv`,
    ['Colaborador', 'Departamento', 'Admissão', 'Situação', 'Saldo total (dias)', 'Limite p/ gozo', 'De férias agora', 'Próxima saída', 'Link'],
    linhas.map(r => [r.colaborador.nome, r.colaborador.departamento, fmt(r.colaborador.data_admissao), SITUACAO[r.situacao]?.label || 'Sem admissão', r.saldoTotal, fmt(r.focal?.limite_concessivo), r.deFeriasAgora ? 'Sim' : '', r.proxima ? fmt(r.proxima.data_inicio) : '', r.link ? urlLink(r.link.token) : '']))

  return (
    <>
      <div className={styles.barra}>
        <div className={styles.filtros}>
          <input placeholder="Buscar colaborador…" value={busca} onChange={e => setBusca(e.target.value)} />
          <select value={depto} onChange={e => setDepto(e.target.value)}><option value="">Todos os departamentos</option>{deptos.map(d => <option key={d}>{d}</option>)}</select>
        </div>
        <div className={styles.acoes}>
          <button className={styles.btn} onClick={csv}>⬇ CSV (com links)</button>
          <button className={styles.btnPrim} disabled={busy} onClick={gerar}>{busy ? 'Gerando…' : 'Gerar links faltantes'}</button>
        </div>
      </div>
      <div className={styles.chips}>
        {FILTROS.map(([k, l]) => <button key={k} className={`${styles.chip} ${filtro === k ? styles.chipOn : ''}`} onClick={() => setSp(k === 'todos' ? {} : { f: k })}>{l}</button>)}
      </div>
      {msg && <div className={styles.msgOk} style={{ marginBottom: 10 }}>{msg}</div>}
      <div className={styles.tabelaWrap}>
        <table className={styles.tabela}>
          <thead><tr><th>Colaborador</th><th>Situação</th><th className={styles.num}>Saldo</th><th>Limite p/ gozo</th><th>Agora / próxima</th><th>Pend.</th><th>Link</th></tr></thead>
          <tbody>
            {linhas.map(r => (
              <tr key={r.colaborador.id}>
                <td><Link className={styles.nomeLink} to={`/dp/ferias/colaborador/${r.colaborador.id}`}>{r.colaborador.nome}</Link><small>{r.colaborador.departamento || '—'} · adm. {fmt(r.colaborador.data_admissao) || '—'}</small></td>
                <td>{SITUACAO[r.situacao]
                  ? <span className={`${styles.badge} ${styles['b_' + SITUACAO[r.situacao].cor]}`} title={SITUACAO[r.situacao].ajuda}>{SITUACAO[r.situacao].label}{r.vencidas > 1 ? ` (${r.vencidas})` : ''}</span>
                  : <span className={`${styles.badge} ${styles.b_amber}`}>Sem admissão</span>}</td>
                <td className={styles.num}>{r.saldoTotal}d</td>
                <td>{r.focal && ['vencida', 'vencendo', 'disponivel'].includes(r.focal.situacao) ? <>{fmt(r.focal.limite_concessivo)}<small>{r.focal.dias_para_limite < 0 ? `venceu há ${-r.focal.dias_para_limite}d` : `em ${r.focal.dias_para_limite}d`}</small></> : '—'}</td>
                <td>{r.deFeriasAgora ? <>🏖️ até {fmt(r.deFeriasAgora.data_fim)}</> : r.deFolgaAgora ? <>Folga até {fmt(r.deFolgaAgora.data_fim)}</> : r.proxima ? <>{fmt(r.proxima.data_inicio)}<small>{r.proxima.dias}d</small></> : '—'}</td>
                <td>{r.pendentes > 0 ? <span className={`${styles.badge} ${styles.b_amber}`}>{r.pendentes}</span> : ''}</td>
                <td><div className={styles.acoes}>
                  {r.link ? <>
                    <button className={styles.btnSm} onClick={() => copiar(r)}>Copiar</button>
                    {r.colaborador.whatsapp && <a className={styles.btnSm} href={linkWhatsApp(r.colaborador, r.link.token)} target="_blank" rel="noreferrer">WhatsApp</a>}
                  </> : <small>—</small>}
                </div></td>
              </tr>
            ))}
            {linhas.length === 0 && <tr><td colSpan={7} className={styles.vazio}>Nenhum colaborador neste filtro.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className={styles.rodape}>{linhas.length} de {resumo.length} colaboradores · “Saldo” soma os períodos com direito já adquirido.</div>
    </>
  )
}
