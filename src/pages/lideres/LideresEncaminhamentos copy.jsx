// src/pages/lideres/LideresEncaminhamentos.jsx — fila de decisão (nível global) e acompanhamento
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  listarEncaminhamentos, mudarStatusEncaminhamento, STATUS_ENC, TIPOS_ENC, dataHoraBR,
} from '../../lib/liderancaService'
import { useAcesso, ehGestao } from './LideresLayout'
import { useAsync, Chip, Erro, useAviso } from './LideresUI'
import styles from './Lideres.module.css'

const FILTROS = [['abertos', 'Em andamento'], ['solicitado', 'Aguardando decisão'], ['encaminhado_dp', 'Enviados ao DP'], ['todos', 'Todos']]

export default function LideresEncaminhamentos() {
  const acesso = useAcesso()
  const { dados, carregando, erro, recarregar } = useAsync(listarEncaminhamentos, [])
  const soRH = acesso.rh && !ehGestao(acesso)   // RH só enxerga o que já foi enviado ao DP (regra do banco)
  const [filtro, setFiltro] = useState(soRH ? 'encaminhado_dp' : 'abertos')
  const [recusando, setRecusando] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [aviso, mostrar] = useAviso()

  const rows = useMemo(() => (dados?.rows || []).filter(r =>
    filtro === 'todos' ? true : filtro === 'abertos' ? ['solicitado', 'aprovado'].includes(r.status) : r.status === filtro), [dados, filtro])

  async function mudar(r, status, obs = null) {
    try { await mudarStatusEncaminhamento(r.id, status, obs); setRecusando(null); setMotivo(''); await recarregar(); mostrar('Atualizado.') }
    catch (e) { mostrar(e.message, true) }
  }

  if (carregando && !dados) return <div className={styles.estado}>Carregando…</div>
  const nome = (id) => dados?.nomes[id] || '—'

  return (
    <>
      <Erro>{erro}</Erro>{aviso}
      <div className={styles.filtros}>
        {FILTROS.filter(([k]) => !soRH || k === 'encaminhado_dp').map(([k, l]) => (
          <button key={k} className={`${styles.btn} ${filtro === k ? styles.btnPrim : ''}`} onClick={() => setFiltro(k)}>{l}</button>
        ))}
      </div>
      <div className={styles.painel}>
        {rows.length === 0 ? <div className={styles.vazio}>Nenhum encaminhamento neste filtro.</div> : rows.map(r => {
          const meu = r.solicitado_por === acesso.user_id
          const podeDecidir = acesso.global && !meu && r.status === 'solicitado'
          return (
            <div className={styles.item} key={r.id}>
              <div className={styles.itemTopo}>
                <span className={styles.itemTitulo}>
                  {soRH ? (dados.nomesCol[r.colaborador_id] || 'Colaborador')
                    : <Link to={`/lideres/colaborador/${r.colaborador_id}`} style={{ color: 'inherit' }}>{dados.nomesCol[r.colaborador_id] || 'Colaborador'}</Link>} · {TIPOS_ENC[r.tipo]}
                  {' '}<Link to={`/dossie/${r.colaborador_id}`} target="_blank" rel="noopener" style={{ fontSize: 12 }}>📄 Dossiê</Link>
                </span>
                <Chip cor={STATUS_ENC[r.status].cor}>{STATUS_ENC[r.status].label}</Chip>
              </div>
              <div className={styles.itemMeta}>
                {r.justificativa}<br />
                Solicitado por {nome(r.solicitado_por)} em {dataHoraBR(r.solicitado_em)}
                {r.decidido_por && <> · decidido por {nome(r.decidido_por)} em {dataHoraBR(r.decidido_em)}</>}
                {r.decisao_obs && <><br />Obs.: {r.decisao_obs}</>}
              </div>
              {recusando === r.id ? (
                <div>
                  <textarea className={styles.txt} placeholder="Motivo da recusa (obrigatório)" value={motivo} onChange={e => setMotivo(e.target.value)} />
                  <div className={styles.acoes} style={{ padding: '8px 0 0' }}>
                    <button className={`${styles.btn} ${styles.btnPerigo}`} disabled={!motivo.trim()} onClick={() => mudar(r, 'recusado', motivo)}>Confirmar recusa</button>
                    <button className={styles.btn} onClick={() => setRecusando(null)}>Voltar</button>
                  </div>
                </div>
              ) : (
                <div className={styles.acoes} style={{ padding: 0 }}>
                  {podeDecidir && <>
                    <button className={`${styles.btn} ${styles.btnPrim}`} onClick={() => mudar(r, 'aprovado')}>Aprovar</button>
                    <button className={styles.btn} onClick={() => { setRecusando(r.id); setMotivo('') }}>Recusar</button>
                  </>}
                  {r.status === 'solicitado' && meu && !acesso.global && <span className={styles.hint}>Aguardando decisão de nível global.</span>}
                  {r.status === 'solicitado' && meu && acesso.global && <span className={styles.hint}>Você solicitou: outra pessoa de nível global precisa decidir.</span>}
                  {r.status === 'aprovado' && acesso.global && <button className={`${styles.btn} ${styles.btnPrim}`} onClick={() => mudar(r, 'encaminhado_dp')}>Enviar ao DP</button>}
                  {['solicitado', 'aprovado'].includes(r.status) && (meu || acesso.global) && (
                    <button className={`${styles.btn} ${styles.btnPerigo}`} onClick={() => window.confirm('Cancelar este encaminhamento?') && mudar(r, 'cancelado')}>Cancelar</button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
