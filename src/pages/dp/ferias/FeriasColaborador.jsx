// src/pages/dp/ferias/FeriasColaborador.jsx — ficha de férias/folgas de um colaborador
import { useEffect, useState } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { supabase } from '../../../lib/supabase'
import {
  SITUACAO, TIPOS_FOLGA, STATUS_SOL, fmt, validar, lancarFerias, cancelarGozo, quitarPeriodo, atualizarPeriodo, regenerarLink,
  urlLink, mensagemLink, linkWhatsApp, lancarFolgaDP, cancelarFolga,
  editarGozo, desfazerDecisaoFerias, desfazerDecisaoFolga, carregarAuditoria,
} from '../../../lib/feriasService'
import styles from './Ferias.module.css'

function CardLink({ colab, link, recarregar }) {
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const gerar = async () => {
    if (link && !window.confirm('Gerar um novo link invalida o anterior. Continuar?')) return
    setBusy(true)
    try { await regenerarLink(colab.id); await recarregar(); setMsg('Link gerado.') } catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }
  const alternar = async () => {
    setBusy(true)
    try { const { error } = await supabase.from('ferias_links').update({ ativo: !link.ativo }).eq('colaborador_id', colab.id); if (error) throw error; await recarregar() } catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }
  const copiar = async () => { await navigator.clipboard.writeText(mensagemLink(colab, link.token)); setMsg('Mensagem com o link copiada.') }
  return (
    <section className={styles.painel} style={{ marginBottom: 14 }}>
      <div className={styles.painelHead}><h2>🔗 Link do colaborador</h2>{link && <span className={`${styles.badge} ${link.ativo ? styles.b_green : styles.b_red}`}>{link.ativo ? 'Ativo' : 'Desativado'}</span>}</div>
      <div style={{ padding: '12px 16px' }} className={styles.msgs}>
        {!link ? <button className={styles.btnPrim} style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={gerar}>Gerar link</button> : <>
          <div className={styles.linkBox}><code>{urlLink(link.token)}</code></div>
          <div className={styles.acoes} style={{ justifyContent: 'flex-start' }}>
            <button className={styles.btnSm} onClick={copiar}>Copiar mensagem + link</button>
            {colab.whatsapp && <a className={styles.btnSm} target="_blank" rel="noreferrer" href={linkWhatsApp(colab, link.token)}>Enviar por WhatsApp</a>}
            <button className={styles.btnSm} disabled={busy} onClick={alternar}>{link.ativo ? 'Desativar' : 'Reativar'}</button>
            <button className={`${styles.btnSm} ${styles.btnNo}`} disabled={busy} onClick={gerar}>Gerar novo link</button>
          </div>
          <div className={styles.nota}>Último acesso: {link.ultimo_acesso ? new Date(link.ultimo_acesso).toLocaleString('pt-BR') : 'nunca acessou'}. O link é pessoal: quem tiver o endereço acessa os dados de férias deste colaborador.</div>
        </>}
        {msg && <div className={styles.nota}>{msg}</div>}
      </div>
    </section>
  )
}

