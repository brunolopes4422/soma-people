// src/pages/dp/ferias/FeriasHistorico.jsx — férias já tiradas (e agendadas) com filtros e CSV
import { useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { fmt, baixarCSV, hojeISO } from '../../../lib/feriasService'
import styles from './Ferias.module.css'

export default function FeriasHistorico() {
  const { dados } = useOutletContext()
  const [ano, setAno] = useState('')
  const [busca, setBusca] = useState('')
  const [quando, setQuando] = useState('todas')
  const hoje = hojeISO()
  const colabs = useMemo(() => new Map(dados.colaboradores.map(c => [c.id, c])), [dados])
  const periodos = useMemo(() => new Map(dados.periodos.map(p => [p.id, p])), [dados])
  const anos = useMemo(() => [...new Set(dados.gozos.map(g => g.data_inicio.slice(0, 4)))].sort().reverse(), [dados])
  const linhas = useMemo(() => dados.gozos.filter(g => {
    const c = colabs.get(g.colaborador_id)
    if (!c) return false // colaborador desligado não aparece aqui
    if (ano && !g.data_inicio.startsWith(ano)) return false
    if (busca && !c.nome.toLowerCase().includes(busca.toLowerCase())) return false
    if (quando === 'tiradas') return g.data_fim < hoje
    if (quando === 'agendadas') return g.data_inicio > hoje
    if (quando === 'agora') return g.data_inicio <= hoje && g.data_fim >= hoje
    return true
  }), [dados, colabs, ano, busca, quando, hoje])
  const totalDias = linhas.reduce((s, g) => s + g.dias, 0)
  const situ = g => g.data_fim < hoje ? 'Tirada' : g.data_inicio > hoje ? 'Agendada' : 'Em curso'

  return (
    <>
      <div className={styles.barra}>
        <div className={styles.filtros}>
          <input placeholder="Buscar colaborador…" value={busca} onChange={e => setBusca(e.target.value)} />
          <select value={ano} onChange={e => setAno(e.target.value)}><option value="">Todos os anos</option>{anos.map(a => <option key={a}>{a}</option>)}</select>
          <select value={quando} onChange={e => setQuando(e.target.value)}>
            <option value="todas">Todas</option><option value="tiradas">Já tiradas</option><option value="agora">Em curso</option><option value="agendadas">Agendadas</option>
          </select>
        </div>
        <button className={styles.btn} onClick={() => baixarCSV('historico-ferias.csv', ['Colaborador', 'Departamento', 'Início', 'Fim', 'Dias', 'Situação', 'Período aquisitivo', 'Origem', 'Lançado por'],
          linhas.map(g => { const c = colabs.get(g.colaborador_id), p = periodos.get(g.periodo_id); return [c.nome, c.departamento, fmt(g.data_inicio), fmt(g.data_fim), g.dias, situ(g), p ? `${fmt(p.inicio_aquisitivo)} a ${fmt(p.fim_aquisitivo)}` : '', g.solicitacao_id ? 'Link do colaborador' : 'DP', g.criado_por] }))}>⬇ CSV</button>
      </div>
      <div className={styles.tabelaWrap}>
        <table className={styles.tabela}>
          <thead><tr><th>Colaborador</th><th>Início</th><th>Fim</th><th className={styles.num}>Dias</th><th>Situação</th><th>Período</th><th>Origem</th></tr></thead>
          <tbody>
            {linhas.map(g => { const c = colabs.get(g.colaborador_id), p = periodos.get(g.periodo_id); return (
              <tr key={g.id}>
                <td><Link className={styles.nomeLink} to={`/dp/ferias/colaborador/${c.id}`}>{c.nome}</Link><small>{c.departamento}</small></td>
                <td>{fmt(g.data_inicio)}</td><td>{fmt(g.data_fim)}</td><td className={styles.num}>{g.dias}</td>
                <td><span className={`${styles.badge} ${styles[situ(g) === 'Tirada' ? 'b_gray' : situ(g) === 'Em curso' ? 'b_green' : 'b_blue']}`}>{situ(g)}</span></td>
                <td>{p ? `Nº ${p.numero}` : <span className={styles.txtRed}>sem vínculo</span>}</td>
                <td>{g.solicitacao_id ? 'Link' : 'DP'}</td>
              </tr>) })}
            {linhas.length === 0 && <tr><td colSpan={7} className={styles.vazio}>Nenhum registro.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className={styles.rodape}>{linhas.length} registro(s) · {totalDias} dias no total</div>
    </>
  )
}
