// src/components/lideres/PapelLideranca.jsx
// Aba "Liderança" da ficha do colaborador: a Direção define aqui se a pessoa é líder de setor(es),
// líder dos líderes ou Direção. O papel fica ligado ao USUÁRIO do colaborador (colaboradores.user_id).
import { useState } from 'react'
import {
  getAcesso, papeisDoColaborador, criarPapel, encerrarPapel, PAPEIS, dataBR, hojeISO,
  usuariosParaVincular, vincularUsuario,
} from '../../lib/liderancaService'
import { useAsync, Chip, Erro, useAviso } from '../../pages/lideres/LideresUI'
import styles from '../../pages/lideres/Lideres.module.css'

export default function PapelLideranca({ colaboradorId }) {
  const { dados, carregando, erro, recarregar } = useAsync(async () => {
    const acesso = await getAcesso()
    const base = await papeisDoColaborador(colaboradorId)
    const livres = acesso.direcao && base?.col && !base.col.user_id ? await usuariosParaVincular() : []
    return { acesso, ...base, livres }
  }, [colaboradorId])
  const [userSel, setUserSel] = useState('')
  const [f, setF] = useState({ papel: 'lider_setor', setor_id: '' })
  const [aviso, mostrar] = useAviso()

  if (carregando && !dados) return <div className={styles.estado}>Carregando…</div>
  if (erro) return <Erro>{erro}</Erro>
  if (!dados?.col) return <div className={styles.aviso}>Colaborador não encontrado.</div>
  const { acesso, col, papeis, setores, livres } = dados

  if (!acesso.direcao) return <div className={styles.aviso}>Somente a Direção (ou o super_admin) atribui papéis de liderança.</div>
  if (!col.user_id) {
    async function vincular(e) {
      e.preventDefault()
      if (!userSel) return mostrar('Escolha o usuário.', true)
      try { await vincularUsuario(col.id, userSel); setUserSel(''); await recarregar(); mostrar('Usuário vinculado.') }
      catch (er) { mostrar(er.message, true) }
    }
    return (
      <div>
        {aviso}
        <div className={styles.aviso}>
          <b>{col.nome}</b> ainda não está ligado a um <b>usuário de acesso</b>. O vínculo é automático quando o e-mail do usuário é igual ao
          e-mail corporativo do cadastro; aqui você liga manualmente quando forem diferentes. Se a pessoa ainda não tem usuário, crie em <b>Usuários</b>.
        </div>
        <form className={styles.painel} onSubmit={vincular}>
          <div className={styles.painelHead}><h2>Vincular usuário</h2></div>
          <div className={styles.form}>
            <label className={styles.campo}>Usuário do sistema
              <select className={styles.sel} value={userSel} onChange={e => setUserSel(e.target.value)}>
                <option value="">Escolha…</option>
                {livres.map(u => <option key={u.id} value={u.id}>{u.nome} · {u.email}</option>)}
              </select>
              {livres.length === 0 && <small>Nenhum usuário livre. Crie o usuário em Usuários primeiro.</small>}
            </label>
          </div>
          <div className={styles.acoes}><button className={`${styles.btn} ${styles.btnPrim}`}>Vincular</button></div>
        </form>
      </div>
    )
  }

  const hoje = hojeISO()
  const vigente = (p) => !p.ate || p.ate >= hoje
  const nomeSetor = (id) => setores.find(s => s.id === id)?.nome || '—'
  const setorSel = f.setor_id || col.setor_id || ''
  const vigentes = papeis.filter(vigente)

  async function atribuir(e) {
    e.preventDefault()
    if (f.papel === 'lider_setor' && !setorSel) return mostrar('Escolha o setor.', true)
    try { await criarPapel({ user_id: col.user_id, papel: f.papel, setor_id: setorSel }); await recarregar(); mostrar('Papel atribuído.') }
    catch (er) { mostrar(er.message, true) }
  }
  async function encerrar(p) {
    if (!window.confirm('Encerrar este papel hoje? O histórico fica guardado.')) return
    try { await encerrarPapel(p.id); await recarregar(); mostrar('Papel encerrado.') } catch (er) { mostrar(er.message, true) }
  }

  return (
    <div>
      {aviso}
      <div className={styles.aviso}>
        <b>Líder do setor</b> avalia os colaboradores (não-líderes) dos setores atribuídos — pode ser mais de um setor, e um setor pode ter mais de um líder.
        <b> Líder dos líderes</b> e <b>Direção</b> veem todos, avaliam os líderes e decidem encaminhamentos. O papel só vale enquanto estiver vigente.
      </div>

      <div className={styles.painel}>
        <div className={styles.painelHead}>
          <h2>Papéis de {col.nome}</h2>
          <span className={styles.hint}>{vigentes.length ? vigentes.map(p => p.papel === 'lider_setor' ? `Líder · ${nomeSetor(p.setor_id)}` : PAPEIS[p.papel]).join(' · ') : 'Sem papel de liderança'}</span>
        </div>
        {papeis.length === 0 ? <div className={styles.vazio}>Nenhum papel atribuído.</div> : (
          <div className={styles.scroll}><table className={styles.tab}>
            <thead><tr><th>Papel</th><th>Setor</th><th>Desde</th><th>Até</th><th /></tr></thead>
            <tbody>{papeis.map(p => (
              <tr key={p.id}>
                <td><Chip cor={vigente(p) ? 'green' : 'gray'}>{PAPEIS[p.papel]}</Chip></td>
                <td>{p.setor_id ? nomeSetor(p.setor_id) : '—'}</td><td>{dataBR(p.desde)}</td><td>{p.ate ? dataBR(p.ate) : '—'}</td>
                <td>{vigente(p) && <button type="button" className={styles.linkBtn} onClick={() => encerrar(p)}>encerrar</button>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>

      <form className={styles.painel} onSubmit={atribuir}>
        <div className={styles.painelHead}><h2>Atribuir papel</h2></div>
        <div className={styles.form}>
          <label className={styles.campo}>Papel
            <select className={styles.sel} value={f.papel} onChange={e => setF(s => ({ ...s, papel: e.target.value }))}>
              {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
          {f.papel === 'lider_setor' && (
            <label className={styles.campo}>Setor
              <select className={styles.sel} value={setorSel} onChange={e => setF(s => ({ ...s, setor_id: e.target.value }))}>
                <option value="">Escolha…</option>{setores.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select><small>Para liderar mais de um setor, atribua uma vez por setor.</small></label>
          )}
        </div>
        <div className={styles.acoes}><button className={`${styles.btn} ${styles.btnPrim}`}>Atribuir</button></div>
      </form>
    </div>
  )
}