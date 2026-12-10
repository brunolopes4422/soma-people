// src/pages/dp/ferias/FeriasRegras.jsx — parâmetros, feriados e regras aplicadas
import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { fmt, salvarConfig, salvarFeriado, removerFeriado } from '../../../lib/feriasService'
import styles from './Ferias.module.css'

const REGRAS = [
  ['Período aquisitivo', '12 meses a partir da admissão; o período concessivo (prazo para gozar) são os 12 meses seguintes (CLT, art. 130 e 134).'],
  ['Dias de direito', 'Conforme faltas injustificadas no período aquisitivo: até 5 → 30 dias; 6 a 14 → 24; 15 a 23 → 18; 24 a 32 → 12; mais de 32 → perde o direito (art. 130).'],
  ['Fracionamento', 'Até 3 períodos; um deles com no mínimo 14 dias corridos e os demais com no mínimo 5 (art. 134, §1º). Não pode sobrar saldo menor que 5 dias.'],
  ['Início das férias', 'Não pode começar nos 2 dias que antecedem feriado ou dia de repouso semanal; o sistema exige dia útil de início (art. 134, §3º).'],
  ['Antecedência', 'O colaborador deve ser avisado com ao menos 30 dias (art. 135). No link do colaborador é bloqueio; no lançamento do DP é só aviso.'],
  ['Venda de férias (abono)', 'Até 1/3 (10 dias), por opção do colaborador; o DP decide ao aprovar (art. 143). Os dias vendidos saem do saldo para gozo.'],
  ['Vencimento', 'Passou do limite com saldo → “vencida” (risco de pagamento em dobro, art. 137). Termina em até N dias (parâmetro abaixo) → “vencendo”.'],
  ['Pagamento', 'Deve ocorrer até 2 dias antes do início (art. 145). O sistema não controla pagamentos.'],
]

export default function FeriasRegras() {
  const { dados, recarregar } = useOutletContext()
  const c = dados.config
  const [f, setF] = useState({ antecedencia_min_dias: c.antecedencia_min_dias ?? 30, alerta_vencimento_dias: c.alerta_vencimento_dias ?? 90, max_simultaneo_depto: c.max_simultaneo_depto ?? '' })
  const [novo, setNovo] = useState({ data: '', nome: '' })
  const [msg, setMsg] = useState('')
  const run = async (fn, ok) => { try { await fn(); await recarregar(); setMsg(ok) } catch (e) { setMsg(e.message) } }
  const salvar = () => run(() => salvarConfig({
    antecedencia_min_dias: Number(f.antecedencia_min_dias), alerta_vencimento_dias: Number(f.alerta_vencimento_dias),
    max_simultaneo_depto: f.max_simultaneo_depto === '' ? null : Number(f.max_simultaneo_depto),
  }), 'Parâmetros salvos.')
  const futuros = dados.feriados.filter(x => x.data >= new Date().toISOString().slice(0, 4) + '-01-01')

  return (
    <>
      {msg && <div className={styles.msgOk} style={{ marginBottom: 10 }}>{msg}</div>}
      <div className={styles.grade}>
        <div className={styles.coluna}>
          <section className={styles.painel}>
            <div className={styles.painelHead}><h2>Regras aplicadas pelo sistema</h2></div>
            {REGRAS.map(([t, d]) => <div key={t} className={styles.regra}><b>{t}.</b> {d}</div>)}
            <div className={styles.regra}><span className={styles.nota}>Interpretação baseada na CLT; convenções coletivas podem ser mais favoráveis. Valide com a contabilidade antes de adotar como regra definitiva.</span></div>
          </section>
        </div>
        <div className={styles.coluna}>
          <section className={styles.painel}>
            <div className={styles.painelHead}><h2>Parâmetros</h2></div>
            <div style={{ padding: 16 }} className={styles.msgs}>
              <div className={styles.formLinha}>
                <label>Antecedência mínima (dias)<input className={styles.inpCurto} type="number" min="0" value={f.antecedencia_min_dias} onChange={e => setF({ ...f, antecedencia_min_dias: e.target.value })} /></label>
                <label>Alertar “vencendo” (dias antes)<input className={styles.inpCurto} type="number" min="0" value={f.alerta_vencimento_dias} onChange={e => setF({ ...f, alerta_vencimento_dias: e.target.value })} /></label>
                <label>Máx. do mesmo depto. ausentes<input className={styles.inpCurto} type="number" min="1" placeholder="sem limite" value={f.max_simultaneo_depto} onChange={e => setF({ ...f, max_simultaneo_depto: e.target.value })} /></label>
              </div>
              <div><button className={styles.btnPrim} onClick={salvar}>Salvar parâmetros</button></div>
              <div className={styles.nota}>O limite por departamento gera aviso (não bloqueia) quando colegas já estão ausentes no mesmo intervalo.</div>
            </div>
          </section>
          <section className={styles.painel}>
            <div className={styles.painelHead}><h2>Feriados (afetam início das férias)</h2></div>
            <div style={{ padding: '12px 16px' }} className={styles.formLinha}>
              <label>Data<input type="date" value={novo.data} onChange={e => setNovo({ ...novo, data: e.target.value })} /></label>
              <label style={{ flex: 1 }}>Nome<input value={novo.nome} onChange={e => setNovo({ ...novo, nome: e.target.value })} /></label>
              <button className={styles.btnSm} disabled={!novo.data || !novo.nome.trim()} onClick={() => run(async () => { await salvarFeriado(novo); setNovo({ data: '', nome: '' }) }, 'Feriado salvo.')}>Adicionar</button>
            </div>
            {futuros.map(x => (
              <div key={x.data} className={styles.cargaRow}><span>{fmt(x.data)} — {x.nome}</span><button className={styles.linkBtn} onClick={() => run(() => removerFeriado(x.data), 'Feriado removido.')}>remover</button></div>
            ))}
            <div className={styles.rodape} style={{ padding: '10px 16px' }}>Inclua feriados estaduais e municipais da sua cidade — o sistema só conhece os nacionais cadastrados.</div>
          </section>
        </div>
      </div>
    </>
  )
}
