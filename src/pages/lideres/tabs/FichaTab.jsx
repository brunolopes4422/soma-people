// Ficha técnica: nível exigido × nível atual por competência, lacuna calculada, autoavaliação
import { useMemo, useState } from 'react'
import {
  DEGRAUS, NIVEIS, salvarNivel, salvarAutoavaliacao, salvarFichaCampos, temLacuna, triAtual, triTxt,
  criarExtra, atualizarExtra, removerExtra,
} from '../../../lib/liderancaService'
import { Chip } from '../LideresUI'
import styles from '../Lideres.module.css'

function Niveis({ valor, auto, onChange, disabled, rotulo }) {
  return (
    <span className={styles.niveis} role="group" aria-label={rotulo}>
      {[1, 2, 3, 4].map(n => (
        <button key={n} type="button" disabled={disabled} title={NIVEIS[n]} aria-pressed={valor === n}
          className={`${styles.nv} ${valor === n ? styles.nvOn : ''} ${auto === n && valor !== n ? styles.nvAuto : ''}`}
          onClick={() => onChange(valor === n ? null : n)}>{n}</button>
      ))}
    </span>
  )
}

// Competência extra: função que a cartilha do setor não prevê, definida pelo líder.
function FormExtra({ d, id, inicial, onSalvo, onCancelar, mostrar }) {
  const editando = !!inicial
  const [atividade, setAtividade] = useState(inicial?.atividade || '')
  const [nivel, setNivel] = useState(String(inicial?.exigido || 3))
  const [escopo, setEscopo] = useState('cargo')
  const [salvando, setSalvando] = useState(false)
  const cargo = d.resumo?.cargo
  const temCargo = !!cargo

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    try {
      if (editando) await atualizarExtra({ competencia_id: inicial.competencia_id, atividade, nivel: Number(nivel) })
      else await criarExtra({ colaborador_id: id, atividade, escopo: temCargo ? escopo : 'colaborador', nivel: Number(nivel) })
      mostrar(editando ? 'Competência extra atualizada.' : 'Competência extra incluída.')
      await onSalvo()
    } catch (er) { mostrar(er.message, true) }
    setSalvando(false)
  }

  return (
    <form className={styles.painelCorpo} onSubmit={salvar} style={{ borderTop: '0.5px solid var(--border)' }}>
      <div className={styles.form}>
        <label className={styles.campo} style={{ flex: '2 1 260px' }}>Atividade / função
          <input className={styles.inp} value={atividade} maxLength={160} autoFocus required
            onChange={e => setAtividade(e.target.value)} placeholder="Ex.: Conciliação de ICMS-ST" />
        </label>
        <label className={styles.campo}>Nível esperado
          <select className={styles.sel} value={nivel} onChange={e => setNivel(e.target.value)}>
            {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n} · {NIVEIS[n]}</option>)}
          </select>
        </label>
        {!editando && (
          <label className={styles.campo}>Vale para
            <select className={styles.sel} value={temCargo ? escopo : 'colaborador'} disabled={!temCargo} onChange={e => setEscopo(e.target.value)}>
              {temCargo && <option value="cargo">Todos com o cargo {cargo}</option>}
              <option value="colaborador">Só {d.resumo?.nome?.split(' ')[0] || 'esta pessoa'}</option>
            </select>
          </label>
        )}
      </div>
      <p className={styles.hint} style={{ margin: '6px 0 10px' }}>
        O nível esperado vale para todos os degraus. A competência fica à parte da cartilha do setor e entra na ficha, nas lacunas, na autoavaliação e na revisão do trimestre.
      </p>
      <div className={styles.acoes}>
        <button className={`${styles.btn} ${styles.btnPrim}`} disabled={salvando}>{salvando ? 'Salvando…' : editando ? 'Salvar' : 'Incluir'}</button>
        <button type="button" className={styles.btn} onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  )
}

