// Encaminhamentos de UMA pessoa: abrir pedido (treinamento, realocação, advertência, desligamento)
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATUS_ENC, TIPOS_ENC, solicitarEncaminhamento, triTxt, dataHoraBR } from '../../../lib/liderancaService'
import { Chip } from '../LideresUI'
import styles from '../Lideres.module.css'

export default function EncaminharTab({ d, id, mostrar, recarregar }) {
  const [tipo, setTipo] = useState('treinamento')
  const [just, setJust] = useState('')
  const [rev, setRev] = useState(d.revisoes[0]?.id || '')
  const [salvando, setSalvando] = useState(false)
  const grave = tipo !== 'treinamento'
  const semRevisao = grave && d.revisoes.length === 0

  async function enviar(e) {
    e.preventDefault()
    if (just.trim().length < 30) return mostrar('A justificativa precisa ter pelo menos 30 caracteres.', true)
    setSalvando(true)
    try {
      await solicitarEncaminhamento({ colaborador_id: id, tipo, justificativa: just, revisao_id: rev || null })
      setJust(''); await recarregar(); mostrar('Pedido registrado. Aguarda a decisão de quem tem nível global.')
    } catch (er) { mostrar(er.message, true) } finally { setSalvando(false) }
  }

  return (
    <>
      <div className={styles.aviso}>
        Nenhum encaminhamento desliga ou pune alguém sozinho. Advertência, realocação e desligamento exigem uma revisão trimestral fechada,
        uma justificativa com fatos e a <b>aprovação de outra pessoa de nível global</b> (Direção ou líder dos líderes). Aprovado, o pedido segue
        para o DP, que conduz o processo legal.
      </div>

      <form className={styles.painel} onSubmit={enviar}>
        <div className={styles.painelHead}><h2>Novo encaminhamento</h2></div>
        <div className={styles.form}>
          <label className={styles.campo}>Tipo<select className={styles.sel} value={tipo} onChange={e => setTipo(e.target.value)}>
            {Object.entries(TIPOS_ENC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className={styles.campo}>Revisão que sustenta o pedido<select className={styles.sel} value={rev} onChange={e => setRev(e.target.value)}>
            <option value="">— nenhuma —</option>{d.revisoes.map(r => <option key={r.id} value={r.id}>{triTxt(r.tri)}</option>)}</select></label>
          <label className={`${styles.campo} ${styles.formLargo}`}>Justificativa (fatos, datas, PDI já tentado)
            <textarea className={styles.txt} value={just} onChange={e => setJust(e.target.value)} />
            <small>{just.trim().length}/30 caracteres no mínimo</small></label>
        </div>
        {semRevisao && <div className={styles.painelCorpo} style={{ paddingTop: 0 }}><div className={styles.erro}>Este tipo exige ao menos uma revisão trimestral fechada. Feche a revisão na aba “Revisões”.</div></div>}
        <div className={styles.acoes}><button className={`${styles.btn} ${styles.btnPrim}`} disabled={salvando || semRevisao}>Registrar pedido</button></div>
      </form>

      <div className={styles.painel}>
        <div className={styles.painelHead}><h2>Pedidos desta pessoa</h2><Link className={styles.linkBtn} to="/lideres/encaminhamentos">Ver todos / decidir →</Link></div>
        {d.encaminhamentos.length === 0 ? <div className={styles.vazio}>Nenhum pedido.</div> : d.encaminhamentos.map(e => (
          <div className={styles.item} key={e.id}>
            <div className={styles.itemTopo}>
              <span className={styles.itemTitulo}>{TIPOS_ENC[e.tipo]}</span>
              <Chip cor={STATUS_ENC[e.status].cor}>{STATUS_ENC[e.status].label}</Chip>
            </div>
            <div className={styles.itemMeta}>{e.justificativa}<br />Solicitado por {d.nomes[e.solicitado_por] || '—'} em {dataHoraBR(e.solicitado_em)}
              {e.decidido_por && <> · decidido por {d.nomes[e.decidido_por] || '—'} em {dataHoraBR(e.decidido_em)}</>}
              {e.decisao_obs && <><br />Obs.: {e.decisao_obs}</>}</div>
          </div>
        ))}
      </div>
    </>
  )
}