function LinhaPeriodo({ p, gozos, recarregar }) {
  const [faltas, setFaltas] = useState(p.faltas_injustificadas)
  const [abono, setAbono] = useState(p.dias_abono)
  const [erro, setErro] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState(null)   // { id, ini, fim } enquanto edita as datas de um gozo
  const [avisos, setAvisos] = useState([])
  const sit = SITUACAO[p.situacao]
  const run = async fn => { setBusy(true); setErro(''); try { await fn(); await recarregar() } catch (e) { setErro(e.message) } finally { setBusy(false) } }
  const salvar = () => run(() => atualizarPeriodo(p.id, { faltas_injustificadas: Number(faltas) || 0, dias_abono: Number(abono) || 0 }))
  const sujo = Number(faltas) !== p.faltas_injustificadas || Number(abono) !== p.dias_abono
  return (
    <div className={styles.card}>
      <div className={styles.cardTopo}>
        <div>
          <div className={styles.cardNome}>Período {p.numero}: {fmt(p.inicio_aquisitivo)} a {fmt(p.fim_aquisitivo)}</div>
          <div className={styles.cardSub}>Limite para gozo: {fmt(p.limite_concessivo)} · direito {p.dias_direito}d{p.dias_abono ? ` − ${p.dias_abono}d vendidos` : ''} · gozados {p.dias_gozados}d{p.dias_pendentes ? ` · ${p.dias_pendentes}d em pedido pendente` : ''}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className={`${styles.badge} ${styles['b_' + sit.cor]}`} title={sit.ajuda}>{sit.label}</span>
          <div className={styles.periodoBig}>{p.saldo}d <span className={styles.cardSub}>saldo</span></div>
        </div>
      </div>
      {gozos.length > 0 && (
        <div className={styles.msgs}>
          {gozos.map(g => edit?.id === g.id ? (
            <div key={g.id} className={styles.formLinha} style={{ padding: '6px 0' }}>
              <label>Início<input type="date" value={edit.ini} onChange={e => setEdit({ ...edit, ini: e.target.value })} /></label>
              <label>Fim<input type="date" min={edit.ini} value={edit.fim} onChange={e => setEdit({ ...edit, fim: e.target.value })} /></label>
              <button className={styles.btnSm} disabled={busy || !edit.ini || !edit.fim}
                onClick={() => run(async () => { const v = await editarGozo(g.id, edit.ini, edit.fim); setAvisos(v?.avisos || []); setEdit(null) })}>Salvar datas</button>
              <button className={styles.btnSm} disabled={busy} onClick={() => setEdit(null)}>Cancelar</button>
            </div>
          ) : (
            <div key={g.id} className={styles.cargaRow} style={{ padding: '6px 0', border: 'none' }}>
              <span>🏖️ {fmt(g.data_inicio)} → {fmt(g.data_fim)} <small>({g.dias}d){g.solicitacao_id ? ' · via link' : ''}{g.observacoes && !g.solicitacao_id ? ` · ${g.observacoes}` : ''}</small></span>
              <span style={{ display: 'flex', gap: 12 }}>
                <button className={styles.linkBtn} disabled={busy} onClick={() => { setAvisos([]); setEdit({ id: g.id, ini: g.data_inicio, fim: g.data_fim }) }}>editar datas</button>
                <button className={styles.linkBtn} disabled={busy} onClick={() => window.confirm('Remover estas férias do histórico? Se vieram de uma solicitação, ela fica como "cancelada". (Para devolver o pedido à fila, use "desfazer" na lista de solicitações abaixo.)') && run(() => cancelarGozo(g.id))}>remover</button>
              </span>
            </div>
          ))}
          {avisos.map((a, i) => <div key={i} className={styles.msgAviso}>⚠️ Datas atualizadas. Atenção: {a}</div>)}
        </div>
      )}
      <div className={styles.formLinha}>
        <label>Faltas injustificadas<input className={styles.inpCurto} type="number" min="0" value={faltas} onChange={e => setFaltas(e.target.value)} /></label>
        <label>Dias vendidos (abono)<input className={styles.inpCurto} type="number" min="0" max="10" value={abono} onChange={e => setAbono(e.target.value)} /></label>
        {sujo && <button className={styles.btnSm} disabled={busy} onClick={salvar}>Salvar</button>}
        <span style={{ flex: 1 }} />
        {p.quitado_em
          ? <button className={styles.btnSm} disabled={busy} onClick={() => run(() => quitarPeriodo(p.id, false))}>Reabrir período</button>
          : p.situacao !== 'em_aquisicao' && <button className={styles.btnSm} disabled={busy} onClick={() => window.confirm('Baixar este período como quitado? (use para férias já gozadas fora do sistema)') && run(() => quitarPeriodo(p.id, true))}>Dar baixa (quitar)</button>}
      </div>
      {p.quitado_em && <div className={styles.cardSub}>Baixa manual por {p.quitado_por} em {new Date(p.quitado_em).toLocaleDateString('pt-BR')}: {p.quitado_obs}</div>}
      {erro && <div className={styles.msgErro}>{erro}</div>}
    </div>
  )
}