export default function FichaTab({ d, id, propria, mostrar, recarregar }) {
  const [local, setLocal] = useState({})      // nível do líder (otimista)
  const [localAuto, setLocalAuto] = useState({}) // autoavaliação (otimista)
  const [obsTxt, setObsTxt] = useState(d.ficha.observacao || '')
  const [extraForm, setExtraForm] = useState(null)   // null | 'novo' | item em edição
  const auto = useMemo(() => Object.fromEntries(d.autoavaliacoes.map(a => [a.competencia_id, a])), [d.autoavaliacoes])

  const itens = d.itens.map(h => ({ ...h, atual: h.competencia_id in local ? local[h.competencia_id] : h.atual }))
  const grupos = [['tecnica', 'Habilidades técnicas'], ['comportamental', 'Competências comportamentais']]
  const lacunas = itens.filter(temLacuna).length
  const avaliadas = itens.filter(h => h.atual != null).length

  async function nivelLider(h, n) {
    setLocal(s => ({ ...s, [h.competencia_id]: n }))
    try {
      await salvarNivel({ colaborador_id: id, competencia_id: h.competencia_id, nivel_atual: n, obs: h.obs })
    } catch (e) {
      setLocal(s => { const x = { ...s }; delete x[h.competencia_id]; return x }); mostrar(e.message, true)
    }
  }
  async function obsLider(h, texto) {
    if ((h.obs || '') === texto.trim()) return
    try { await salvarNivel({ colaborador_id: id, competencia_id: h.competencia_id, nivel_atual: h.atual, obs: texto }); await recarregar() }
    catch (e) { mostrar(e.message, true) }
  }
  async function nivelAuto(h, n) {
    if (!n) return
    setLocalAuto(s => ({ ...s, [h.competencia_id]: n }))
    try { await salvarAutoavaliacao({ colaborador_id: id, competencia_id: h.competencia_id, nivel: n, obs: auto[h.competencia_id]?.obs }) }
    catch (e) { setLocalAuto(s => { const x = { ...s }; delete x[h.competencia_id]; return x }); mostrar(e.message, true) }
  }
  async function trocarDegrau(v) {
    try { await salvarFichaCampos(id, { degrau: Number(v) }); await recarregar(); mostrar('Degrau alterado: os níveis exigidos foram recalculados.') }
    catch (e) { mostrar(e.message, true) }
  }
  async function salvarObs() {
    if ((d.ficha.observacao || '') === obsTxt.trim()) return
    try { await salvarFichaCampos(id, { observacao: obsTxt.trim() || null }); await recarregar() } catch (e) { mostrar(e.message, true) }
  }

  async function excluirExtra(h) {
    if (!window.confirm(`Remover a competência extra "${h.atividade}"? Ela some das fichas; as revisões já fechadas guardam o que foi avaliado.`)) return
    try { await removerExtra(h.competencia_id); await recarregar(); mostrar('Competência extra removida.') } catch (e) { mostrar(e.message, true) }
  }
  const depoisDeSalvar = async () => { setExtraForm(null); await recarregar() }

  if (!itens.length && propria) {
    return <div className={styles.aviso}>Nenhuma competência cadastrada para o setor deste colaborador. Carregue a matriz (migração 353) ou cadastre o setor da cartilha.</div>
  }

  return (
    <>
      <div className={styles.kpis}>
        <div className={styles.kpi}><span className={styles.kpiValor}>{avaliadas}/{itens.length}</span><span className={styles.kpiLabel}>competências avaliadas</span></div>
        <div className={`${styles.kpi} ${lacunas ? styles.k_red : styles.k_green}`}><span className={styles.kpiValor}>{lacunas}</span><span className={styles.kpiLabel}>lacunas (atual abaixo do exigido)</span></div>
        <div className={styles.kpi}><span className={styles.kpiValor}>{itens.filter(h => h.atual === 4).length}</span><span className={styles.kpiLabel}>nível 4 · ensina outros</span></div>
        {!propria && (
          <div className={styles.kpi}>
            <select className={styles.sel} value={d.ficha.degrau} onChange={e => trocarDegrau(e.target.value)} aria-label="Degrau da cartilha">
              {DEGRAUS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
            </select>
            <span className={styles.kpiLabel}>degrau (define o nível exigido)</span>
          </div>
        )}
      </div>

      {propria
        ? <div className={styles.aviso}>Autoavaliação de <b>{triTxt(triAtual())}</b>: marque o nível em que você se enxerga em cada item. O nível dado pelo seu líder aparece depois que você responde o item. Escala: 1 Não sabe fazer · 2 Faz com ajuda · 3 Faz sozinho com qualidade · 4 Ensina outros.</div>
        : <div className={styles.hint} style={{ marginBottom: 10 }}>Escala: 1 Não sabe fazer · 2 Faz com ajuda · 3 Faz sozinho com qualidade · 4 Ensina outros. Clique de novo no nível marcado para limpar. O contorno roxo mostra a autoavaliação do colaborador neste trimestre.</div>}

      {!itens.length && <div className={styles.aviso}>Nenhuma competência da cartilha para o setor deste colaborador. Você pode incluir competências extras abaixo, ou carregar a matriz (migração 353).</div>}

      {grupos.map(([g, titulo]) => {
        const linhas = itens.filter(h => h.grupo === g)
        const aceitaExtra = g === 'tecnica' && !propria
        if (!linhas.length && !aceitaExtra) return null
        return (
          <div className={styles.painel} key={g}>
            <div className={styles.painelHead}>
              <h2>{titulo}</h2>
              {aceitaExtra && extraForm === null && (
                <button type="button" className={styles.btn} onClick={() => setExtraForm('novo')}>+ Competência extra</button>
              )}
            </div>
            {aceitaExtra && extraForm === 'novo' && (
              <FormExtra d={d} id={id} mostrar={mostrar} onSalvo={depoisDeSalvar} onCancelar={() => setExtraForm(null)} />
            )}
            {linhas.length > 0 && <div className={styles.scroll}>
              <table className={styles.tab}>
                <thead><tr>
                  <th style={{ minWidth: 220 }}>Atividade</th><th>Exigido</th>
                  <th>{propria ? 'Minha autoavaliação' : 'Nível atual'}</th><th>Situação</th>{!propria && <th style={{ minWidth: 180 }}>Observação</th>}
                </tr></thead>
                <tbody>
                  {linhas.map(h => {
                    const a = localAuto[h.competencia_id] ?? auto[h.competencia_id]?.nivel
                    const lac = temLacuna(h)
                    const liderVisivel = !propria || a != null
                    return (
                      <tr key={h.competencia_id}>
                        <td>
                          {h.atividade}
                          {h.extra && <> <Chip cor="gray">{h.escopo === 'colaborador' ? 'Extra · só esta pessoa' : 'Extra · cargo'}</Chip></>}
                          {h.extra && !propria && (
                            <div>
                              <button type="button" className={styles.linkBtn} onClick={() => setExtraForm(h)}>editar</button>{' · '}
                              <button type="button" className={styles.linkBtn} onClick={() => excluirExtra(h)}>remover</button>
                            </div>
                          )}
                        </td>
                        <td>{h.exigido ? <Chip cor="gray">{h.exigido}</Chip> : <span className={styles.mudo}>—</span>}</td>
                        <td>
                          {propria
                            ? <Niveis valor={a ?? null} onChange={n => nivelAuto(h, n)} rotulo={`Autoavaliação: ${h.atividade}`} />
                            : <><Niveis valor={h.atual ?? null} auto={auto[h.competencia_id]?.nivel} onChange={n => nivelLider(h, n)} rotulo={`Nível atual: ${h.atividade}`} />
                                {auto[h.competencia_id] && <div className={styles.mudo}>Auto: {auto[h.competencia_id].nivel}</div>}</>}
                        </td>
                        <td>{!liderVisivel ? <span className={styles.mudo}>responda para ver</span>
                          : h.atual == null ? <span className={styles.mudo}>não avaliado</span>
                          : lac ? <Chip cor="red">Lacuna</Chip> : h.atual === 4 ? <Chip cor="purple">Ensina</Chip> : <Chip cor="green">Ok</Chip>}
                          {propria && liderVisivel && h.atual != null && <div className={styles.mudo}>Líder: {h.atual}</div>}
                        </td>
                        {!propria && <td><input className={styles.inp} style={{ width: '100%' }} defaultValue={h.obs || ''} placeholder="Evidência / observação"
                          onBlur={e => obsLider(h, e.target.value)} aria-label={`Observação: ${h.atividade}`} /></td>}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>}
            {aceitaExtra && extraForm && extraForm !== 'novo' && g === extraForm.grupo && (
              <FormExtra key={extraForm.competencia_id} d={d} id={id} inicial={extraForm} mostrar={mostrar}
                onSalvo={depoisDeSalvar} onCancelar={() => setExtraForm(null)} />
            )}
          </div>
        )
      })}

      {!propria && (
        <div className={styles.painel}>
          <div className={styles.painelHead}><h2>Observações gerais da ficha</h2></div>
          <div className={styles.painelCorpo}>
            <textarea className={styles.txt} value={obsTxt} onChange={e => setObsTxt(e.target.value)} onBlur={salvarObs}
              placeholder="Pontos fortes, comportamentos a desenvolver, contexto relevante (sem dados de saúde)." />
            <p className={styles.hint} style={{ marginTop: 6 }}>Não registre aqui atestados, CID ou qualquer dado de saúde.</p>
          </div>
        </div>
      )}
    </>
  )
}