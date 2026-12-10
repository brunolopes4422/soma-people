// src/pages/dp/ferias/FeriasImplantacao.jsx — carga inicial: sem isso, todo mundo apareceria com férias "vencidas"
import { useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { fmt, quitarPeriodo, salvarConfig, gerarLinks } from '../../../lib/feriasService'
import styles from './Ferias.module.css'

export default function FeriasImplantacao() {
  const { dados, resumo, kpis, recarregar } = useOutletContext()
  const [corte, setCorte] = useState(dados.config.controle_a_partir_de || '')
  const [sel, setSel] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const semAdm = resumo.filter(r => r.situacao === 'sem_admissao')
  const pendentes = useMemo(() => dados.periodos.filter(p => ['vencida', 'vencendo'].includes(p.situacao) && !p.quitado_em && p.colaborador_status !== 'desligado')
    .sort((a, b) => a.colaborador_nome.localeCompare(b.colaborador_nome) || a.numero - b.numero), [dados])
  const alternar = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const todos = pendentes.length > 0 && sel.size === pendentes.length

  const run = async (fn, ok) => { setBusy(true); setMsg(''); try { await fn(); await recarregar(); setMsg(ok) } catch (e) { setMsg(e.message) } finally { setBusy(false) } }
  const baixa = () => run(async () => { for (const id of sel) await quitarPeriodo(id, true, 'Férias gozadas antes da implantação do sistema'); setSel(new Set()) }, `${sel.size} período(s) baixado(s).`)

  return (
    <>
      <div className={styles.nota} style={{ marginBottom: 14 }}>
        O sistema calcula os períodos aquisitivos a partir da data de admissão. Como as férias antigas não foram lançadas aqui, <b>é normal que muita gente apareça com férias “vencidas” no início</b>. Siga os passos abaixo uma única vez para deixar o controle fiel à realidade.
      </div>
      {msg && <div className={styles.msgOk} style={{ marginBottom: 10 }}>{msg}</div>}
      <section className={styles.painel}>
        <div className={styles.passo}><span className={styles.passoN}>1</span><div style={{ flex: 1 }}>
          <b>Datas de admissão.</b> {semAdm.length === 0 ? '✓ Todos os colaboradores ativos têm data de admissão.' : <>Faltam {semAdm.length}: {semAdm.map(r => <Link key={r.colaborador.id} className={styles.nomeLink} to={`/colaboradores/${r.colaborador.id}`}>{r.colaborador.nome}; </Link>)}</>}
        </div></div>
        <div className={styles.passo}><span className={styles.passoN}>2</span><div style={{ flex: 1 }}>
          <b>Lançar as férias já gozadas.</b> Para quem já tirou férias e está no Dashboard/ficha, nada a fazer: o vínculo é automático (as mais antigas abatem os períodos mais antigos). Para o que nunca foi registrado, use a baixa abaixo ou lance o gozo na ficha de férias do colaborador.
        </div></div>
        <div className={styles.passo}><span className={styles.passoN}>3</span><div style={{ flex: 1 }}>
          <b>Data de corte.</b> Períodos cujo prazo para gozo terminou antes desta data (e sem baixa) viram “histórico” e não geram alerta. Padrão: 1 ano atrás.
          <div className={styles.formLinha} style={{ marginTop: 8 }}>
            <label>Controlar a partir de<input type="date" value={corte} onChange={e => setCorte(e.target.value)} /></label>
            <button className={styles.btnSm} disabled={busy || !corte} onClick={() => run(() => salvarConfig({ controle_a_partir_de: corte }), 'Data de corte salva.')}>Salvar</button>
          </div>
        </div></div>
        <div className={styles.passo}><span className={styles.passoN}>4</span><div style={{ flex: 1 }}>
          <b>Revisar vencidas e vencendo ({pendentes.length}).</b> Marque quem <u>já gozou</u> esse período fora do sistema e dê baixa. O que sobrar é pendência real do DP.
          {pendentes.length > 0 && (
            <div className={styles.tabelaWrap} style={{ marginTop: 8 }}>
              <table className={styles.tabela}>
                <thead><tr><th><input type="checkbox" checked={todos} onChange={() => setSel(todos ? new Set() : new Set(pendentes.map(p => p.id)))} /></th><th>Colaborador</th><th>Período</th><th>Limite p/ gozo</th><th>Situação</th><th className={styles.num}>Saldo</th></tr></thead>
                <tbody>{pendentes.map(p => (
                  <tr key={p.id}>
                    <td><input type="checkbox" checked={sel.has(p.id)} onChange={() => alternar(p.id)} /></td>
                    <td><Link className={styles.nomeLink} to={`/dp/ferias/colaborador/${p.colaborador_id}`}>{p.colaborador_nome}</Link></td>
                    <td>Nº {p.numero} ({fmt(p.inicio_aquisitivo)}–{fmt(p.fim_aquisitivo)})</td><td>{fmt(p.limite_concessivo)}</td>
                    <td><span className={`${styles.badge} ${p.situacao === 'vencida' ? styles.b_red : styles.b_amber}`}>{p.situacao}</span></td><td className={styles.num}>{p.saldo}d</td>
                  </tr>))}</tbody>
              </table>
            </div>
          )}
          {sel.size > 0 && <div style={{ marginTop: 8 }}><button className={styles.btnPrim} disabled={busy} onClick={() => window.confirm(`Dar baixa em ${sel.size} período(s)? Fica registrado quem fez e quando; dá para reabrir depois.`) && baixa()}>Dar baixa em {sel.size} selecionado(s)</button></div>}
        </div></div>
        <div className={styles.passo} style={{ borderBottom: 'none' }}><span className={styles.passoN}>5</span><div style={{ flex: 1 }}>
          <b>Gerar os links dos colaboradores.</b> {kpis.semLink === 0 ? '✓ Todos já têm link.' : `${kpis.semLink} colaborador(es) sem link.`} Depois use a aba “Controle” para copiar/enviar por WhatsApp ou baixar o CSV com todos os links.
          <div style={{ marginTop: 8 }}><button className={styles.btnPrim} disabled={busy || kpis.semLink === 0} onClick={() => run(gerarLinks, 'Links gerados.')}>Gerar links faltantes</button></div>
        </div></div>
      </section>
    </>
  )
}
