// src/pages/dp/ferias/FeriasSolicitacoes.jsx — aprovar/recusar pedidos de férias e folgas
import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { fmt, hojeISO, validar, decidirFerias, decidirFolga, desfazerDecisaoFerias, desfazerDecisaoFolga, TIPOS_FOLGA, STATUS_SOL } from '../../../lib/feriasService'
import styles from './Ferias.module.css'

function Mensagens({ v }) {
  if (!v) return <div className={styles.cardSub}>Validando…</div>
  return (
    <div className={styles.msgs}>
      {v.erros.map((e, i) => <div key={'e' + i} className={styles.msgErro}>⛔ {e}</div>)}
      {v.avisos.map((e, i) => <div key={'a' + i} className={styles.msgAviso}>⚠️ {e}</div>)}
      {!v.erros.length && !v.avisos.length && <div className={styles.msgOk}>✓ Dentro das regras da CLT (saldo restante após aprovar: {v.saldo - v.dias} dia(s)).</div>}
    </div>
  )
}

function Confirma({ texto, rotulo, onSim, onVoltar, busy, ok }) {
  return (
    <div className={styles.msgs}>
      <div className={styles.msgAviso}>{texto}</div>
      <div className={styles.acoes} style={{ justifyContent: 'flex-start' }}>
        <button className={`${styles.btnSm} ${ok ? styles.btnOk : styles.btnNo}`} disabled={busy} onClick={onSim}>{rotulo}</button>
        <button className={styles.btnSm} disabled={busy} onClick={onVoltar}>Voltar</button>
      </div>
    </div>
  )
}

