// src/pages/lideres/LideresPapeis.jsx — Direção atribui papéis (líder de setor, líder dos líderes, Direção)
import { useState } from 'react'
import { listarPapeis, candidatosPapel, criarPapel, encerrarPapel, PAPEIS, dataBR, hojeISO } from '../../lib/liderancaService'
import { useAsync, Chip, Erro, useAviso } from './LideresUI'
import styles from './Lideres.module.css'

export default function LideresPapeis() {
  const { dados, carregando, erro, recarregar } = useAsync(async () => ({ ...(await listarPapeis()), usuarios: await candidatosPapel() }), [])
  const [f, setF] = useState({ user_id: '', papel: 'lider_setor', setor_id: '' })
  const [aviso, mostrar] = useAviso()
  const set = (k) => (e) => setF(s => ({ ...s, [k]: e.target.value }))

  if (carregando && !dados) return <div className={styles.estado}>Carregando…</div>
  const hoje = hojeISO()
  const vigente = (p) => !p.ate || p.ate >= hoje
  const setorNome = (id) => dados?.setores.find(s => s.id === id)?.nome || '—'

  async function criar(e) {
    e.preventDefault()
    if (!f.user_id) return mostrar('Escolha o usuário.', true)
    if (f.papel === 'lider_setor' && !f.setor_id) return mostrar('Escolha o setor.', true)
    try { await criarPapel(f); await recarregar(); mostrar('Papel atribuído.') } catch (er) { mostrar(er.message, true) }
  }
  async function encerrar(p) {
    if (!window.confirm('Encerrar este papel hoje? O histórico fica guardado.')) return
    try { await encerrarPapel(p.id); await recarregar(); mostrar('Papel encerrado.') } catch (er) { mostrar(er.message, true) }
  }

  return (
    <>
      <Erro>{erro}</Erro>{aviso}
      <div className={styles.aviso}>
        <b>Líder do setor</b> vê e avalia os colaboradores (não-líderes) dos setores atribuídos. Um líder pode ter vários setores e um setor pode ter vários líderes.
        <b> Líder dos líderes</b> e <b>Direção</b> veem todos; só eles avaliam líderes e decidem encaminhamentos. Ninguém avalia a si mesmo.
        O usuário precisa estar vinculado a um cadastro de colaborador para aparecer na equipe do setor.
      </div>

      <form className={styles.painel} onSubmit={criar}>
        <div className={styles.painelHead}><h2>Atribuir papel</h2></div>
        <div className={styles.form}>
          <label className={styles.campo}>Usuário<select className={styles.sel} value={f.user_id} onChange={set('user_id')}>
            <option value="">Escolha…</option>{dados.usuarios.map(u => <option key={u.id} value={u.id}>{u.nome} · {u.perfil}</option>)}</select></label>
          <label className={styles.campo}>Papel<select className={styles.sel} value={f.papel} onChange={set('papel')}>
            {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {f.papel === 'lider_setor' && <label className={styles.campo}>Setor<select className={styles.sel} value={f.setor_id} onChange={set('setor_id')}>
            <option value="">Escolha…</option>{dados.setores.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label>}
        </div>
        <div className={styles.acoes}><button className={`${styles.btn} ${styles.btnPrim}`}>Atribuir</button></div>
      </form>

      <div className={styles.painel}>
        <div className={styles.painelHead}><h2>Papéis</h2></div>
        {dados.rows.length === 0 ? <div className={styles.vazio}>Nenhum papel atribuído.</div> : (
          <div className={styles.scroll}><table className={styles.tab}>
            <thead><tr><th>Usuário</th><th>Papel</th><th>Setor</th><th>Desde</th><th>Até</th><th /></tr></thead>
            <tbody>{dados.rows.map(p => (
              <tr key={p.id}>
                <td className={styles.nome}>{dados.nomes[p.user_id] || '—'}</td>
                <td><Chip cor={vigente(p) ? 'green' : 'gray'}>{PAPEIS[p.papel]}</Chip></td>
                <td>{p.setor_id ? setorNome(p.setor_id) : '—'}</td>
                <td>{dataBR(p.desde)}</td><td>{p.ate ? dataBR(p.ate) : '—'}</td>
                <td>{vigente(p) && <button className={styles.linkBtn} onClick={() => encerrar(p)}>encerrar</button>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  )
}
