// src/pages/dp/ferias/FeriasCalendario.jsx — linha do tempo mensal de ausências (férias, folgas, atestados)
import { useEffect, useMemo, useState } from 'react'
import { useOutletContext, Link } from 'react-router-dom'
import { carregarAusencias, diasDoMes, hojeISO, fmt, toISO } from '../../../lib/feriasService'
import styles from './Ferias.module.css'

const NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const classeEv = e => e.tipo === 'ferias' ? (e.status === 'pendente' ? styles.ev_ferias_pend : styles.ev_ferias) : e.tipo === 'folga' ? styles.ev_folga : styles.ev_atestado
const rotulo = e => `${e.colaborador_nome} — ${e.tipo === 'ferias' ? (e.status === 'pendente' ? 'férias (pendente)' : 'férias') : e.tipo === 'folga' ? 'folga' : 'atestado'}: ${fmt(e.data_inicio)} a ${fmt(e.data_fim)}`

export default function FeriasCalendario() {
  const { dados } = useOutletContext()
  const hoje = new Date()
  const [ano, setAno] = useState(hoje.getFullYear())
  const [mes, setMes] = useState(hoje.getMonth())
  const [depto, setDepto] = useState('')
  const [todos, setTodos] = useState(false)
  const [eventos, setEventos] = useState([])
  const [erro, setErro] = useState('')
  const dias = useMemo(() => diasDoMes(ano, mes, dados.feriados), [ano, mes, dados.feriados])
  const deptos = useMemo(() => [...new Set(dados.colaboradores.map(c => c.departamento).filter(Boolean))].sort(), [dados])

  useEffect(() => {
    let vivo = true
    carregarAusencias(dias[0].iso, dias[dias.length - 1].iso).then(e => vivo && (setEventos(e), setErro(''))).catch(e => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [dias])

  const mover = n => { const d = new Date(ano, mes + n, 1); setAno(d.getFullYear()); setMes(d.getMonth()) }
  const hojeIso = hojeISO()
  const linhas = useMemo(() => {
    const por = new Map()
    eventos.forEach(e => { const l = por.get(e.colaborador_id) || []; l.push(e); por.set(e.colaborador_id, l) })
    return dados.colaboradores
      .filter(c => (!depto || c.departamento === depto) && (todos || por.has(c.id)))
      .map(c => ({ c, ev: por.get(c.id) || [] }))
  }, [eventos, dados.colaboradores, depto, todos])
  // Quantos ausentes por dia (para ver sobreposição)
  const contagem = useMemo(() => dias.map(d => new Set(eventos.filter(e => e.data_inicio <= d.iso && e.data_fim >= d.iso && e.tipo !== 'atestado' && (!depto || dados.colaboradores.find(c => c.id === e.colaborador_id)?.departamento === depto)).map(e => e.colaborador_id)).size), [dias, eventos, depto, dados.colaboradores])

  return (
    <>
      <div className={styles.barra}>
        <div className={styles.navMes}>
          <button className={styles.btnSm} onClick={() => mover(-1)}>←</button>
          <span style={{ minWidth: 150, textAlign: 'center' }}>{NOMES[mes]} {ano}</span>
          <button className={styles.btnSm} onClick={() => mover(1)}>→</button>
          <button className={styles.btnSm} onClick={() => { setAno(hoje.getFullYear()); setMes(hoje.getMonth()) }}>Hoje</button>
        </div>
        <div className={styles.filtros}>
          <select value={depto} onChange={e => setDepto(e.target.value)}><option value="">Todos os departamentos</option>{deptos.map(d => <option key={d}>{d}</option>)}</select>
          <label style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center', color: 'var(--text-2)' }}><input type="checkbox" checked={todos} onChange={e => setTodos(e.target.checked)} /> mostrar todos</label>
        </div>
      </div>
      {erro && <div className={styles.erro}>{erro}</div>}
      <div className={styles.calWrap}>
        <div className={styles.cal} style={{ gridTemplateColumns: `170px repeat(${dias.length}, minmax(24px, 1fr))` }}>
          <div className={styles.calHead} style={{ left: 0, zIndex: 2 }}>Colaborador</div>
          {dias.map((d, i) => <div key={d.iso} className={styles.calHead} title={d.feriado || ''} style={{ color: d.feriado ? 'var(--red, #c03030)' : undefined }}>{d.n}<br /><small>{'DSTQQSS'[d.dow]}</small></div>)}
          {linhas.map(({ c, ev }) => (
            <FragmentoLinha key={c.id} c={c} ev={ev} dias={dias} hojeIso={hojeIso} />
          ))}
          <div className={styles.calNome} style={{ fontWeight: 600 }}>Ausentes/dia</div>
          {dias.map((d, i) => <div key={'c' + d.iso} className={`${styles.calDia} ${contagem[i] >= 3 ? '' : ''}`} style={{ textAlign: 'center', fontSize: 11, paddingTop: 6, color: contagem[i] ? 'var(--text)' : 'var(--text-3)', fontWeight: contagem[i] >= 3 ? 700 : 400 }}>{contagem[i] || ''}</div>)}
        </div>
        {linhas.length === 0 && <div className={styles.vazio}>Ninguém ausente neste mês.</div>}
      </div>
      <div className={styles.legenda}>
        <span><i className={styles.ev_ferias} />Férias</span><span><i className={styles.ev_ferias_pend} />Férias pendente de aprovação</span>
        <span><i className={styles.ev_folga} />Folga</span><span><i className={styles.ev_atestado} />Atestado</span>
      </div>
    </>
  )
}

function FragmentoLinha({ c, ev, dias, hojeIso }) {
  return (
    <>
      <div className={styles.calNome}><Link className={styles.nomeLink} to={`/dp/ferias/colaborador/${c.id}`}>{c.nome}</Link></div>
      {dias.map(d => {
        const e = ev.find(x => x.data_inicio <= d.iso && x.data_fim >= d.iso)
        return <div key={d.iso} title={e ? rotulo(e) : d.feriado || ''} className={`${styles.calDia} ${d.dow === 0 || d.dow === 6 ? styles.calFds : ''} ${d.iso === hojeIso ? styles.calHoje : ''} ${e ? classeEv(e) : ''}`} />
      })}
    </>
  )
}
