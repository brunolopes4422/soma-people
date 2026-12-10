// src/pages/dp/atestados/Atestados.jsx — controle de atestados médicos (DP)
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../../../hooks/useAuth'
import { podeVer } from '../../../lib/permissoes'
import { fmt, hojeISO, baixarCSV } from '../../../lib/feriasService'
import {
  carregarAtestados, criarAtestado, atualizarAtestado, excluirAtestado,
  calcularResumo, conflitos, validarForm, duracaoTexto, porHoras, hhmm,
} from '../../../lib/atestadosService'
import styles from '../ferias/Ferias.module.css'

const VAZIO = { colaborador_id: '', tipo: 'dia', data_inicio: '', data_fim: '', hora_inicio: '', hora_fim: '', cid: '', motivo: '', observacoes: '' }

function deAtestado(a) {
  return { colaborador_id: a.colaborador_id, tipo: porHoras(a) ? 'periodo' : 'dia', data_inicio: a.data_inicio, data_fim: porHoras(a) ? '' : a.data_fim,
    hora_inicio: hhmm(a.hora_inicio), hora_fim: hhmm(a.hora_fim), cid: a.cid || '', motivo: a.motivo || '', observacoes: a.observacoes || '' }
}

function FormAtestado({ titulo, inicial, colaboradores, atestados, ferias, editandoId, onSalvar, onCancelar }) {
  const [f, setF] = useState(inicial)
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const set = patch => setF(x => ({ ...x, ...patch }))
  const avisos = useMemo(() => conflitos(f, atestados, ferias, editandoId), [f, atestados, ferias, editandoId])

  const salvar = async () => {
    const msg = validarForm(f)
    if (msg) { setErro(msg); return }
    setBusy(true); setErro('')
    try { await onSalvar(f) } catch (e) { setErro(e.message); setBusy(false) }
  }

  return (
    <div className={styles.card}>
      <div className={styles.cardNome}>{titulo}</div>
      <div className={styles.formLinha}>
        <label style={{ flex: 1, minWidth: 220 }}>Colaborador
          <select value={f.colaborador_id} onChange={e => set({ colaborador_id: e.target.value })} disabled={!!editandoId}>
            <option value="">Selecione…</option>
            {colaboradores.map(c => <option key={c.id} value={c.id}>{c.nome}{c.departamento ? ` — ${c.departamento}` : ''}</option>)}
          </select>
        </label>
        <label>Tipo
          <select value={f.tipo} onChange={e => set({ tipo: e.target.value, data_fim: '' })}>
            <option value="dia">Dia(s) inteiro(s)</option>
            <option value="periodo">Período (horas)</option>
          </select>
        </label>
        <label>{f.tipo === 'periodo' ? 'Data' : 'Início'}<input type="date" value={f.data_inicio} onChange={e => set({ data_inicio: e.target.value })} /></label>
        {f.tipo === 'dia'
          ? <label>Fim<input type="date" min={f.data_inicio} value={f.data_fim} onChange={e => set({ data_fim: e.target.value })} /></label>
          : <>
              <label>Das<input type="time" value={f.hora_inicio} onChange={e => set({ hora_inicio: e.target.value })} /></label>
              <label>Às<input type="time" value={f.hora_fim} onChange={e => set({ hora_fim: e.target.value })} /></label>
            </>}
      </div>
      <div className={styles.formLinha}>
        <label>CID (opcional)<input className={styles.inpCurto} style={{ width: 110 }} value={f.cid} onChange={e => set({ cid: e.target.value })} placeholder="M54.5" /></label>
        <label style={{ flex: 1, minWidth: 180 }}>Motivo<input value={f.motivo} onChange={e => set({ motivo: e.target.value })} placeholder="ex.: dor lombar" /></label>
        <label style={{ flex: 2, minWidth: 220 }}>Observações<input value={f.observacoes} onChange={e => set({ observacoes: e.target.value })} /></label>
      </div>
      {avisos.length > 0 && <div className={styles.msgs}>{avisos.map((a, i) => <div key={i} className={styles.msgAviso}>⚠️ {a}</div>)}</div>}
      {erro && <div className={styles.msgErro}>{erro}</div>}
      <div className={styles.acoes} style={{ justifyContent: 'flex-start' }}>
        <button className={styles.btnPrim} disabled={busy} onClick={salvar}>{busy ? 'Salvando…' : editandoId ? 'Salvar alterações' : avisos.length ? 'Registrar mesmo assim' : 'Registrar atestado'}</button>
        <button className={styles.btn} disabled={busy} onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  )
}