function LancarFerias({ periodos, recarregar }) {
  const elegiveis = periodos.filter(p => p.situacao !== 'quitado')
  const [pid, setPid] = useState(elegiveis.find(p => ['vencida', 'vencendo', 'disponivel'].includes(p.situacao))?.id || elegiveis[0]?.id || '')
  const [ini, setIni] = useState('')
  const [fim, setFim] = useState('')
  const [obs, setObs] = useState('')
  const [v, setV] = useState(null)
  const [erro, setErro] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setV(null); setErro('')
    if (!pid || !ini || !fim) return
    let vivo = true
    const t = setTimeout(() => validar(pid, ini, fim, true).then(r => vivo && setV(r)).catch(e => vivo && setErro(e.message)), 250)
    return () => { vivo = false; clearTimeout(t) }
  }, [pid, ini, fim])

  const lancar = async () => {
    setBusy(true); setErro('')
    try { await lancarFerias(pid, ini, fim, obs); setIni(''); setFim(''); setObs(''); await recarregar() } catch (e) { setErro(e.message) } finally { setBusy(false) }
  }
  if (!elegiveis.length) return <div className={styles.vazio}>Sem períodos para lançar (verifique a data de admissão).</div>
  return (
    <div className={styles.card}>
      <div className={styles.cardNome}>Lançar férias (pelo DP)</div>
      <div className={styles.formLinha}>
        <label>Período<select value={pid} onChange={e => setPid(e.target.value)}>{elegiveis.map(p => <option key={p.id} value={p.id}>Nº {p.numero} ({fmt(p.inicio_aquisitivo)}–{fmt(p.fim_aquisitivo)}) · saldo {p.saldo}d</option>)}</select></label>
        <label>Início<input type="date" value={ini} onChange={e => setIni(e.target.value)} /></label>
        <label>Fim<input type="date" value={fim} min={ini} onChange={e => setFim(e.target.value)} /></label>
        <label style={{ flex: 1, minWidth: 160 }}>Observação<input value={obs} onChange={e => setObs(e.target.value)} placeholder="opcional" /></label>
      </div>
      {v && <div className={styles.msgs}>
        {v.erros.map((e, i) => <div key={i} className={styles.msgErro}>⛔ {e}</div>)}
        {v.avisos.map((e, i) => <div key={i} className={styles.msgAviso}>⚠️ {e}</div>)}
        {!v.erros.length && !v.avisos.length && <div className={styles.msgOk}>✓ {v.dias} dias, dentro das regras.</div>}
      </div>}
      {erro && <div className={styles.msgErro}>{erro}</div>}
      <div><button className={styles.btnPrim} disabled={busy || !v || v.erros.length > 0} onClick={lancar}>{v?.avisos.length ? 'Registrar mesmo assim' : 'Lançar férias'}</button></div>
    </div>
  )
}

