import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import styles from './Uniformes.module.css'

const TAMANHOS_VESTUARIO = ['PP', 'P', 'M', 'G', 'GG', 'Baby P', 'Baby M', 'Baby G']
const TAMANHOS_CALCADO   = ['33','34','35','36','37','38','39','40','41','42','43','44','45','46']

export default function Uniformes() {
  const { perfil } = useAuth()
  const [aba, setAba] = useState('colaboradores')
  const [loading, setLoading] = useState(true)

  const [itens, setItens] = useState([])
  const [estoque, setEstoque] = useState([])
  const [entregas, setEntregas] = useState([])
  const [medidas, setMedidas] = useState([])
  const [colaboradores, setColaboradores] = useState([])

  const carregar = useCallback(async () => {
    const [{ data: it }, { data: es }, { data: en }, { data: me }, { data: co }] = await Promise.all([
      supabase.from('uniforme_itens').select('*').order('nome'),
      supabase.from('uniforme_estoque').select('*').order('tamanho'),
      supabase.from('uniforme_entregas').select('*, colaboradores(nome)').order('criado_em', { ascending: false }).limit(500),
      supabase.from('uniforme_medidas').select('*, colaboradores(nome), uniforme_itens(nome)'),
      supabase.from('colaboradores').select('id, nome, cargo').eq('status', 'ativo').order('nome'),
    ])
    setItens(it ?? []); setEstoque(es ?? []); setEntregas(en ?? []); setMedidas(me ?? []); setColaboradores(co ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { carregar() }, [carregar])

  const getItemTipo = (itemId) => itens.find(i => i.id === itemId)?.tipo || 'vestuario'
  const getTamanhos = (itemId) => {
    const tipo = getItemTipo(itemId)
    if (tipo === 'calcado')   return TAMANHOS_CALCADO
    if (tipo === 'acessorio') return ['Único']
    return TAMANHOS_VESTUARIO
  }
  const getQtd = (itemId, tamanho) => estoque.find(e => e.item_id === itemId && e.tamanho === tamanho)?.quantidade || 0

  // ═══════════════════════════════════════════════════════════
  // COLABORADOR SELECIONADO — perfil individual
  // ═══════════════════════════════════════════════════════════
  const [colaboradorSelId, setColaboradorSelId] = useState(null)
  const [buscaColab, setBuscaColab] = useState('')

  const colaboradorSel = colaboradores.find(c => c.id === colaboradorSelId)
  const entregasDoColab = entregas.filter(e => e.colaborador_id === colaboradorSelId)
  const medidasDoColab = medidas.filter(m => m.colaborador_id === colaboradorSelId)

  // resumo agregado: "CAMISETA TUBARAO P" -> 2 unidades
  const resumoDoColab = {}
  entregasDoColab.forEach(e => {
    const chave = `${e.item_nome} · ${e.tamanho}`
    resumoDoColab[chave] = (resumoDoColab[chave] || 0) + e.quantidade
  })

  // total recebido por colaborador (pra mostrar na lista, contexto rápido)
  function totalRecebido(colaboradorId) {
    return entregas.filter(e => e.colaborador_id === colaboradorId).reduce((s, e) => s + e.quantidade, 0)
  }

  const colaboradoresFiltrados = colaboradores.filter(c => !buscaColab.trim() || c.nome.toLowerCase().includes(buscaColab.toLowerCase()))

  // ═══════════════════════════════════════════════════════════
  // ENTREGA RÁPIDA (dentro do perfil do colaborador)
  // ═══════════════════════════════════════════════════════════
  const [formEntrega, setFormEntrega] = useState({ item_id: '', tamanho: '', quantidade: 1, observacao: '' })
  const [enviando, setEnviando] = useState(false)

  async function registrarEntrega() {
    if (!colaboradorSelId)    { alert('Selecione o colaborador'); return }
    if (!formEntrega.item_id) { alert('Selecione o item'); return }
    if (!formEntrega.tamanho) { alert('Selecione o tamanho'); return }
    const est = estoque.find(e => e.item_id === formEntrega.item_id && e.tamanho === formEntrega.tamanho)
    if (est && est.quantidade < formEntrega.quantidade) { alert('Estoque insuficiente! Disponível: ' + est.quantidade); return }

    setEnviando(true)
    const item = itens.find(i => i.id === formEntrega.item_id)
    await supabase.from('uniforme_entregas').insert({
      colaborador_id: colaboradorSelId, colaborador_nome: colaboradorSel?.nome,
      item_id: formEntrega.item_id, item_nome: item?.nome,
      tamanho: formEntrega.tamanho, quantidade: formEntrega.quantidade,
      entregue_por: perfil?.nome, observacao: formEntrega.observacao || null,
    })
    if (est) await supabase.from('uniforme_estoque').update({
      quantidade: Math.max(0, est.quantidade - formEntrega.quantidade), updated_at: new Date().toISOString(),
    }).eq('id', est.id)

    setEnviando(false)
    setFormEntrega({ item_id: '', tamanho: '', quantidade: 1, observacao: '' })
    await carregar()
  }

  const [modalCancelar, setModalCancelar] = useState(null)
  async function cancelarEntrega(entrega) {
    await supabase.from('uniforme_entregas').delete().eq('id', entrega.id)
    const est = estoque.find(e => e.item_id === entrega.item_id && e.tamanho === entrega.tamanho)
    if (est) await supabase.from('uniforme_estoque').update({
      quantidade: est.quantidade + entrega.quantidade, updated_at: new Date().toISOString(),
    }).eq('id', est.id)
    setModalCancelar(null)
    await carregar()
  }

  // ═══════════════════════════════════════════════════════════
  // MEDIDA RÁPIDA (dentro do perfil do colaborador)
  // ═══════════════════════════════════════════════════════════
  const [formMedida, setFormMedida] = useState({ item_id: '', tamanho: '' })
  const [salvandoMedida, setSalvandoMedida] = useState(false)

  async function salvarMedida() {
    if (!colaboradorSelId || !formMedida.item_id || !formMedida.tamanho) { alert('Selecione item e tamanho.'); return }
    setSalvandoMedida(true)
    await supabase.from('uniforme_medidas').upsert({
      colaborador_id: colaboradorSelId, item_id: formMedida.item_id,
      tamanho: formMedida.tamanho, updated_at: new Date().toISOString(),
    }, { onConflict: 'colaborador_id,item_id' })
    setFormMedida({ item_id: '', tamanho: '' })
    setSalvandoMedida(false)
    await carregar()
  }
  async function excluirMedida(id) {
    await supabase.from('uniforme_medidas').delete().eq('id', id)
    await carregar()
  }

  // ═══════════════════════════════════════════════════════════
  // ENTREGA EM LOTE (modal, acionado do Estoque)
  // ═══════════════════════════════════════════════════════════
  const [modalLote, setModalLote] = useState(false)
  const [loteItem, setLoteItem] = useState('')
  const [loteTamanho, setLoteTamanho] = useState('')
  const [loteQtdPorPessoa, setLoteQtdPorPessoa] = useState({})
  const [enviandoLote, setEnviandoLote] = useState(false)
  const [buscaLote, setBuscaLote] = useState('')

  const totalDistLote = Object.values(loteQtdPorPessoa).reduce((s, q) => s + (parseInt(q) || 0), 0)
  const qtdPessoasLote = Object.values(loteQtdPorPessoa).filter(q => parseInt(q) > 0).length
  const tamanhoFinalLote = loteItem && getItemTipo(loteItem) === 'acessorio' ? 'Único' : loteTamanho
  const estoqueDispLote = getQtd(loteItem, tamanhoFinalLote)

  function fecharLote() {
    setModalLote(false); setLoteItem(''); setLoteTamanho(''); setLoteQtdPorPessoa({}); setBuscaLote('')
  }

  async function enviarLote() {
    const pessoas = Object.entries(loteQtdPorPessoa).filter(([, q]) => parseInt(q) > 0)
    if (!loteItem || !tamanhoFinalLote || pessoas.length === 0) return
    if (totalDistLote > estoqueDispLote) { alert('Estoque insuficiente! Disponível: ' + estoqueDispLote); return }

    setEnviandoLote(true)
    const item = itens.find(i => i.id === loteItem)
    const inserts = pessoas.map(([cid, qtd]) => {
      const colaborador = colaboradores.find(c => c.id === cid)
      return {
        colaborador_id: cid, colaborador_nome: colaborador?.nome,
        item_id: loteItem, item_nome: item?.nome,
        tamanho: tamanhoFinalLote, quantidade: parseInt(qtd), entregue_por: perfil?.nome,
      }
    })
    await supabase.from('uniforme_entregas').insert(inserts)
    const est = estoque.find(e => e.item_id === loteItem && e.tamanho === tamanhoFinalLote)
    if (est) await supabase.from('uniforme_estoque').update({
      quantidade: Math.max(0, est.quantidade - totalDistLote), updated_at: new Date().toISOString(),
    }).eq('id', est.id)

    setEnviandoLote(false)
    fecharLote()
    await carregar()
  }

  // ═══════════════════════════════════════════════════════════
  // ESTOQUE / ITENS (gestão de catálogo)
  // ═══════════════════════════════════════════════════════════
  const [filtroEstoque, setFiltroEstoque] = useState('ativos')
  const [modalItem, setModalItem] = useState(false)
  const [formItem, setFormItem] = useState({ nome: '', tipo: 'vestuario' })
  const [editarItem, setEditarItem] = useState(null)
  const [nomeEditarItem, setNomeEditarItem] = useState('')
  const [modalEstoque, setModalEstoque] = useState(null)
  const [formEstoque, setFormEstoque] = useState({})
  const [salvandoEst, setSalvandoEst] = useState(false)

  async function adicionarItem() {
    if (!formItem.nome.trim()) { alert('Preencha o nome'); return }
    const { data: novo } = await supabase.from('uniforme_itens').insert({ nome: formItem.nome.trim().toUpperCase(), tipo: formItem.tipo }).select().single()
    const tamanhos = formItem.tipo === 'calcado' ? TAMANHOS_CALCADO : formItem.tipo === 'acessorio' ? ['Único'] : TAMANHOS_VESTUARIO
    if (novo) await supabase.from('uniforme_estoque').insert(tamanhos.map(t => ({ item_id: novo.id, tamanho: t, quantidade: 0 })))
    setModalItem(false); setFormItem({ nome: '', tipo: 'vestuario' })
    await carregar()
  }
  async function inativarItem(item) { await supabase.from('uniforme_itens').update({ ativo: false }).eq('id', item.id); await carregar() }
  async function reativarItem(item) { await supabase.from('uniforme_itens').update({ ativo: true }).eq('id', item.id); await carregar() }
  async function excluirItemDefinitivo(item) {
    const { count } = await supabase.from('uniforme_entregas').select('id', { count: 'exact', head: true }).eq('item_id', item.id)
    if (count > 0) { alert(`Não é possível excluir — item possui ${count} entrega(s) registrada(s)!`); return }
    if (!window.confirm(`Excluir definitivamente ${item.nome}?`)) return
    await supabase.from('uniforme_estoque').delete().eq('item_id', item.id)
    await supabase.from('uniforme_itens').delete().eq('id', item.id)
    await carregar()
  }
  async function salvarNomeItem() {
    if (!nomeEditarItem.trim()) return
    await supabase.from('uniforme_itens').update({ nome: nomeEditarItem.trim() }).eq('id', editarItem.id)
    setEditarItem(null); await carregar()
  }
  async function salvarEstoque() {
    setSalvandoEst(true)
    for (const [id, qtd] of Object.entries(formEstoque)) {
      await supabase.from('uniforme_estoque').update({ quantidade: Math.max(0, parseInt(qtd) || 0), updated_at: new Date().toISOString() }).eq('id', id)
    }
    setSalvandoEst(false); setModalEstoque(null)
    await carregar()
  }

  if (loading) return <p className={styles.estado}>Carregando...</p>

  // tamanhos disponíveis pro item escolhido na entrega rápida
  const tamanhosEntrega = formEntrega.item_id ? getTamanhos(formEntrega.item_id) : []
  const tamanhosMedida = formMedida.item_id ? getTamanhos(formMedida.item_id) : []

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>🦺 Uniformes</h1>
        <p className={styles.subtitle}>Veja o que cada colaborador já recebeu e registre novas entregas</p>
      </div>

      <div className={styles.abas}>
        <button className={`${styles.aba} ${aba === 'colaboradores' ? styles.abaAtiva : ''}`}
          onClick={() => { setAba('colaboradores'); setColaboradorSelId(null) }}>👥 Colaboradores</button>
        <button className={`${styles.aba} ${aba === 'estoque' ? styles.abaAtiva : ''}`}
          onClick={() => { setAba('estoque'); setColaboradorSelId(null) }}>🗃️ Estoque & Itens</button>
      </div>

      {/* ═══════════ ABA COLABORADORES ═══════════ */}
      {aba === 'colaboradores' && (
        <div className={styles.conteudo}>
          <input className={styles.inputBusca} placeholder="🔍 Buscar colaborador..." value={buscaColab}
            onChange={e => setBuscaColab(e.target.value)} autoFocus />

          <div className={styles.colabGrid}>
            {colaboradoresFiltrados.map(c => {
              const total = totalRecebido(c.id)
              return (
                <button key={c.id} className={styles.colabCard} onClick={() => setColaboradorSelId(c.id)}>
                  <div className={styles.colabAvatar}>{c.nome.charAt(0).toUpperCase()}</div>
                  <span className={styles.colabNome}>{c.nome}</span>
                  {c.cargo && <span className={styles.colabCargo}>{c.cargo}</span>}
                  <span className={styles.colabBadge}>{total > 0 ? `${total} peças` : 'sem entregas'}</span>
                </button>
              )
            })}
            {colaboradoresFiltrados.length === 0 && <p className={styles.vazio}>Nenhum colaborador encontrado.</p>}
          </div>
        </div>
      )}

      {/* ═══════════ PERFIL DO COLABORADOR (modal flutuante) ═══════════ */}
      {colaboradorSel && (
        <>
          <div className={styles.backdrop} />
          <div className={styles.painelPerfil}>
            <div className={styles.painelPerfilHeader}>
              <div className={styles.perfilHeader}>
                <div className={styles.colabAvatarGrande}>{colaboradorSel.nome.charAt(0).toUpperCase()}</div>
                <div>
                  <p className={styles.perfilNome}>{colaboradorSel.nome}</p>
                  {colaboradorSel.cargo && <p className={styles.perfilCargo}>{colaboradorSel.cargo}</p>}
                </div>
              </div>
              <button className={styles.btnFecharPainel} onClick={() => setColaboradorSelId(null)}>✕ Fechar</button>
            </div>

            <div className={styles.painelPerfilCorpo}>
              {/* Resumo do que já tem */}
              <p className={styles.secaoTitulo}>O que já recebeu</p>
              {Object.keys(resumoDoColab).length === 0 ? (
                <p className={styles.vazio}>Ainda não recebeu nenhum uniforme.</p>
              ) : (
                <div className={styles.resumoChips}>
                  {Object.entries(resumoDoColab).map(([chave, qtd]) => (
                    <span key={chave} className={styles.chip}>{chave} <strong>× {qtd}</strong></span>
                  ))}
                </div>
              )}

              {/* Entrega rápida */}
              <p className={styles.secaoTitulo}>Registrar nova entrega</p>
              <div className={styles.formCard}>
                <select className={styles.select} value={formEntrega.item_id}
                  onChange={e => setFormEntrega(f => ({ ...f, item_id: e.target.value, tamanho: '' }))}>
                  <option value="">Item...</option>
                  {itens.filter(i => i.ativo).map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                </select>

                {formEntrega.item_id && (
                  getItemTipo(formEntrega.item_id) === 'acessorio' ? (
                    <div className={styles.tamanhoUnico}>Tamanho: <strong>Único</strong></div>
                  ) : (
                    <div className={styles.tamanhoBotoes}>
                      {tamanhosEntrega.map(t => {
                        const qtd = getQtd(formEntrega.item_id, t)
                        const sel = formEntrega.tamanho === t
                        return (
                          <button key={t} type="button"
                            className={`${styles.tamanhoBtn} ${sel ? styles.tamanhoBtnSel : ''} ${qtd === 0 ? styles.tamanhoBtnVazio : ''}`}
                            onClick={() => qtd > 0 && setFormEntrega(f => ({ ...f, tamanho: t }))}>
                            <span className={styles.tamanhoBtnLabel}>{t}</span>
                            <span className={styles.tamanhoBtnQtd} style={{ color: qtd === 0 ? '#C03030' : undefined }}>
                              {qtd === 0 ? 'Sem estoque' : qtd + ' un.'}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )
                )}

                <div className={styles.linhaQtdObs}>
                  <div className={styles.stepper}>
                    <button type="button" className={styles.stepperBtn} onClick={() => setFormEntrega(f => ({ ...f, quantidade: Math.max(1, f.quantidade - 1) }))}>−</button>
                    <span className={styles.stepperNum}>{formEntrega.quantidade}</span>
                    <button type="button" className={styles.stepperBtn} onClick={() => setFormEntrega(f => ({ ...f, quantidade: f.quantidade + 1 }))}>+</button>
                  </div>
                  <input className={styles.input} placeholder="Observação (opcional)" value={formEntrega.observacao}
                    onChange={e => setFormEntrega(f => ({ ...f, observacao: e.target.value }))} />
                </div>

                <button className={styles.btnConfirmar} onClick={registrarEntrega} disabled={enviando}>
                  {enviando ? 'Registrando...' : '📦 Confirmar entrega'}
                </button>
              </div>

              {/* Medidas */}
              <p className={styles.secaoTitulo}>Medidas</p>
              {medidasDoColab.length > 0 && (
                <div className={styles.resumoChips}>
                  {medidasDoColab.map(m => (
                    <span key={m.id} className={styles.chip}>
                      {m.uniforme_itens?.nome}: <strong>{m.tamanho}</strong>
                      <button className={styles.chipRemover} onClick={() => excluirMedida(m.id)}>✕</button>
                    </span>
                  ))}
                </div>
              )}
              <div className={styles.medidaFormRapida}>
                <select className={styles.select} value={formMedida.item_id} onChange={e => setFormMedida(f => ({ ...f, item_id: e.target.value, tamanho: '' }))}>
                  <option value="">+ Item...</option>
                  {itens.filter(i => i.ativo).map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                </select>
                <select className={styles.select} value={formMedida.tamanho} onChange={e => setFormMedida(f => ({ ...f, tamanho: e.target.value }))} disabled={!formMedida.item_id}>
                  <option value="">Tamanho...</option>
                  {tamanhosMedida.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
                <button className={styles.btnSalvarPequeno} onClick={salvarMedida} disabled={salvandoMedida}>OK</button>
              </div>

              {/* Histórico completo */}
              <p className={styles.secaoTitulo}>Histórico completo</p>
              {entregasDoColab.length === 0 ? <p className={styles.vazio}>Nenhuma entrega registrada.</p> : (
                <div className={styles.entregasList}>
                  {entregasDoColab.map(e => (
                    <div key={e.id} className={styles.entregaItem}>
                      <div className={styles.entregaInfo}>
                        <span className={styles.entregaDetalhe}>{e.item_nome} · {e.tamanho} · {e.quantidade}un.</span>
                        {e.observacao && <span className={styles.entregaObs}>{e.observacao}</span>}
                        <span className={styles.entregaMetaLinha}>{new Date(e.criado_em).toLocaleDateString('pt-BR')} · por {e.entregue_por}</span>
                      </div>
                      <button className={styles.btnCancelarVisivel} onClick={() => setModalCancelar(e)}>🗑 Cancelar</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ═══════════ ABA ESTOQUE & ITENS ═══════════ */}
      {aba === 'estoque' && (
        <div className={styles.conteudo}>
          <div className={styles.estoqueTopo}>
            <div className={styles.subAbas}>
              {[{ id: 'ativos', label: '✅ Ativos' }, { id: 'inativos', label: '⛔ Inativos' }].map(f => (
                <button key={f.id} className={`${styles.subAba} ${filtroEstoque === f.id ? styles.subAbaAtiva : ''}`} onClick={() => setFiltroEstoque(f.id)}>
                  {f.label} ({itens.filter(i => filtroEstoque === 'ativos' ? i.ativo : !i.ativo).length})
                </button>
              ))}
            </div>
            <div className={styles.estoqueTopoAcoes}>
              <button className={styles.btnSecundario} onClick={() => setModalLote(true)}>📋 Entregar em lote</button>
              {filtroEstoque === 'ativos' && <button className={styles.btnNovo} onClick={() => setModalItem(true)}>+ Novo item</button>}
            </div>
          </div>

          {itens.filter(i => filtroEstoque === 'ativos' ? i.ativo : !i.ativo).map(item => {
            const estoqueItem = estoque.filter(e => e.item_id === item.id)
            const total = estoqueItem.reduce((s, e) => s + e.quantidade, 0)
            return (
              <div key={item.id} className={styles.itemCard}>
                <div className={styles.itemCardHeader}>
                  <div>
                    <span className={styles.itemNome}>{item.nome}</span>
                    <span className={styles.itemTotal}>{total} peças em estoque</span>
                  </div>
                  <div className={styles.itemAcoes}>
                    {item.ativo ? (
                      <>
                        <button className={styles.btnSecundario} onClick={() => { setNomeEditarItem(item.nome); setEditarItem(item) }}>✏️ Nome</button>
                        <button className={styles.btnSecundario} onClick={() => {
                          const ef = {}; estoqueItem.forEach(e => { ef[e.id] = e.quantidade }); setFormEstoque(ef); setModalEstoque(item)
                        }}>📦 Estoque</button>
                        <button className={styles.btnPerigo} onClick={() => inativarItem(item)}>⛔ Inativar</button>
                      </>
                    ) : (
                      <>
                        <button className={styles.btnSecundario} onClick={() => reativarItem(item)}>✅ Reativar</button>
                        <button className={styles.btnPerigo} onClick={() => excluirItemDefinitivo(item)}>🗑️ Excluir</button>
                      </>
                    )}
                  </div>
                </div>
                <div className={styles.qtdGrid}>
                  {estoqueItem.map(e => (
                    <div key={e.id} className={styles.qtdCelula}
                      style={{
                        background: e.quantidade === 0 ? '#FBECEC' : e.quantidade <= 5 ? '#FFF6E5' : 'var(--bg)',
                        borderColor: e.quantidade === 0 ? '#F0B8B8' : e.quantidade <= 5 ? '#F0D9A0' : 'var(--border)',
                      }}>
                      <span className={styles.qtdCelulaTamanho}>{e.tamanho}</span>
                      <span className={styles.qtdCelulaNum} style={{ color: e.quantidade === 0 ? '#C03030' : e.quantidade <= 5 ? '#9A6B0F' : '#1A7A4A' }}>
                        {e.quantidade}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ═══════════ MODAL: CANCELAR ENTREGA ═══════════ */}
      {modalCancelar && (
        <>
          <div className={styles.backdrop} onClick={() => setModalCancelar(null)} />
          <div className={styles.modal}>
            <p className={styles.modalTitulo}>❌ Cancelar entrega</p>
            <p className={styles.modalTexto}>
              <strong>{modalCancelar.colaboradores?.nome || modalCancelar.colaborador_nome}</strong> — {modalCancelar.item_nome} {modalCancelar.tamanho} × {modalCancelar.quantidade} un.
            </p>
            <p className={styles.modalAviso}>✅ {modalCancelar.quantidade} unidade(s) serão devolvidas ao estoque.</p>
            <div className={styles.modalAcoes}>
              <button className={styles.btnCancelar} onClick={() => setModalCancelar(null)}>Voltar</button>
              <button className={styles.btnPerigoSolido} onClick={() => cancelarEntrega(modalCancelar)}>Cancelar entrega</button>
            </div>
          </div>
        </>
      )}

      {/* ═══════════ MODAL: EDITAR NOME ═══════════ */}
      {editarItem && (
        <>
          <div className={styles.backdrop} onClick={() => setEditarItem(null)} />
          <div className={styles.modal}>
            <p className={styles.modalTitulo}>✏️ Editar nome</p>
            <input className={styles.input} value={nomeEditarItem} onChange={e => setNomeEditarItem(e.target.value)} autoFocus />
            <div className={styles.modalAcoes}>
              <button className={styles.btnCancelar} onClick={() => setEditarItem(null)}>Cancelar</button>
              <button className={styles.btnSalvar} onClick={salvarNomeItem}>Salvar</button>
            </div>
          </div>
        </>
      )}

      {/* ═══════════ MODAL: EDITAR ESTOQUE ═══════════ */}
      {modalEstoque && (
        <>
          <div className={styles.backdrop} onClick={() => setModalEstoque(null)} />
          <div className={styles.modal}>
            <p className={styles.modalTitulo}>🗃️ {modalEstoque.nome}</p>
            <div className={styles.estoqueModalGrid}>
              {estoque.filter(e => e.item_id === modalEstoque.id).map(e => (
                <div key={e.id} className={styles.estoqueModalCelula}>
                  <span className={styles.estoqueModalTamanho}>{e.tamanho}</span>
                  <div className={styles.stepper}>
                    <button type="button" className={styles.stepperBtnSm} onClick={() => setFormEstoque(f => ({ ...f, [e.id]: Math.max(0, (parseInt(f[e.id] ?? e.quantidade) || 0) - 1) }))}>−</button>
                    <input type="number" min="0" className={styles.stepperInput}
                      value={formEstoque[e.id] !== undefined ? formEstoque[e.id] : e.quantidade}
                      onChange={ev => setFormEstoque(f => ({ ...f, [e.id]: ev.target.value }))} />
                    <button type="button" className={styles.stepperBtnSm} onClick={() => setFormEstoque(f => ({ ...f, [e.id]: (parseInt(f[e.id] ?? e.quantidade) || 0) + 1 }))}>+</button>
                  </div>
                </div>
              ))}
            </div>
            <div className={styles.modalAcoes}>
              <button className={styles.btnCancelar} onClick={() => setModalEstoque(null)}>Cancelar</button>
              <button className={styles.btnSalvar} onClick={salvarEstoque} disabled={salvandoEst}>{salvandoEst ? 'Salvando...' : 'Salvar'}</button>
            </div>
          </div>
        </>
      )}

      {/* ═══════════ MODAL: NOVO ITEM ═══════════ */}
      {modalItem && (
        <>
          <div className={styles.backdrop} onClick={() => setModalItem(false)} />
          <div className={styles.modal}>
            <p className={styles.modalTitulo}>Novo item</p>
            <input className={styles.input} placeholder="Ex: Colete, Boné..." value={formItem.nome} onChange={e => setFormItem({ ...formItem, nome: e.target.value })} />
            <div className={styles.tipoBotoes}>
              {[{ id: 'vestuario', label: '👕 Vestuário' }, { id: 'calcado', label: '👟 Calçado' }, { id: 'acessorio', label: '🎩 Acessório' }].map(t => (
                <button key={t.id} type="button" className={`${styles.tipoBtn} ${formItem.tipo === t.id ? styles.tipoBtnSel : ''}`} onClick={() => setFormItem({ ...formItem, tipo: t.id })}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className={styles.modalAcoes}>
              <button className={styles.btnCancelar} onClick={() => setModalItem(false)}>Cancelar</button>
              <button className={styles.btnSalvar} onClick={adicionarItem}>Adicionar</button>
            </div>
          </div>
        </>
      )}

      {/* ═══════════ MODAL: ENTREGA EM LOTE ═══════════ */}
      {modalLote && (
        <>
          <div className={styles.backdrop} onClick={fecharLote} />
          <div className={styles.modalGrande}>
            <p className={styles.modalTitulo}>📋 Entregar em lote</p>

            <select className={styles.select} value={loteItem} onChange={e => { setLoteItem(e.target.value); setLoteTamanho(''); setLoteQtdPorPessoa({}) }}>
              <option value="">Item...</option>
              {itens.filter(i => i.ativo).map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
            </select>

            {loteItem && getItemTipo(loteItem) !== 'acessorio' && (
              <div className={styles.tamanhoBotoes}>
                {getTamanhos(loteItem).map(t => (
                  <button key={t} type="button" className={`${styles.tamanhoBtn} ${loteTamanho === t ? styles.tamanhoBtnSel : ''}`}
                    onClick={() => { setLoteTamanho(t); setLoteQtdPorPessoa({}) }}>
                    <span className={styles.tamanhoBtnLabel}>{t}</span>
                    <span className={styles.tamanhoBtnQtd}>Estoque: {getQtd(loteItem, t)}</span>
                  </button>
                ))}
              </div>
            )}

            {loteItem && (loteTamanho || getItemTipo(loteItem) === 'acessorio') && (
              <>
                <input className={styles.input} placeholder="🔍 Buscar colaborador..." value={buscaLote} onChange={e => setBuscaLote(e.target.value)} />
                <div className={styles.loteLista}>
                  {colaboradores.filter(c => !buscaLote || c.nome.toLowerCase().includes(buscaLote.toLowerCase())).map(c => {
                    const qtd = parseInt(loteQtdPorPessoa[c.id]) || 0
                    return (
                      <div key={c.id} className={`${styles.lotePessoa} ${qtd > 0 ? styles.lotePessoaSel : ''}`}>
                        <span className={styles.lotePessoaNome}>{c.nome}</span>
                        <div className={styles.stepper}>
                          <button type="button" className={styles.stepperBtnSm} onClick={() => setLoteQtdPorPessoa(p => ({ ...p, [c.id]: Math.max(0, (parseInt(p[c.id]) || 0) - 1) }))}>−</button>
                          <span className={styles.stepperNumSm}>{qtd}</span>
                          <button type="button" className={styles.stepperBtnSm} onClick={() => setLoteQtdPorPessoa(p => ({ ...p, [c.id]: (parseInt(p[c.id]) || 0) + 1 }))}>+</button>
                        </div>
                      </div>
                    )
                  })}
                </div>
                {totalDistLote > 0 && (
                  <p className={styles.loteResumo}>
                    <span style={{ color: '#C9A84C' }}>{totalDistLote} peças</span> para <span style={{ color: '#C9A84C' }}>{qtdPessoasLote} pessoa(s)</span>
                    {totalDistLote > estoqueDispLote && <span style={{ color: '#C03030', marginLeft: 8 }}>⚠️ Estoque insuficiente! Disponível: {estoqueDispLote}</span>}
                  </p>
                )}
              </>
            )}

            <div className={styles.modalAcoes}>
              <button className={styles.btnCancelar} onClick={fecharLote}>Cancelar</button>
              <button className={styles.btnSalvar} onClick={enviarLote} disabled={enviandoLote || totalDistLote === 0 || totalDistLote > estoqueDispLote}>
                {enviandoLote ? 'Registrando...' : `Confirmar (${totalDistLote})`}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}