export default function Atestados() {
  const { perfil } = useAuth()
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState('')
  const [form, setForm] = useState(null)            // null | { id?: string, inicial }
  const [excluindo, setExcluindo] = useState(null)  // id aguardando confirmação
  const [busy, setBusy] = useState(false)
  const [busca, setBusca] = useState('')
  const [depto, setDepto] = useState('')
  const [quando, setQuando] = useState('90')

  const recarregar = useCallback(async () => {
    try { setDados(await carregarAtestados()); setErro('') } catch (e) { setErro(e.message) }
  }, [])
  useEffect(() => { recarregar() }, [recarregar])

  const hoje = hojeISO()
  const ativos = useMemo(() => (dados?.colaboradores ?? []).filter(c => c.status !== 'desligado'), [dados])
  const colabs = useMemo(() => new Map((dados?.colaboradores ?? []).map(c => [c.id, c])), [dados])
  const departamentos = useMemo(() => [...new Set(ativos.map(c => c.departamento).filter(Boolean))].sort(), [ativos])
  const resumo = useMemo(() => dados ? calcularResumo(dados.atestados, ativos, hoje) : null, [dados, ativos, hoje])

  const linhas = useMemo(() => {
    if (!dados) return []
    const corte = quando === 'todos' ? '' : quando === 'ano' ? hoje.slice(0, 4) + '-01-01'
      : (() => { const d = new Date(); d.setDate(d.getDate() - Number(quando)); return d.toISOString().slice(0, 10) })()
    return dados.atestados.filter(a => {
      const c = colabs.get(a.colaborador_id)
      if (!c) return false
      if (corte && a.data_fim < corte) return false
      if (depto && c.departamento !== depto) return false
      if (busca && !c.nome.toLowerCase().includes(busca.toLowerCase())) return false
      return true
    })
  }, [dados, colabs, busca, depto, quando, hoje])

  if (!perfil) return null
  if (!podeVer(perfil.perfil, 'acessarDP')) return <Navigate to="/" replace />

  const salvar = async f => {
    if (form.id) await atualizarAtestado(form.id, f); else await criarAtestado(f, perfil.nome)
    setForm(null); await recarregar()
  }
  const excluir = async id => {
    setBusy(true)
    try { await excluirAtestado(id); setExcluindo(null); await recarregar() } catch (e) { setErro(e.message) } finally { setBusy(false) }
  }
  const nomeReinc = id => colabs.get(id)?.nome ?? '—'

  return (
    <div className={styles.page}>
      <div className={styles.barra} style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className={styles.titulo} style={{ marginBottom: 4 }}>Atestados médicos</h1>
          <div className={styles.sub} style={{ marginTop: 0 }}>Controle do DP. O CID é dado de saúde (LGPD): fica visível só para o DP.</div>
        </div>
        {!form && <button className={styles.btnPrim} onClick={() => setForm({ inicial: { ...VAZIO } })}>+ Registrar atestado</button>}
      </div>

      {erro && <div className={styles.erro}>{erro}</div>}
      {!dados && !erro && <div className={styles.estado}>Carregando…</div>}

      {dados && (
        <>
          <div className={styles.kpis}>
            <div className={styles.kpi}><span className={styles.kpiValor}>{resumo.qtdMes}</span><span className={styles.kpiLabel}>atestados no mês</span></div>
            <div className={styles.kpi}><span className={styles.kpiValor}>{resumo.diasMes}</span><span className={styles.kpiLabel}>dias de afastamento no mês</span></div>
            <div className={styles.kpi}><span className={styles.kpiValor}>{resumo.afastadosHoje}</span><span className={styles.kpiLabel}>afastados hoje</span></div>
            <div className={styles.kpi}><span className={styles.kpiValor}>{resumo.reincidentes.length}</span><span className={styles.kpiLabel}>com 3+ atestados em 90 dias</span></div>
          </div>
          {resumo.reincidentes.length > 0 && (
            <div className={styles.msgAviso} style={{ marginBottom: 14 }}>
              Atenção à recorrência: {resumo.reincidentes.map(r => `${nomeReinc(r.id)} (${r.n})`).join(', ')}.
            </div>
          )}

          {form && (
            <FormAtestado titulo={form.id ? 'Editar atestado' : 'Registrar atestado'} inicial={form.inicial} editandoId={form.id || null}
              colaboradores={ativos} atestados={dados.atestados} ferias={dados.ferias} onSalvar={salvar} onCancelar={() => setForm(null)} />
          )}

          <div className={styles.barra}>
            <div className={styles.filtros}>
              <input placeholder="Buscar colaborador…" value={busca} onChange={e => setBusca(e.target.value)} />
              <select value={depto} onChange={e => setDepto(e.target.value)}><option value="">Todos os departamentos</option>{departamentos.map(d => <option key={d}>{d}</option>)}</select>
              <select value={quando} onChange={e => setQuando(e.target.value)}>
                <option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="ano">Este ano</option><option value="todos">Tudo</option>
              </select>
            </div>
            <button className={styles.btn} onClick={() => baixarCSV('atestados.csv', ['Colaborador', 'Departamento', 'Início', 'Fim', 'Duração', 'Motivo', 'Lançado por'],
              linhas.map(a => { const c = colabs.get(a.colaborador_id); return [c.nome, c.departamento, fmt(a.data_inicio), fmt(a.data_fim), duracaoTexto(a), a.motivo, a.criado_por] }))}>⬇ CSV</button>
          </div>

          <div className={styles.tabelaWrap}>
            <table className={styles.tabela}>
              <thead><tr><th>Colaborador</th><th>Período</th><th>Duração</th><th>Motivo / CID</th><th>Lançado por</th><th /></tr></thead>
              <tbody>
                {linhas.map(a => { const c = colabs.get(a.colaborador_id); const emCurso = !porHoras(a) && a.data_inicio <= hoje && a.data_fim >= hoje; return (
                  <tr key={a.id}>
                    <td><Link className={styles.nomeLink} to={`/colaboradores/${c.id}`}>{c.nome}</Link><small>{c.departamento}</small></td>
                    <td>
                      {porHoras(a) ? `${fmt(a.data_inicio)} · ${hhmm(a.hora_inicio)}–${hhmm(a.hora_fim)}` : `${fmt(a.data_inicio)}${a.data_fim !== a.data_inicio ? ' → ' + fmt(a.data_fim) : ''}`}
                      {emCurso && <> <span className={`${styles.badge} ${styles.b_amber}`}>Em curso</span></>}
                    </td>
                    <td>{duracaoTexto(a)}</td>
                    <td>{a.motivo || '—'}{a.cid && <small>CID {a.cid}</small>}{a.observacoes && <small>{a.observacoes}</small>}</td>
                    <td><small style={{ display: 'inline' }}>{a.criado_por || '—'}</small></td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      {excluindo === a.id ? (
                        <>
                          <span className={styles.cardSub}>Excluir? </span>
                          <button className={`${styles.btnSm} ${styles.btnNo}`} disabled={busy} onClick={() => excluir(a.id)}>Sim, excluir</button>{' '}
                          <button className={styles.btnSm} disabled={busy} onClick={() => setExcluindo(null)}>Voltar</button>
                        </>
                      ) : (
                        <>
                          <button className={styles.linkBtn} onClick={() => { setForm({ id: a.id, inicial: deAtestado(a) }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>editar</button>{'  '}
                          <button className={styles.linkBtn} onClick={() => setExcluindo(a.id)}>excluir</button>
                        </>
                      )}
                    </td>
                  </tr>
                ) })}
                {linhas.length === 0 && <tr><td colSpan={6} className={styles.vazio}>Nenhum atestado neste filtro.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className={styles.nota} style={{ marginTop: 10 }}>Toda inclusão, alteração e exclusão fica registrada (quem e quando) no registro de alterações do colaborador.</p>
        </>
      )}
    </div>
  )
}