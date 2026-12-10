import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { DISC_INFO } from '../lib/discService'
import styles from './GerenciarCargos.module.css'

export default function GerenciarCargos() {
  const [setores, setSetores] = useState([])
  const [cargos, setCargos] = useState([])
  const [loading, setLoading] = useState(true)
  const [setorAberto, setSetorAberto] = useState(null)
  const [modalCargo, setModalCargo] = useState(null)   // cargo em edição ou {novo, setor_id}
  const [modalSetor, setModalSetor] = useState(false)
  const [novoSetor, setNovoSetor] = useState('')

  useEffect(() => { carregar() }, [])

  async function carregar() {
    setLoading(true)
    const { data: s } = await supabase.from('setores').select('*').order('ordem')
    const { data: c } = await supabase.from('cargos').select('*').order('nome')
    setSetores(s ?? [])
    setCargos(c ?? [])
    setLoading(false)
  }

  async function salvarSetor() {
    if (!novoSetor.trim()) return
    await supabase.from('setores').insert({ nome: novoSetor.trim(), ordem: setores.length + 1 })
    setNovoSetor(''); setModalSetor(false)
    await carregar()
  }

  async function excluirSetor(id) {
    if (!confirm('Excluir este setor e todos os seus cargos?')) return
    await supabase.from('setores').delete().eq('id', id)
    await carregar()
  }

  async function salvarCargo(cargo) {
    const payload = {
      setor_id: cargo.setor_id, nome: cargo.nome, nivel: cargo.nivel,
      disc_d: Number(cargo.disc_d), disc_i: Number(cargo.disc_i),
      disc_s: Number(cargo.disc_s), disc_c: Number(cargo.disc_c),
    }
    if (cargo.id) {
      await supabase.from('cargos').update(payload).eq('id', cargo.id)
    } else {
      await supabase.from('cargos').insert(payload)
    }
    setModalCargo(null)
    await carregar()
  }

  async function excluirCargo(id) {
    if (!confirm('Excluir este cargo?')) return
    await supabase.from('cargos').delete().eq('id', id)
    await carregar()
  }

  if (loading) return <p className={styles.estado}>Carregando...</p>

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Setores e Cargos</h1>
          <p className={styles.subtitle}>Defina os setores, cargos e o perfil DISC ideal de cada função</p>
        </div>
        <button className={styles.btnNovoSetor} onClick={() => setModalSetor(true)}>+ Novo setor</button>
      </div>

      <div className={styles.lista}>
        {setores.map(setor => {
          const cargosSetor = cargos.filter(c => c.setor_id === setor.id)
          const aberto = setorAberto === setor.id
          return (
            <div key={setor.id} className={styles.setorCard}>
              <div className={styles.setorHeader} onClick={() => setSetorAberto(aberto ? null : setor.id)}>
                <div className={styles.setorInfo}>
                  <span className={styles.setorChevron}>{aberto ? '▼' : '▶'}</span>
                  <span className={styles.setorNome}>{setor.nome}</span>
                  <span className={styles.setorContador}>{cargosSetor.length} {cargosSetor.length === 1 ? 'cargo' : 'cargos'}</span>
                </div>
                <div className={styles.setorAcoes}>
                  <button className={styles.btnAddCargo} onClick={e => { e.stopPropagation(); setModalCargo({ setor_id: setor.id, nome: '', nivel: 'operacional', disc_d: 25, disc_i: 25, disc_s: 25, disc_c: 25 }) }}>+ Cargo</button>
                  <button className={styles.btnExcluirSetor} onClick={e => { e.stopPropagation(); excluirSetor(setor.id) }}>🗑</button>
                </div>
              </div>

              {aberto && (
                <div className={styles.cargosLista}>
                  {cargosSetor.length === 0 ? (
                    <p className={styles.semCargo}>Nenhum cargo neste setor ainda.</p>
                  ) : cargosSetor.map(cargo => (
                    <div key={cargo.id} className={styles.cargoItem}>
                      <div className={styles.cargoInfo}>
                        <span className={styles.cargoNome}>{cargo.nome}</span>
                        <span className={`${styles.cargoNivel} ${styles['nivel_' + cargo.nivel]}`}>{traduzNivel(cargo.nivel)}</span>
                      </div>
                      <div className={styles.cargoDisc}>
                        {['d','i','s','c'].map(l => {
                          const L = l.toUpperCase()
                          return (
                            <span key={l} className={styles.discMini} title={DISC_INFO[L].nome}>
                              <span style={{ color: DISC_INFO[L].cor, fontWeight: 700 }}>{L}</span> {cargo['disc_' + l]}
                            </span>
                          )
                        })}
                      </div>
                      <div className={styles.cargoAcoes}>
                        <button className={styles.btnEditarCargo} onClick={() => setModalCargo(cargo)}>✏️</button>
                        <button className={styles.btnExcluirCargo} onClick={() => excluirCargo(cargo.id)}>🗑</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Modal novo setor */}
      {modalSetor && (
        <div className={styles.overlay} onClick={e => e.target === e.currentTarget && setModalSetor(false)}>
          <div className={styles.modal}>
            <h3 className={styles.modalTitulo}>Novo setor</h3>
            <input className={styles.modalInput} value={novoSetor} onChange={e => setNovoSetor(e.target.value)}
              placeholder="Ex: Marketing" autoFocus />
            <div className={styles.modalAcoes}>
              <button className={styles.btnSalvar} onClick={salvarSetor}>Criar</button>
              <button className={styles.btnCancelar} onClick={() => setModalSetor(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal cargo */}
      {modalCargo && (
        <ModalCargo cargo={modalCargo} onSalvar={salvarCargo} onFechar={() => setModalCargo(null)} />
      )}
    </div>
  )
}

function ModalCargo({ cargo, onSalvar, onFechar }) {
  const [form, setForm] = useState(cargo)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const total = Number(form.disc_d) + Number(form.disc_i) + Number(form.disc_s) + Number(form.disc_c)

  return (
    <div className={styles.overlay} onClick={e => e.target === e.currentTarget && onFechar()}>
      <div className={styles.modal}>
        <h3 className={styles.modalTitulo}>{cargo.id ? 'Editar cargo' : 'Novo cargo'}</h3>

        <label className={styles.campoLabel}>Nome do cargo</label>
        <input className={styles.modalInput} value={form.nome} onChange={e => set('nome', e.target.value)}
          placeholder="Ex: Analista Fiscal" autoFocus />

        <label className={styles.campoLabel}>Nível</label>
        <select className={styles.modalInput} value={form.nivel} onChange={e => set('nivel', e.target.value)}>
          <option value="lideranca">Liderança</option>
          <option value="coordenacao">Coordenação</option>
          <option value="operacional">Operacional</option>
          <option value="assistencia">Assistência</option>
        </select>

        <label className={styles.campoLabel}>Perfil DISC ideal deste cargo</label>
        <p className={styles.discAjuda}>Defina a intensidade ideal de cada fator (0-100). Não precisa somar 100.</p>
        <div className={styles.discInputs}>
          {[['disc_d','D'],['disc_i','I'],['disc_s','S'],['disc_c','C']].map(([k, L]) => (
            <div key={k} className={styles.discInputRow}>
              <span className={styles.discInputLetra} style={{ color: DISC_INFO[L].cor }}>{L}</span>
              <span className={styles.discInputNome}>{DISC_INFO[L].nome}</span>
              <input type="range" min="0" max="100" value={form[k]} onChange={e => set(k, e.target.value)} className={styles.discSlider} />
              <span className={styles.discInputVal}>{form[k]}%</span>
            </div>
          ))}
        </div>

        <div className={styles.modalAcoes}>
          <button className={styles.btnSalvar} onClick={() => onSalvar(form)} disabled={!form.nome.trim()}>Salvar</button>
          <button className={styles.btnCancelar} onClick={onFechar}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}

function traduzNivel(n) {
  return { lideranca: 'Liderança', coordenacao: 'Coordenação', operacional: 'Operacional', assistencia: 'Assistência' }[n] || n
}