function CardFerias({ s, periodo, onFeito }) {
  const [v, setV] = useState(null)
  const [recusando, setRecusando] = useState(false)
  const [confirmar, setConfirmar] = useState(null) // 'aprovar' | 'desfazer'
  const [motivo, setMotivo] = useState('')
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const pendente = s.status === 'pendente'
  const decidida = s.status === 'aprovada' || s.status === 'recusada'

  useEffect(() => {
    if (!pendente) return
    let vivo = true
    validar(s.periodo_id, s.data_inicio, s.data_fim, true, s.id).then(r => vivo && setV(r)).catch(e => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [s.id, s.periodo_id, s.data_inicio, s.data_fim, pendente])

  const executar = async fn => {
    setBusy(true); setErro('')
    try { await fn(); setConfirmar(null); await onFeito() } catch (e) { setErro(e.message) } finally { setBusy(false) }
  }
  const decidir = aprovar => executar(() => decidirFerias(s.id, aprovar, motivo))
  const desfazer = () => executar(() => desfazerDecisaoFerias(s.id))
  const comAviso = v && v.avisos.length > 0
  const jaComecou = s.status === 'aprovada' && s.data_inicio <= hojeISO()
  const textoDesfazer = s.status === 'aprovada'
    ? `As férias de ${fmt(s.data_inicio)} a ${fmt(s.data_fim)} saem do histórico e a solicitação volta para "Pendente"${s.vender_abono ? ' (a venda de 10 dias também é desfeita)' : ''}.${jaComecou ? ' Atenção: esse período já começou.' : ''}`
    : 'A solicitação volta para "Pendente" e o motivo da recusa é apagado.'

  return (
    <div className={styles.card}>
      <div className={styles.cardTopo}>
        <div>
          <div className={styles.cardNome}>{s.colaborador_nome}</div>
          <div className={styles.cardSub}>Período aquisitivo nº {periodo?.numero} ({fmt(periodo?.inicio_aquisitivo)} a {fmt(periodo?.fim_aquisitivo)}) · limite p/ gozo {fmt(periodo?.limite_concessivo)} · saldo {periodo?.saldo ?? '—'}d</div>
        </div>
        <span className={`${styles.badge} ${styles['b_' + STATUS_SOL[s.status].cor]}`}>{STATUS_SOL[s.status].label}</span>
      </div>
      <div className={styles.periodoBig}>{fmt(s.data_inicio)} → {fmt(s.data_fim)} <span className={styles.cardSub}>({s.dias} dias{s.vender_abono ? ' · quer vender 10 dias (abono)' : ''})</span></div>
      {s.observacao && <div className={styles.cardSub}>“{s.observacao}”</div>}
      {s.motivo_recusa && <div className={styles.cardSub}>Motivo da recusa: {s.motivo_recusa}</div>}
      {pendente && <Mensagens v={v} />}
      {erro && <div className={styles.msgErro}>{erro}</div>}

      {pendente && !recusando && !confirmar && (
        <div className={styles.acoes} style={{ justifyContent: 'flex-start' }}>
          <button className={`${styles.btnSm} ${styles.btnOk}`} disabled={busy || !v || v.erros.length > 0} onClick={() => setConfirmar('aprovar')}>{comAviso ? 'Aprovar mesmo assim' : 'Aprovar'}</button>
          <button className={`${styles.btnSm} ${styles.btnNo}`} disabled={busy} onClick={() => setRecusando(true)}>Recusar…</button>
        </div>
      )}
      {pendente && confirmar === 'aprovar' && (
        <Confirma ok busy={busy} rotulo="Sim, aprovar" onSim={() => decidir(true)} onVoltar={() => setConfirmar(null)}
          texto={`Aprovar as férias de ${s.colaborador_nome} de ${fmt(s.data_inicio)} a ${fmt(s.data_fim)} (${s.dias} dias)? Elas entram no histórico e no calendário. Dá para desfazer depois.`} />
      )}
      {pendente && recusando && (
        <div className={styles.msgs}>
          <textarea className={styles.txt} placeholder="Motivo (o colaborador verá no link dele) — ex.: período de fechamento, sugira após 15/12" value={motivo} onChange={e => setMotivo(e.target.value)} />
          <div className={styles.acoes} style={{ justifyContent: 'flex-start' }}>
            <button className={`${styles.btnSm} ${styles.btnNo}`} disabled={busy || !motivo.trim()} onClick={() => decidir(false)}>Confirmar recusa</button>
            <button className={styles.btnSm} onClick={() => setRecusando(false)}>Voltar</button>
          </div>
        </div>
      )}

      {decidida && s.decidido_por && <div className={styles.cardSub}>Decidido por {s.decidido_por} em {new Date(s.decidido_em).toLocaleDateString('pt-BR')}</div>}
      {decidida && confirmar !== 'desfazer' && (
        <div className={styles.acoes} style={{ justifyContent: 'flex-start' }}>
          <button className={styles.btnSm} disabled={busy} onClick={() => setConfirmar('desfazer')}>↩ Desfazer decisão</button>
        </div>
      )}
      {decidida && confirmar === 'desfazer' && <Confirma busy={busy} rotulo="Sim, desfazer" texto={textoDesfazer} onSim={desfazer} onVoltar={() => setConfirmar(null)} />}
    </div>
  )
}

function CardFolga({ g, onFeito }) {
  const [recusando, setRecusando] = useState(false)
  const [confirmar, setConfirmar] = useState(null) // 'aprovar' | 'desfazer'
  const [motivo, setMotivo] = useState('')
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const pendente = g.status === 'pendente'
  const podeDesfazer = (g.status === 'aprovada' || g.status === 'recusada') && g.origem === 'colaborador'
  const executar = async fn => {
    setBusy(true); setErro('')
    try { await fn(); setConfirmar(null); await onFeito() } catch (e) { setErro(e.message) } finally { setBusy(false) }
  }
  return (
    <div className={styles.card}>
      <div className={styles.cardTopo}>
        <div><div className={styles.cardNome}>{g.colaborador_nome}</div><div className={styles.cardSub}>{TIPOS_FOLGA[g.tipo]} · {g.origem === 'dp' ? 'lançada pelo DP' : 'pedida pelo colaborador'}</div></div>
        <span className={`${styles.badge} ${styles['b_' + STATUS_SOL[g.status].cor]}`}>{STATUS_SOL[g.status].label}</span>
      </div>
      <div className={styles.periodoBig}>{fmt(g.data_inicio)}{g.dias > 1 && <> → {fmt(g.data_fim)}</>} <span className={styles.cardSub}>({g.dias} dia{g.dias > 1 ? 's' : ''})</span></div>
      {g.motivo && <div className={styles.cardSub}>“{g.motivo}”</div>}
      {g.motivo_recusa && <div className={styles.cardSub}>Motivo da recusa: {g.motivo_recusa}</div>}
      {erro && <div className={styles.msgErro}>{erro}</div>}

      {pendente && !recusando && !confirmar && (
        <div className={styles.acoes} style={{ justifyContent: 'flex-start' }}>
          <button className={`${styles.btnSm} ${styles.btnOk}`} disabled={busy} onClick={() => setConfirmar('aprovar')}>Aprovar</button>
          <button className={`${styles.btnSm} ${styles.btnNo}`} disabled={busy} onClick={() => setRecusando(true)}>Recusar…</button>
        </div>
      )}
      {pendente && confirmar === 'aprovar' && (
        <Confirma ok busy={busy} rotulo="Sim, aprovar" onSim={() => executar(() => decidirFolga(g.id, true))} onVoltar={() => setConfirmar(null)}
          texto={`Aprovar a folga de ${g.colaborador_nome} em ${fmt(g.data_inicio)}${g.dias > 1 ? ' a ' + fmt(g.data_fim) : ''}? Dá para desfazer depois.`} />
      )}
      {pendente && recusando && (
        <div className={styles.msgs}>
          <textarea className={styles.txt} placeholder="Motivo da recusa" value={motivo} onChange={e => setMotivo(e.target.value)} />
          <div className={styles.acoes} style={{ justifyContent: 'flex-start' }}>
            <button className={`${styles.btnSm} ${styles.btnNo}`} disabled={busy || !motivo.trim()} onClick={() => executar(() => decidirFolga(g.id, false, motivo))}>Confirmar recusa</button>
            <button className={styles.btnSm} onClick={() => setRecusando(false)}>Voltar</button>
          </div>
        </div>
      )}

      {podeDesfazer && confirmar !== 'desfazer' && (
        <div className={styles.acoes} style={{ justifyContent: 'flex-start' }}>
          <button className={styles.btnSm} disabled={busy} onClick={() => setConfirmar('desfazer')}>↩ Desfazer decisão</button>
        </div>
      )}
      {podeDesfazer && confirmar === 'desfazer' && (
        <Confirma busy={busy} rotulo="Sim, desfazer" onSim={() => executar(() => desfazerDecisaoFolga(g.id))} onVoltar={() => setConfirmar(null)}
          texto='A folga volta para "Pendente" e o motivo da recusa, se houver, é apagado.' />
      )}
    </div>
  )
}

export default function FeriasSolicitacoes() {
  const { dados, kpis, recarregar } = useOutletContext()
  const [aba, setAba] = useState('ferias')
  const [status, setStatus] = useState('pendente')
  const periodos = new Map(dados.periodos.map(p => [p.id, p]))
  const lista = (aba === 'ferias' ? dados.solicitacoes : dados.folgas.filter(f => f.origem === 'colaborador' || f.status === 'pendente'))
    .filter(x => status === 'todas' || x.status === status)
    .sort((a, b) => (status === 'pendente' ? a.data_inicio.localeCompare(b.data_inicio) : b.created_at.localeCompare(a.created_at)))
  return (
    <>
      <div className={styles.chips}>
        <button className={`${styles.chip} ${aba === 'ferias' ? styles.chipOn : ''}`} onClick={() => setAba('ferias')}>Férias ({kpis.pendentesFerias})</button>
        <button className={`${styles.chip} ${aba === 'folgas' ? styles.chipOn : ''}`} onClick={() => setAba('folgas')}>Folgas ({kpis.pendentesFolgas})</button>
        <span style={{ flex: 1 }} />
        {['pendente', 'aprovada', 'recusada', 'cancelada', 'todas'].map(s => (
          <button key={s} className={`${styles.chip} ${status === s ? styles.chipOn : ''}`} onClick={() => setStatus(s)}>{s === 'todas' ? 'Todas' : STATUS_SOL[s].label}</button>
        ))}
      </div>
      {lista.length === 0 && <div className={styles.vazio}>Nada por aqui.</div>}
      {lista.map(x => aba === 'ferias'
        ? <CardFerias key={x.id} s={x} periodo={periodos.get(x.periodo_id)} onFeito={recarregar} />
        : <CardFolga key={x.id} g={x} onFeito={recarregar} />)}
    </>
  )
}