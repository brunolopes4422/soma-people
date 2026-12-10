// src/pages/lideres/LideresAuditoria.jsx — quem alterou o quê (somente inclusão; só nível global lê)
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { listarAuditoria, resumirAuditoria, rotuloTabela, dataHoraBR } from '../../lib/liderancaService'
import { useAsync, Chip, Erro } from './LideresUI'
import styles from './Lideres.module.css'

export default function LideresAuditoria() {
  const { dados, carregando, erro } = useAsync(() => listarAuditoria({ limite: 400 }), [])
  const [tabela, setTabela] = useState('')
  const [busca, setBusca] = useState('')

  const rows = useMemo(() => {
    if (!dados) return []
    const q = busca.trim().toLowerCase()
    return dados.rows.filter(r => (!tabela || rotuloTabela(r.tabela) === tabela) &&
      (!q || (dados.colabs[r.colaborador_id] || '').toLowerCase().includes(q) || (dados.nomes[r.user_id] || '').toLowerCase().includes(q)))
  }, [dados, tabela, busca])

  if (carregando) return <div className={styles.estado}>Carregando…</div>
  const tipos = [...new Set((dados?.rows || []).map(r => rotuloTabela(r.tabela)))].sort()

  return (
    <>
      <Erro>{erro}</Erro>
      <p className={styles.hint} style={{ marginBottom: 12 }}>Registro automático feito pelo banco: ninguém consegue editar ou apagar estas linhas, nem pela API. Mostrando os últimos 400 eventos.</p>
      <div className={styles.filtros}>
        <input className={styles.inp} placeholder="Buscar por colaborador ou autor" value={busca} onChange={e => setBusca(e.target.value)} aria-label="Buscar" />
        <select className={styles.sel} value={tabela} onChange={e => setTabela(e.target.value)} aria-label="Tipo">
          <option value="">Todos os tipos</option>{tipos.map(t => <option key={t}>{t}</option>)}
        </select>
      </div>
      <div className={styles.painel}>
        {rows.length === 0 ? <div className={styles.vazio}>Nenhum registro.</div> : (
          <div className={styles.scroll}>
            <table className={styles.tab}>
              <thead><tr><th>Quando</th><th>Quem</th><th>Tipo</th><th>Colaborador</th><th>O que mudou</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id}>
                    <td className={styles.mudo} style={{ whiteSpace: 'nowrap' }}>{dataHoraBR(r.em)}</td>
                    <td>{dados.nomes[r.user_id] || <span className={styles.mudo}>sistema</span>}</td>
                    <td><Chip cor={r.acao === 'DELETE' ? 'red' : r.acao === 'INSERT' ? 'green' : 'gray'}>{rotuloTabela(r.tabela)}</Chip></td>
                    <td>{r.colaborador_id ? <Link to={`/lideres/colaborador/${r.colaborador_id}`} style={{ color: 'inherit' }}>{dados.colabs[r.colaborador_id] || '—'}</Link> : '—'}</td>
                    <td>{resumirAuditoria(r, dados.competencias)}</td>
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
