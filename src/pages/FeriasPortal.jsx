// src/pages/FeriasPortal.jsx — portal público do colaborador (/ferias/:token). Sem login: o token é a credencial.
// Todo acesso a dados passa por funções RPC (security definer) que validam o token; o papel anon não lê nenhuma tabela.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { parseISO, toISO, fmtData } from '../lib/feriasService'
import styles from './FeriasPortal.module.css'

const fmt = s => fmtData(parseISO(s))
const somar = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d) }
const SIT = { vencida: ['Vencida', 'red'], vencendo: ['Vencendo', 'amber'], disponivel: ['Disponível', 'blue'], em_aquisicao: ['Em aquisição', 'gray'], quitado: ['Quitado', 'green'] }
const ST = { pendente: ['Aguardando DP', 'amber'], aprovada: ['Aprovada', 'green'], recusada: ['Recusada', 'red'], cancelada: ['Cancelada', 'gray'] }
const TIPOS_FOLGA = { compensacao: 'Compensação de horas', banco_horas: 'Banco de horas', aniversario: 'Aniversário', outro: 'Outro' }

async function chamar(nome, args) {
  const { data, error } = await supabase.rpc(nome, args)
  if (error) throw new Error(error.message)
  return data
}

function PedidoFerias({ token, periodo, dados, onFeito, onFechar }) {
  const hoje = dados.hoje
  const minimo = useMemo(() => {
    const m = somar(hoje, dados.config.antecedencia_min_dias)
    return m > somar(periodo.fim_aquisitivo, 1) ? m : somar(periodo.fim_aquisitivo, 1)
  }, [hoje, dados.config, periodo])
  const podeVender = periodo.dias_direito === 30 && periodo.dias_abono === 0 && periodo.dias_gozados === 0 && periodo.dias_pendentes === 0
  const [ini, setIni] = useState('')
  const [dias, setDias] = useState(Math.min(30, periodo.saldo))
  const [abono, setAbono] = useState(false)
  const [obs, setObs] = useState('')
  const [v, setV] = useState(null)
  const [erro, setErro] = useState('')
  const [busy, setBusy] = useState(false)
  const maxDias = abono ? periodo.saldo - 10 : periodo.saldo
  const fim = ini && dias > 0 ? somar(ini, dias - 1) : ''
  const sugestoes = [...new Set([30, 20, 15, 14, 10, 5, periodo.saldo])].filter(n => n >= 5 && n <= maxDias).sort((a, b) => b - a)

  useEffect(() => { if (dias > maxDias) setDias(Math.max(maxDias, 0)) }, [maxDias]) // eslint-disable-line
  useEffect(() => {
    setV(null); setErro('')
    if (!ini || !fim || dias < 1) return
    let vivo = true
    const t = setTimeout(() => chamar('ferias_portal_validar', { p_token: token, p_periodo: periodo.id, p_inicio: ini, p_fim: fim })
      .then(r => vivo && setV(r)).catch(e => vivo && setErro(e.message)), 300)
    return () => { vivo = false; clearTimeout(t) }
  }, [ini, fim, dias, token, periodo.id])

  const enviar = async () => {
    setBusy(true); setErro('')
    try {
      await chamar('ferias_portal_solicitar', { p_token: token, p_periodo: periodo.id, p_inicio: ini, p_fim: fim, p_vender_abono: abono, p_obs: obs })
      await onFeito()
    } catch (e) { setErro(e.message) } finally { setBusy(false) }
  }
  const sobra = periodo.saldo - dias - (abono ? 10 : 0)

  return (
    <div className={styles.form}>
      <label>Primeiro dia de férias
        <input type="date" value={ini} min={minimo} onChange={e => setIni(e.target.value)} />
        <span className={styles.sub}>A partir de {fmt(minimo)}. Deve ser dia útil e não pode ser nos 2 dias antes de feriado ou domingo.</span>
      </label>
      <label>Quantos dias?
        <input type="number" inputMode="numeric" min="5" max={maxDias} value={dias} onChange={e => setDias(Number(e.target.value))} />
      </label>
      <div className={styles.chips}>{sugestoes.map(n => <button type="button" key={n} className={`${styles.chip} ${dias === n ? styles.chipOn : ''}`} onClick={() => setDias(n)}>{n} dias</button>)}</div>
      {podeVender && (
        <label className={styles.check}><input type="checkbox" checked={abono} onChange={e => setAbono(e.target.checked)} />
          <span>Quero vender 10 dias (abono pecuniário). O DP decide se aprova.</span></label>
      )}
      {ini && dias > 0 && <div className={styles.resumo}>{fmt(ini)} → {fmt(fim)} · {dias} dias{sobra > 0 ? ` · sobram ${sobra} dia(s) para outro período` : ''}</div>}
      <label>Observação (opcional)<textarea rows={2} value={obs} onChange={e => setObs(e.target.value)} placeholder="Ex.: prefiro emendar com o feriado…" /></label>
      {v?.erros.map((e, i) => <div key={i} className={`${styles.msg} ${styles.mErro}`}>{e}</div>)}
      {v?.avisos.map((e, i) => <div key={i} className={`${styles.msg} ${styles.mAviso}`}>{e}</div>)}
      {erro && <div className={`${styles.msg} ${styles.mErro}`}>{erro}</div>}
      <button className={styles.btn} disabled={busy || !v || v.erros.length > 0} onClick={enviar}>{busy ? 'Enviando…' : 'Enviar solicitação'}</button>
      <button className={`${styles.btn} ${styles.btnSec}`} onClick={onFechar}>Cancelar</button>
    </div>
  )
}