function Folgas({ colab, folgas, nomeDP, recarregar, agir }) {
  const [f, setF] = useState({ tipo: 'compensacao', inicio: '', fim: '', motivo: '' })
  const [erro, setErro] = useState('')
  const [busy, setBusy] = useState(false)
  const salvar = async () => {
    setBusy(true); setErro('')
    try { await lancarFolgaDP({ colaborador: colab, inicio: f.inicio, fim: f.fim || f.inicio, tipo: f.tipo, motivo: f.motivo, nomeDP }); setF({ tipo: 'compensacao', inicio: '', fim: '', motivo: '' }); await recarregar() } catch (e) { setErro(e.message) } finally { setBusy(false) }
  }
  return (
    <>
      <div className={styles.card}>
        <div className={styles.cardNome}>Registrar folga (já aprovada)</div>
        <div className={styles.formLinha}>
          <label>Tipo<select value={f.tipo} onChange={e => setF({ ...f, tipo: e.target.value })}>{Object.entries(TIPOS_FOLGA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>De<input type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} /></label>
          <label>Até<input type="date" min={f.inicio} value={f.fim} onChange={e => setF({ ...f, fim: e.target.value })} /></label>
          <label style={{ flex: 1, minWidth: 160 }}>Motivo<input value={f.motivo} onChange={e => setF({ ...f, motivo: e.target.value })} /></label>
          <button className={styles.btnPrim} disabled={busy || !f.inicio} onClick={salvar}>Registrar</button>
        </div>
        {erro && <div className={styles.msgErro}>{erro}</div>}
      </div>
      {folgas.length === 0 && <div className={styles.vazio}>Nenhuma folga registrada.</div>}
      {folgas.map(g => (
        <div key={g.id} className={styles.cargaRow}>
          <span>{TIPOS_FOLGA[g.tipo]} · {fmt(g.data_inicio)}{g.dias > 1 ? ` → ${fmt(g.data_fim)}` : ''} <small>({g.dias}d){g.motivo ? ` · ${g.motivo}` : ''}</small></span>
          <span>
            <span className={`${styles.badge} ${styles['b_' + STATUS_SOL[g.status].cor]}`}>{STATUS_SOL[g.status].label}</span>{' '}
            {['aprovada', 'recusada'].includes(g.status) && g.origem === 'colaborador' && <button className={styles.linkBtn} onClick={() => window.confirm('Voltar esta folga para "Pendente"?') && agir(() => desfazerDecisaoFolga(g.id))}>desfazer</button>}{' '}
            {['aprovada', 'pendente'].includes(g.status) && <button className={styles.linkBtn} onClick={() => window.confirm('Cancelar esta folga?') && agir(() => cancelarFolga(g.id))}>cancelar</button>}
          </span>
        </div>
      ))}
    </>
  )
}

function detalheAuditoria(r) {
  const x = r.depois || r.antes || {}
  const ini = r.antes?.data_inicio, fim = r.antes?.data_fim
  if (!x.data_inicio) return ''
  const novo = `${fmt(x.data_inicio)} → ${fmt(x.data_fim)}`
  return r.antes && r.depois && (ini !== x.data_inicio || fim !== x.data_fim) ? `${fmt(ini)} → ${fmt(fim)}  ➜  ${novo}` : novo
}

function Registro({ colabId, dados }) {
  const [aberto, setAberto] = useState(false)
  const [itens, setItens] = useState(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (!aberto) return
    let vivo = true
    carregarAuditoria(colabId).then(r => vivo && setItens(r)).catch(e => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [aberto, colabId, dados])
  return (
    <>
      <h3 className={styles.titulo} style={{ fontSize: 15, marginTop: 20 }}>Registro de alterações</h3>
      {!aberto && <button className={styles.btnSm} onClick={() => setAberto(true)}>Mostrar quem alterou o quê</button>}
      {aberto && (
        <div className={styles.card}>
          {erro && <div className={styles.msgErro}>{erro}</div>}
          {!itens && !erro && <div className={styles.cardSub}>Carregando…</div>}
          {itens?.length === 0 && <div className={styles.cardSub}>Nenhuma alteração registrada ainda (o registro começa quando o módulo é atualizado).</div>}
          {itens?.map(r => (
            <div key={r.id} className={styles.cargaRow} style={{ padding: '6px 0' }}>
              <span>{r.acao}{detalheAuditoria(r) && <small> · {detalheAuditoria(r)}</small>}</span>
              <small>{r.por || '—'} · {new Date(r.em).toLocaleString('pt-BR')}</small>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

export default function FeriasColaborador() {
  const { id } = useParams()
  const { dados, recarregar, perfil } = useOutletContext()
  const [erroAcao, setErroAcao] = useState('')
  const agir = async fn => { setErroAcao(''); try { await fn(); await recarregar() } catch (e) { setErroAcao(e.message) } }
  const colab = dados.colaboradores.find(c => c.id === id)
  if (!colab) return <div className={styles.estado}>Colaborador não encontrado (ou desligado). <Link to="/dp/ferias/controle">Voltar</Link></div>
  const periodos = dados.periodos.filter(p => p.colaborador_id === id).sort((a, b) => b.numero - a.numero)
  const gozos = dados.gozos.filter(g => g.colaborador_id === id)
  const semPeriodo = gozos.filter(g => !g.periodo_id)
  const solicitacoes = dados.solicitacoes.filter(s => s.colaborador_id === id)
  const folgas = dados.folgas.filter(g => g.colaborador_id === id)
  const link = dados.links.find(l => l.colaborador_id === id)
  const historico = periodos.filter(p => p.situacao === 'historico')
  const visiveis = periodos.filter(p => p.situacao !== 'historico')

  return (
    <>
      <Link to="/dp/ferias/controle" className={styles.voltar}>← Controle</Link>
      <div className={styles.procHead}>
        <div><h2>{colab.nome}</h2><div className={styles.sub}>{colab.departamento || 'Sem departamento'} · admissão {fmt(colab.data_admissao) || 'não informada'} · <Link className={styles.nomeLink} to={`/colaboradores/${colab.id}`}>abrir ficha</Link></div></div>
      </div>
      {!colab.data_admissao && <div className={styles.msgAviso} style={{ marginBottom: 12 }}>Sem data de admissão não há como calcular períodos. Preencha na ficha do colaborador.</div>}
      <CardLink colab={colab} link={link} recarregar={recarregar} />

      <h3 className={styles.titulo} style={{ fontSize: 15 }}>Períodos aquisitivos</h3>
      {visiveis.length === 0 && <div className={styles.vazio}>Ainda não há período aquisitivo iniciado.</div>}
      {visiveis.map(p => <LinhaPeriodo key={p.id + p.saldo + p.faltas_injustificadas} p={p} gozos={gozos.filter(g => g.periodo_id === p.id)} recarregar={recarregar} />)}
      {historico.length > 0 && <div className={styles.nota}>{historico.length} período(s) anterior(es) à implantação marcados como histórico (sem alerta).</div>}
      {semPeriodo.length > 0 && (
        <div className={styles.msgAviso} style={{ margin: '10px 0' }}>
          {semPeriodo.length} gozo(s) sem período vinculado (começam antes de qualquer período completar): {semPeriodo.map(g => `${fmt(g.data_inicio)}–${fmt(g.data_fim)}`).join(', ')}. Confira a data de admissão.
        </div>
      )}

      <LancarFerias periodos={visiveis} recarregar={recarregar} />

      <h3 className={styles.titulo} style={{ fontSize: 15, marginTop: 20 }}>Solicitações de férias</h3>
      {solicitacoes.length === 0 && <div className={styles.vazio}>Nenhuma solicitação.</div>}
      {solicitacoes.map(s => (
        <div key={s.id} className={styles.cargaRow}>
          <span>{fmt(s.data_inicio)} → {fmt(s.data_fim)} <small>({s.dias}d){s.motivo_recusa ? ` · recusa: ${s.motivo_recusa}` : ''}</small></span>
          <span>
            <span className={`${styles.badge} ${styles['b_' + STATUS_SOL[s.status].cor]}`}>{STATUS_SOL[s.status].label}</span>{' '}
            {['aprovada', 'recusada'].includes(s.status) && (
              <button className={styles.linkBtn} onClick={() => window.confirm(s.status === 'aprovada'
                ? 'Desfazer a aprovação? As férias saem do histórico e o pedido volta para "Pendente".'
                : 'Desfazer a recusa? O pedido volta para "Pendente".') && agir(() => desfazerDecisaoFerias(s.id))}>desfazer</button>
            )}
          </span>
        </div>
      ))}
      {erroAcao && <div className={styles.msgErro}>{erroAcao}</div>}

      <h3 className={styles.titulo} style={{ fontSize: 15, marginTop: 20 }}>Folgas</h3>
      <Folgas colab={colab} folgas={folgas} nomeDP={perfil?.nome} recarregar={recarregar} agir={agir} />

      <Registro colabId={id} dados={dados} />
    </>
  )
}