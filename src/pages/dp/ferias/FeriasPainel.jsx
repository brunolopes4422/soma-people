// src/pages/dp/ferias/FeriasPainel.jsx — quem está de férias, quem sai, o que vence
import { Link, useOutletContext } from 'react-router-dom'
import { SITUACAO, fmt, ordenarPorUrgencia, diasEntre, hojeISO, somarDias, parseISO } from '../../../lib/feriasService'
import styles from './Ferias.module.css'

const Kpi = ({ valor, label, cor, to }) => {
  const corpo = <><span className={styles.kpiValor}>{valor}</span><span className={styles.kpiLabel}>{label}</span></>
  const cls = `${styles.kpi} ${cor ? styles['k_' + cor] : ''}`
  return to ? <Link to={to} className={cls} style={{ textDecoration: 'none' }}>{corpo}</Link> : <div className={cls}>{corpo}</div>
}

export default function FeriasPainel() {
  const { resumo, kpis, dados } = useOutletContext()
  const hoje = hojeISO(), em60 = somarDias(hoje, 60)
  const agora = resumo.filter(r => r.deFeriasAgora || r.deFolgaAgora)
  const saindo = resumo.filter(r => r.proxima && r.proxima.data_inicio <= em60).sort((a, b) => (a.proxima.data_inicio < b.proxima.data_inicio ? -1 : 1))
  const atencao = ordenarPorUrgencia(resumo).filter(r => r.situacao === 'vencida' || r.situacao === 'vencendo').slice(0, 12)
  const nomeCol = id => dados.colaboradores.find(c => c.id === id)?.nome

  return (
    <>
      <div className={styles.kpis}>
        <Kpi valor={kpis.deFeriasAgora} label="de férias hoje" cor="green" />
        <Kpi valor={kpis.deFolgaAgora} label="de folga hoje" />
        <Kpi valor={kpis.saemEm30} label="saem nos próximos 30 dias" />
        <Kpi valor={kpis.pendentesFerias + kpis.pendentesFolgas} label="solicitações para decidir" cor={kpis.pendentesFerias + kpis.pendentesFolgas ? 'amber' : ''} to="/dp/ferias/solicitacoes" />
        <Kpi valor={kpis.vencidas} label="com férias vencidas" cor={kpis.vencidas ? 'red' : ''} to="/dp/ferias/controle?f=vencida" />
        <Kpi valor={kpis.vencendo} label="com férias vencendo" cor={kpis.vencendo ? 'amber' : ''} to="/dp/ferias/controle?f=vencendo" />
      </div>
      {(kpis.semAdmissao > 0 || kpis.semLink > 0) && (
        <div className={styles.alertas}>
          {kpis.semAdmissao > 0 && <Link to="/dp/ferias/controle?f=sem_admissao" className={styles.alertaAmber}>{kpis.semAdmissao} colaborador(es) sem data de admissão — sem ela não há controle</Link>}
          {kpis.semLink > 0 && <Link to="/dp/ferias/controle" className={styles.alertaAmber}>{kpis.semLink} sem link de férias gerado</Link>}
        </div>
      )}

      <div className={styles.grade}>
        <div className={styles.coluna}>
          <section className={styles.painel}>
            <div className={styles.painelHead}><h2>⚠️ Precisam de atenção</h2><Link className={styles.linkBtn} to="/dp/ferias/controle">ver todos</Link></div>
            {atencao.length === 0 && <div className={styles.vazio}>Nenhuma férias vencida ou vencendo 🎉</div>}
            {atencao.map(r => (
              <Link key={r.colaborador.id} to={`/dp/ferias/colaborador/${r.colaborador.id}`} className={styles.procMini}>
                <span>{r.colaborador.nome}<em>{r.colaborador.departamento}</em></span>
                <span>
                  <span className={`${styles.badge} ${styles['b_' + SITUACAO[r.situacao].cor]}`}>{SITUACAO[r.situacao].label}</span>{' '}
                  <small>{r.saldoTotal} dia(s) de saldo · {r.focal?.dias_para_limite < 0 ? `venceu há ${-r.focal.dias_para_limite} dia(s)` : `vence em ${r.focal?.dias_para_limite} dia(s) (${fmt(r.focal?.limite_concessivo)})`}</small>
                </span>
              </Link>
            ))}
          </section>
          <section className={styles.painel}>
            <div className={styles.painelHead}><h2>📅 Próximas saídas (60 dias)</h2><Link className={styles.linkBtn} to="/dp/ferias/calendario">calendário</Link></div>
            {saindo.length === 0 && <div className={styles.vazio}>Ninguém com férias marcadas nos próximos 60 dias.</div>}
            {saindo.map(r => (
              <div key={r.colaborador.id} className={styles.cargaRow}>
                <span>{r.colaborador.nome}</span>
                <span>{fmt(r.proxima.data_inicio)} → {fmt(r.proxima.data_fim)} <small>({r.proxima.dias}d · em {diasEntre(new Date(), parseISO(r.proxima.data_inicio))} dias)</small></span>
              </div>
            ))}
          </section>
        </div>
        <div className={styles.coluna}>
          <section className={styles.painel}>
            <div className={styles.painelHead}><h2>🏖️ Ausentes hoje</h2></div>
            {agora.length === 0 && <div className={styles.vazio}>Todos presentes.</div>}
            {agora.map(r => (
              <div key={r.colaborador.id} className={styles.cargaRow}>
                <span>{r.colaborador.nome}<small style={{ display: 'block', color: 'var(--text-3)' }}>{r.colaborador.departamento}</small></span>
                <span>{r.deFeriasAgora ? `Férias até ${fmt(r.deFeriasAgora.data_fim)}` : `Folga até ${fmt(r.deFolgaAgora.data_fim)}`}</span>
              </div>
            ))}
          </section>
          <section className={styles.painel}>
            <div className={styles.painelHead}><h2>🕒 Últimas solicitações</h2></div>
            {dados.solicitacoes.slice(0, 6).map(s => (
              <div key={s.id} className={styles.cargaRow}>
                <span>{s.colaborador_nome || nomeCol(s.colaborador_id)}<small style={{ display: 'block', color: 'var(--text-3)' }}>{fmt(s.data_inicio)} → {fmt(s.data_fim)} ({s.dias}d)</small></span>
                <span className={`${styles.badge} ${styles['b_' + (s.status === 'aprovada' ? 'green' : s.status === 'pendente' ? 'amber' : s.status === 'recusada' ? 'red' : 'gray')]}`}>{s.status}</span>
              </div>
            ))}
            {dados.solicitacoes.length === 0 && <div className={styles.vazio}>Nenhuma solicitação ainda. Gere os links na aba “Controle”.</div>}
          </section>
        </div>
      </div>
    </>
  )
}