function PedidoFolga({ token, hoje, onFeito, onFechar }) {
  const [f, setF] = useState({ tipo: 'compensacao', ini: '', fim: '', motivo: '' })
  const [erro, setErro] = useState('')
  const [busy, setBusy] = useState(false)
  const enviar = async () => {
    setBusy(true); setErro('')
    try { await chamar('folga_portal_solicitar', { p_token: token, p_tipo: f.tipo, p_inicio: f.ini, p_fim: f.fim || f.ini, p_motivo: f.motivo }); await onFeito() }
    catch (e) { setErro(e.message) } finally { setBusy(false) }
  }
  return (
    <div className={styles.form}>
      <label>Tipo<select value={f.tipo} onChange={e => setF({ ...f, tipo: e.target.value })}>{Object.entries(TIPOS_FOLGA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label>Dia (ou primeiro dia)<input type="date" min={hoje} value={f.ini} onChange={e => setF({ ...f, ini: e.target.value, fim: f.fim && f.fim < e.target.value ? '' : f.fim })} /></label>
      <label>Último dia (se for mais de um)<input type="date" min={f.ini || hoje} value={f.fim} onChange={e => setF({ ...f, fim: e.target.value })} /></label>
      <label>Motivo<textarea rows={2} value={f.motivo} onChange={e => setF({ ...f, motivo: e.target.value })} placeholder="Ex.: compensar horas do fechamento de outubro" /></label>
      {erro && <div className={`${styles.msg} ${styles.mErro}`}>{erro}</div>}
      <button className={styles.btn} disabled={busy || !f.ini} onClick={enviar}>{busy ? 'Enviando…' : 'Enviar pedido de folga'}</button>
      <button className={`${styles.btn} ${styles.btnSec}`} onClick={onFechar}>Cancelar</button>
    </div>
  )
}

export default function FeriasPortal() {
  const { token } = useParams()
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState('')
  const [aberto, setAberto] = useState(null) // id do período em solicitação | 'folga'
  const [aviso, setAviso] = useState('')

  const carregar = useCallback(async () => {
    try { setDados(await chamar('ferias_portal_dados', { p_token: token })); setErro('') }
    catch (e) { setErro(e.message) }
  }, [token])
  useEffect(() => { carregar() }, [carregar])

  const feito = msg => async () => { setAberto(null); setAviso(msg); await carregar(); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const cancelar = async (fn, id) => {
    if (!window.confirm('Cancelar este pedido?')) return
    try { await chamar(fn, { p_token: token, p_id: id }); setAviso('Pedido cancelado.'); await carregar() } catch (e) { setAviso(e.message) }
  }

  if (erro && !dados) return <div className={styles.root}><div className={styles.centro}><h1>Link indisponível</h1><p>{erro}</p></div></div>
  if (!dados) return <div className={styles.root}><div className={styles.centro}><p>Carregando…</p></div></div>

  const abertos = dados.periodos.filter(p => p.situacao !== 'quitado')
  const quitados = dados.periodos.filter(p => p.situacao === 'quitado')
  const primeiro = (dados.colaborador.nome || '').split(' ')[0]

  return (
    <div className={styles.root}>
      <header className={styles.topo}><div className={styles.topoIn}>
        <div className={styles.marca}>Soma Prime · Departamento Pessoal</div>
        <h1>Olá, {primeiro}!</h1>
        <p>Aqui você vê seu saldo de férias e pede o período que prefere. O DP analisa e responde.</p>
      </div></header>

      <main className={styles.corpo}>
        {aviso && <div className={`${styles.msg} ${styles.mOk}`}>{aviso}</div>}

        <div className={styles.sec}>Suas férias</div>
        {abertos.length === 0 && <div className={styles.card}><div className={styles.vazio}>Nenhum período de férias iniciado ainda. {dados.colaborador.data_admissao ? `Você completa o primeiro ano em ${fmt(somar(dados.colaborador.data_admissao, 365))}.` : 'Fale com o DP para conferir sua data de admissão.'}</div></div>}
        {abertos.map(p => {
          const [lbl, cor] = SIT[p.situacao] || [p.situacao, 'gray']
          const total = Math.max(p.dias_direito - p.dias_abono, 1)
          const pode = p.saldo > 0 && p.situacao !== 'em_aquisicao'
          const temPend = dados.solicitacoes.some(s => s.status === 'pendente' && s.periodo_numero === p.numero)
          return (
            <div className={styles.card} key={p.id}>
              <div className={styles.linha}>
                <div><h2>Período {fmt(p.inicio_aquisitivo)} a {fmt(p.fim_aquisitivo)}</h2>
                  <div className={styles.sub}>{p.situacao === 'em_aquisicao' ? `Você completa este período em ${fmt(somar(p.fim_aquisitivo, 1))}.` : `Prazo para tirar: até ${fmt(p.limite_concessivo)}`}</div></div>
                <span className={`${styles.badge} ${styles['b_' + cor]}`}>{lbl}</span>
              </div>
              {p.situacao !== 'em_aquisicao' && <>
                <div className={styles.linha} style={{ alignItems: 'flex-end' }}>
                  <div><div className={styles.big}>{Math.max(p.saldo, 0)}</div><div className={styles.sub}>dias disponíveis</div></div>
                  <div className={styles.bigL}>{p.dias_gozados} tirados{p.dias_pendentes ? ` · ${p.dias_pendentes} em análise` : ''}{p.dias_abono ? ` · ${p.dias_abono} vendidos` : ''}<br />de {total} dias</div>
                </div>
                <div className={styles.barra}><i className={styles.bGoz} style={{ width: `${(p.dias_gozados / total) * 100}%` }} /><i className={styles.bPen} style={{ width: `${(p.dias_pendentes / total) * 100}%` }} /></div>
              </>}
              {p.gozos.map((g, i) => <div key={i} className={styles.gozo}>🏖️ {fmt(g.inicio)} → {fmt(g.fim)} ({g.dias} dias)</div>)}
              {p.situacao === 'vencida' && <div className={`${styles.msg} ${styles.mErro}`}>O prazo deste período já passou. Procure o DP para regularizar o quanto antes.</div>}
              {aberto === p.id
                ? <PedidoFerias token={token} periodo={p} dados={dados} onFeito={feito('Pedido enviado! O DP vai analisar e você verá a resposta aqui.')} onFechar={() => setAberto(null)} />
                : pode && <button className={styles.btn} onClick={() => { setAviso(''); setAberto(p.id) }}>{temPend ? 'Pedir outro período de gozo' : 'Solicitar férias'}</button>}
            </div>
          )
        })}

        <div className={styles.sec}>Meus pedidos de férias</div>
        <div className={styles.card}>
          {dados.solicitacoes.length === 0 && <div className={styles.vazio}>Você ainda não fez pedidos.</div>}
          {dados.solicitacoes.map(s => { const [l, c] = ST[s.status]; return (
            <div key={s.id} className={styles.linha} style={{ borderBottom: '1px solid var(--bd)', paddingBottom: 8 }}>
              <div><div style={{ fontWeight: 600, fontSize: 14 }}>{fmt(s.data_inicio)} → {fmt(s.data_fim)} <span className={styles.sub}>({s.dias} dias)</span></div>
                {s.vender_abono && <div className={styles.sub}>Com venda de 10 dias</div>}
                {s.motivo_recusa && <div className={styles.sub}>Motivo: {s.motivo_recusa}</div>}
                {s.status === 'pendente' && <button className={styles.btnTxt} onClick={() => cancelar('ferias_portal_cancelar', s.id)}>Cancelar pedido</button>}</div>
              <span className={`${styles.badge} ${styles['b_' + c]}`}>{l}</span>
            </div>) })}
        </div>

        <div className={styles.sec}>Folgas</div>
        <div className={styles.card}>
          {aberto === 'folga'
            ? <PedidoFolga token={token} hoje={dados.hoje} onFeito={feito('Pedido de folga enviado!')} onFechar={() => setAberto(null)} />
            : <button className={`${styles.btn} ${styles.btnSec}`} onClick={() => { setAviso(''); setAberto('folga') }}>Pedir uma folga</button>}
          {dados.folgas.map(g => { const [l, c] = ST[g.status]; return (
            <div key={g.id} className={styles.linha} style={{ borderTop: '1px solid var(--bd)', paddingTop: 8 }}>
              <div><div style={{ fontWeight: 600, fontSize: 14 }}>{fmt(g.data_inicio)}{g.dias > 1 ? ` → ${fmt(g.data_fim)}` : ''} <span className={styles.sub}>· {TIPOS_FOLGA[g.tipo] || 'Falta abonada'}</span></div>
                {g.motivo_recusa && <div className={styles.sub}>Motivo: {g.motivo_recusa}</div>}
                {g.status === 'pendente' && g.origem === 'colaborador' && <button className={styles.btnTxt} onClick={() => cancelar('folga_portal_cancelar', g.id)}>Cancelar pedido</button>}</div>
              <span className={`${styles.badge} ${styles['b_' + c]}`}>{l}</span>
            </div>) })}
        </div>

        {quitados.length > 0 && <>
          <div className={styles.sec}>Períodos anteriores</div>
          <div className={styles.card}>{quitados.map(p => <div key={p.id} className={styles.gozo}>✓ {fmt(p.inicio_aquisitivo)} a {fmt(p.fim_aquisitivo)} — tudo tirado</div>)}</div>
        </>}
        <div className={styles.rodape}>Este link é pessoal. Não compartilhe. Dúvidas? Fale com o DP.</div>
      </main>
    </div>
  )
}
