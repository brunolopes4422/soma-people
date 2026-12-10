// src/pages/lideres/LideresPainel.jsx — quem eu enxergo, com nota, lacunas e PDI
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listarEquipe, faixaDe, mesTxt, triAtual, mesISO, triTxt } from '../../lib/liderancaService'
import { useAsync, FaixaChip, Chip, Erro } from './LideresUI'
import styles from './Lideres.module.css'

const FILTROS_FAIXA = [['', 'Todas as faixas'], ['fraco', 'Fraco'], ['medio', 'Médio'], ['otimo', 'Ótimo'], ['sem_nota', 'Sem nota']]

export default function LideresPainel() {
  const nav = useNavigate()
  const { dados, carregando, erro } = useAsync(listarEquipe, [])
  const [setor, setSetor] = useState('')
  const [faixa, setFaixa] = useState('')
  const [busca, setBusca] = useState('')

  const equipe = dados || []
  const setores = useMemo(() => [...new Set(equipe.map(e => e.setor).filter(Boolean))].sort(), [equipe])
  const mesAtual = mesISO(), tri = triAtual()

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return equipe.filter(e =>
      (!setor || e.setor === setor) && (!faixa || faixaDe(e.ultima_nota) === faixa) &&
      (!q || e.nome.toLowerCase().includes(q)))
  }, [equipe, setor, faixa, busca])

  const k = useMemo(() => {
    const c = { fraco: 0, medio: 0, otimo: 0, semFicha: 0, semNotaMes: 0, pdiAtr: 0, semRevisao: 0 }
    for (const e of lista) {
      if (!e.tem_ficha) { c.semFicha++; continue }
      const f = faixaDe(e.ultima_nota); if (f !== 'sem_nota') c[f]++
      if (!e.ultimo_mes || String(e.ultimo_mes).slice(0, 7) !== mesAtual.slice(0, 7)) c.semNotaMes++
      c.pdiAtr += e.pdi_atrasados
      if (e.ultima_revisao !== tri) c.semRevisao++
    }
    return c
  }, [lista, mesAtual, tri])

  if (carregando) return <div className={styles.estado}>Carregando a equipe…</div>

  return (
    <>
      <Erro>{erro}</Erro>
      <div className={styles.kpis}>
        <div className={styles.kpi}><span className={styles.kpiValor}>{lista.length}</span><span className={styles.kpiLabel}>pessoas</span></div>
        <div className={`${styles.kpi} ${styles.k_green}`}><span className={styles.kpiValor}>{k.otimo}</span><span className={styles.kpiLabel}>faixa Ótimo</span></div>
        <div className={`${styles.kpi} ${styles.k_amber}`}><span className={styles.kpiValor}>{k.medio}</span><span className={styles.kpiLabel}>faixa Médio</span></div>
        <div className={`${styles.kpi} ${styles.k_red}`}><span className={styles.kpiValor}>{k.fraco}</span><span className={styles.kpiLabel}>faixa Fraco</span></div>
        <div className={styles.kpi}><span className={styles.kpiValor}>{k.semFicha}</span><span className={styles.kpiLabel}>sem ficha aberta</span></div>
        <div className={styles.kpi}><span className={styles.kpiValor}>{k.semNotaMes}</span><span className={styles.kpiLabel}>sem nota em {mesTxt(mesAtual)}</span></div>
        <div className={`${styles.kpi} ${k.pdiAtr ? styles.k_red : ''}`}><span className={styles.kpiValor}>{k.pdiAtr}</span><span className={styles.kpiLabel}>ações de PDI atrasadas</span></div>
        <div className={styles.kpi}><span className={styles.kpiValor}>{k.semRevisao}</span><span className={styles.kpiLabel}>sem revisão no {triTxt(tri)}</span></div>
      </div>

      <div className={styles.filtros}>
        <input className={styles.inp} placeholder="Buscar por nome" value={busca} onChange={e => setBusca(e.target.value)} aria-label="Buscar por nome" />
        <select className={styles.sel} value={setor} onChange={e => setSetor(e.target.value)} aria-label="Setor">
          <option value="">Todos os setores</option>{setores.map(s => <option key={s}>{s}</option>)}
        </select>
        <select className={styles.sel} value={faixa} onChange={e => setFaixa(e.target.value)} aria-label="Faixa">
          {FILTROS_FAIXA.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <div className={styles.painel}>
        {lista.length === 0 ? (
          <div className={styles.vazio}>{equipe.length ? 'Ninguém corresponde aos filtros.' : 'Nenhum colaborador visível para o seu papel. Se isso estiver errado, confira em Papéis se o setor foi atribuído a você.'}</div>
        ) : (
          <div className={styles.scroll}>
            <table className={styles.tab}>
              <thead><tr>
                <th>Colaborador</th><th>Setor</th><th>Último indicador</th><th className={styles.num}>Lacunas</th>
                <th className={styles.num}>Avaliadas</th><th className={styles.num}>PDI aberto</th><th>Revisão</th>
              </tr></thead>
              <tbody>
                {lista.map(e => (
                  <tr key={e.colaborador_id} className={styles.linha} onClick={() => nav(`/lideres/colaborador/${e.colaborador_id}`)}>
                    <td className={styles.nome}>{e.nome}<small>{e.cargo || '—'}{e.eh_lider ? ' · líder' : ''}</small></td>
                    <td>{e.setor || <span className={styles.mudo}>sem setor</span>}</td>
                    <td>{e.tem_ficha ? <><FaixaChip nota={e.ultima_nota} />{e.ultimo_mes && <div className={styles.mudo}>{mesTxt(e.ultimo_mes)}</div>}</> : <Chip>Abrir ficha</Chip>}</td>
                    <td className={styles.num}>{e.tem_ficha ? e.lacunas : '—'}</td>
                    <td className={styles.num}>{e.tem_ficha ? `${e.avaliadas}/${e.total_competencias}` : '—'}</td>
                    <td className={styles.num}>{e.pdi_abertos}{e.pdi_atrasados > 0 && <span className={styles.atrasado}> ({e.pdi_atrasados} atras.)</span>}</td>
                    <td>{e.tem_ficha ? (e.ultima_revisao === tri ? <Chip cor="green">{triTxt(tri)}</Chip> : <Chip cor="amber">Pendente</Chip>) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
