import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { analisarRespostasFormulario } from '../lib/iaService'
import { calcularDISC } from '../lib/discService'
import styles from './RespostasFormulario.module.css'

export default function RespostasFormulario() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [formulario, setFormulario]   = useState(null)
  const [convites, setConvites]       = useState([])
  const [corrigindoTodos, setCorrigindoTodos] = useState(false)
  const [progressoCorrecao, setProgressoCorrecao] = useState('')
  const [selecionado, setSelecionado] = useState(null)
  const [respostas, setRespostas]     = useState([])
  const [perguntas, setPerguntas]     = useState([])
  const [loading, setLoading]         = useState(true)
  const [analisando, setAnalisando]   = useState(false)
  const [analise, setAnalise]         = useState(null)
  const [deletando, setDeletando]     = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => { carregar() }, [id])

  async function carregar() {
    setLoading(true)
    const { data: f } = await supabase.from('formularios').select('*').eq('id', id).single()
    setFormulario(f)
    const { data: p } = await supabase.from('formulario_perguntas').select('*')
      .eq('formulario_id', id).order('ordem')
    setPerguntas(p ?? [])
    const { data: c } = await supabase
      .from('formulario_convites')
      .select('*, colaborador:colaboradores(id, nome, cargo, departamento, whatsapp)')
      .eq('formulario_id', id)
      .order('created_at', { ascending: false })
    setConvites(c ?? [])
    setLoading(false)
  }

  async function corrigirTodosSemPct() {
    if (!formulario.titulo.toLowerCase().includes('disc')) {
      alert('Isso só se aplica a formulários de DISC.'); return
    }
    const candidatos = convites.filter(c => c.colaborador_id && c.status === 'respondido')
    if (candidatos.length === 0) { alert('Ninguém pra corrigir aqui.'); return }
    if (!confirm(`Vai conferir e corrigir o percentual de ${candidatos.length} pessoa(s). Só mexe em quem estiver faltando. Continuar?`)) return

    setCorrigindoTodos(true)
    let corrigidos = 0
    for (let i = 0; i < candidatos.length; i++) {
      const c = candidatos[i]
      setProgressoCorrecao(`${i + 1}/${candidatos.length} — ${c.colaborador?.nome || c.nome_destinatario}`)

      const { data: colabAtual } = await supabase.from('colaboradores')
        .select('analise_json').eq('id', c.colaborador_id).single()
      const analise_atual = colabAtual?.analise_json || {}
      if (analise_atual.disc_pct) continue // já tem, pula

      const { data: r } = await supabase.from('formulario_respostas')
        .select('pergunta_id, resposta_opcao, resposta_texto').eq('convite_id', c.id)
      if (!r || r.length === 0) continue

      const respostasMapa = {}
      r.forEach(item => { respostasMapa[item.pergunta_id] = item.resposta_opcao || item.resposta_texto })
      const calculo = calcularDISC(respostasMapa)
      if (calculo.total === 0) continue

      await supabase.from('colaboradores').update({
        analise_json: { ...analise_atual, disc_pct: calculo }
      }).eq('id', c.colaborador_id)
      corrigidos++
    }
    setCorrigindoTodos(false)
    setProgressoCorrecao('')
    alert(`Pronto! ${corrigidos} card(s) corrigido(s).`)
  }

  async function corrigirTodosComIA() {
    const candidatos = convites.filter(c => c.colaborador_id && c.status === 'respondido' && !c.resultado_ia)
    if (candidatos.length === 0) { alert('Ninguém pendente — todo mundo já tem resultado.'); return }
    if (!confirm(`Vai gerar a análise de IA pra ${candidatos.length} pessoa(s) que ainda estão sem resultado. Isso demora alguns segundos por pessoa. Continuar?`)) return

    setCorrigindoTodos(true)
    let corrigidos = 0, falhas = 0
    for (let i = 0; i < candidatos.length; i++) {
      const c = candidatos[i]
      setProgressoCorrecao(`${i + 1}/${candidatos.length} — ${c.colaborador?.nome || c.nome_destinatario}`)
      try {
        const { data: r } = await supabase.from('formulario_respostas')
          .select('*, pergunta:formulario_perguntas(texto, ordem)').eq('convite_id', c.id).order('pergunta(ordem)')
        if (!r || r.length === 0) continue

        const resultado = await analisarRespostasFormulario(formulario, perguntas, r, c.colaborador)
        await supabase.from('formulario_convites').update({ resultado_ia: resultado }).eq('id', c.id)

        const chave = formulario.titulo.toLowerCase().includes('disc') ? 'disc' : 'eneagrama'
        let disc_pct = null
        if (chave === 'disc') {
          const respostasMapa = {}
          r.forEach(item => { respostasMapa[item.pergunta_id] = item.resposta_opcao || item.resposta_texto })
          const calculo = calcularDISC(respostasMapa)
          if (calculo.total > 0) disc_pct = calculo
        }
        const { data: colabAtual } = await supabase.from('colaboradores').select('analise_json').eq('id', c.colaborador_id).single()
        const analise_atual = colabAtual?.analise_json || {}
        await supabase.from('colaboradores').update({
          analise_json: { ...analise_atual, [chave]: resultado, anotacoes: analise_atual.anotacoes, ...(disc_pct ? { disc_pct } : {}) }
        }).eq('id', c.colaborador_id)
        corrigidos++
      } catch (e) { falhas++ }
    }
    setCorrigindoTodos(false)
    setProgressoCorrecao('')
    await carregar()
    alert(`Pronto! ${corrigidos} gerado(s) com sucesso.${falhas > 0 ? ` ${falhas} falharam — tenta gerar individual pra esses.` : ''}`)
  }

  async function selecionarConvite(convite) {
    setSelecionado(convite)
    setConfirmDelete(false)

    const { data: r } = await supabase
      .from('formulario_respostas')
      .select('*, pergunta:formulario_perguntas(texto, ordem)')
      .eq('convite_id', convite.id)
      .order('pergunta(ordem)')
    setRespostas(r ?? [])

    // Carrega análise salva se existir
    if (convite.resultado_ia) {
      setAnalise(convite.resultado_ia)
    } else {
      setAnalise(null)
    }
  }

  // Salva (ou re-salva) um resultado já calculado na ficha do colaborador.
  // Usado tanto ao gerar a análise quanto ao vincular manualmente depois
  // (nesse segundo caso, o resultado pode já existir e só precisa "chegar" na ficha).
  async function salvarResultadoNaFicha(colaboradorId, resultado) {
    if (!colaboradorId || !resultado) return
    const { data: colabAtual } = await supabase
      .from('colaboradores').select('analise_json').eq('id', colaboradorId).single()
    const analise_atual = colabAtual?.analise_json || {}
    const chave = formulario.titulo.toLowerCase().includes('disc') ? 'disc' : 'eneagrama'

    // Calcula o disc_pct (percentuais) — é isso que o card visual da ficha lê.
    // Sem isso, o texto da análise salva mas o card some.
    let disc_pct = null
    if (chave === 'disc') {
      const respostasMapa = {}
      respostas.forEach(r => { respostasMapa[r.pergunta_id] = r.resposta_opcao || r.resposta_texto })
      const calculo = calcularDISC(respostasMapa)
      if (calculo.total > 0) disc_pct = calculo
    }

    await supabase.from('colaboradores').update({
      analise_json: {
        ...analise_atual,
        [chave]:   resultado,
        anotacoes: analise_atual.anotacoes,
        ...(disc_pct ? { disc_pct } : {}),
      }
    }).eq('id', colaboradorId)
  }

  async function gerarAnaliseIA(forcar = false) {
    if (!selecionado || respostas.length === 0) return
    if (selecionado.resultado_ia && !forcar) { setAnalise(selecionado.resultado_ia); return }

    setAnalisando(true)
    try {
      const resultado = await analisarRespostasFormulario(
        formulario, perguntas, respostas, selecionado.colaborador
      )
      setAnalise(resultado)

      // Salva resultado no convite para não precisar gerar de novo
      await supabase.from('formulario_convites')
        .update({ resultado_ia: resultado })
        .eq('id', selecionado.id)

      // Atualiza estado local
      setSelecionado(s => ({ ...s, resultado_ia: resultado }))

      // Busca colaborador_id atualizado
      const { data: conviteAtual } = await supabase
        .from('formulario_convites').select('colaborador_id').eq('id', selecionado.id).single()
      await salvarResultadoNaFicha(conviteAtual?.colaborador_id, resultado)
    } catch (e) { alert('Erro: ' + e.message) }
    setAnalisando(false)
  }

  async function deletarResposta() {
    if (!selecionado) return
    setDeletando(true)
    await supabase.from('formulario_respostas').delete().eq('convite_id', selecionado.id)
    await supabase.from('formulario_convites').delete().eq('id', selecionado.id)
    setSelecionado(null); setRespostas([]); setAnalise(null); setConfirmDelete(false)
    await carregar()
    setDeletando(false)
  }

  async function vincularColaborador(colaboradorId) {
    await supabase.from('formulario_convites')
      .update({ colaborador_id: colaboradorId || null }).eq('id', selecionado.id)
    const { data: atualizado } = await supabase
      .from('formulario_convites')
      .select('*, colaborador:colaboradores(id, nome, cargo, departamento, whatsapp)')
      .eq('id', selecionado.id).single()
    if (atualizado) setSelecionado(atualizado)

    // Se a análise já tinha sido calculada antes (só faltava o vínculo),
    // empurra ela pra ficha agora — sem precisar clicar em "gerar" de novo
    if (colaboradorId && atualizado?.resultado_ia) {
      await salvarResultadoNaFicha(colaboradorId, atualizado.resultado_ia)
    }

    await carregar()
  }

  const respondidos = convites.filter(c => c.status === 'respondido').length

  return (
    <div className={styles.page}>
      <button className={styles.voltar} onClick={() => navigate('/formularios')}>← Voltar</button>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{formulario?.titulo}</h1>
          <p className={styles.subtitle}>{respondidos} respondidos · {convites.length} total</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {formulario?.titulo?.toLowerCase().includes('disc') && (
            <button onClick={corrigirTodosSemPct} disabled={corrigindoTodos}
              style={{ padding: '9px 16px', borderRadius: 8, border: 'none', background: '#1E2B4A', color: '#fff',
                fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', opacity: corrigindoTodos ? 0.6 : 1 }}>
              {corrigindoTodos ? `Corrigindo... ${progressoCorrecao}` : '🔧 Corrigir cards vazios (rápido, sem IA)'}
            </button>
          )}
          {formulario?.tipo === 'comportamental' && (
            <button onClick={corrigirTodosComIA} disabled={corrigindoTodos}
              style={{ padding: '9px 16px', borderRadius: 8, border: '1px solid #1E2B4A', background: 'transparent', color: '#1E2B4A',
                fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', opacity: corrigindoTodos ? 0.6 : 1 }}>
              {corrigindoTodos ? `Gerando... ${progressoCorrecao}` : '🤖 Gerar quem falta (com IA)'}
            </button>
          )}
        </div>
      </div>

      <div className={styles.layout}>
        <div className={styles.lista}>
          <p className={styles.listaHeader}>Respostas recebidas</p>
          {loading ? <p className={styles.estado}>Carregando...</p>
          : convites.length === 0 ? <p className={styles.estado}>Nenhuma resposta ainda.</p>
          : convites.map(c => (
            <button key={c.id}
              className={`${styles.listaItem} ${selecionado?.id === c.id ? styles.listaAtivo : ''} ${c.status !== 'respondido' ? styles.listaPendente : ''}`}
              onClick={() => c.status === 'respondido' && selecionarConvite(c)}
              disabled={c.status !== 'respondido'}
            >
              <div className={styles.listaAvatar}>
                {iniciais(c.colaborador?.nome || c.nome_destinatario || '?')}
              </div>
              <div className={styles.listaInfo}>
                <span className={styles.listaNome}>
                  {c.colaborador?.nome || c.nome_destinatario || 'Externo'}
                </span>
                <span className={styles.listaDept}>
                  {c.colaborador?.departamento || c.email_destinatario || '—'}
                </span>
                <div className={styles.listaFlags}>
                  {c.colaborador_id && <span className={styles.listaVinculo}>🔗 vinculado</span>}
                  {c.resultado_ia && <span className={styles.listaIASalva}>✓ IA salva</span>}
                </div>
              </div>
              <span className={`${styles.badge} ${styles['badge_' + c.status]}`}>
                {c.status === 'respondido' ? '✓' : '⏳'}
              </span>
            </button>
          ))}
        </div>

        {!selecionado ? (
          <div className={styles.vazio}><p>Selecione uma resposta para visualizar</p></div>
        ) : (
          <div className={styles.painel}>
            <div className={styles.painelHeader}>
              <div>
                <h2 className={styles.painelNome}>
                  {selecionado.colaborador?.nome || selecionado.nome_destinatario}
                </h2>
                <p className={styles.painelCargo}>
                  {selecionado.colaborador?.cargo} {selecionado.colaborador?.departamento && `· ${selecionado.colaborador.departamento}`}
                </p>
                <p className={styles.painelData}>Respondido em {formatarData(selecionado.respondido_em)}</p>
                {selecionado.email_destinatario && (
                  <p className={styles.painelWpp}>📱 {selecionado.email_destinatario}</p>
                )}
              </div>
              <div className={styles.painelAcoes}>
                <button className={styles.btnIA} onClick={() => gerarAnaliseIA(true)} disabled={analisando}>
                  {analisando ? '⏳ Analisando...' : selecionado.resultado_ia ? '🔄 Regerar IA' : '🤖 Interpretar com IA'}
                </button>
                {selecionado.colaborador_id && (
                  <button className={styles.btnVerFicha}
                    onClick={() => navigate(`/colaboradores/${selecionado.colaborador_id}`)}>
                    Ver ficha
                  </button>
                )}
              </div>
            </div>

            <VinculoColaborador convite={selecionado} onVincular={vincularColaborador} />

            {/* Análise IA — carrega automaticamente se existir */}
            {analise ? (
              <div className={styles.analiseBox}>
                <div className={styles.analiseBoxHeader}>
                  <p className={styles.secaoTitulo}>
                    {formulario?.titulo?.toLowerCase().includes('disc') ? '📊 Perfil DISC' : '🔮 Perfil Eneagrama'}
                  </p>
                  {selecionado.resultado_ia && (
                    <span className={styles.iaSalvaTag}>✓ Resultado salvo</span>
                  )}
                </div>
                {analise.perfil_predominante && (
                  <div className={styles.perfilDestaque}>
                    <span className={styles.perfilLabel}>Perfil predominante</span>
                    <span className={styles.perfilValor}>{analise.perfil_predominante}</span>
                  </div>
                )}
                {analise.descricao && <p className={styles.analiseTexto}>{analise.descricao}</p>}
                {analise.pontos_fortes?.length > 0 && (
                  <div className={styles.chips}>
                    <span className={styles.chipsLabel}>Pontos fortes:</span>
                    {analise.pontos_fortes.map((p, i) => <span key={i} className={styles.chipVerde}>{p}</span>)}
                  </div>
                )}
                {analise.pontos_atencao?.length > 0 && (
                  <div className={styles.chips}>
                    <span className={styles.chipsLabel}>Pontos de atenção:</span>
                    {analise.pontos_atencao.map((p, i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}
                  </div>
                )}
                {analise.recomendacao_gestao && (
                  <div className={styles.recBox}>
                    <p className={styles.recLabel}>Recomendação para gestão</p>
                    <p className={styles.recTexto}>{analise.recomendacao_gestao}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className={styles.semAnalise}>
                <p>Nenhuma análise gerada ainda.</p>
                <button className={styles.btnIA} onClick={() => gerarAnaliseIA(false)} disabled={analisando}>
                  {analisando ? '⏳ Analisando...' : '🤖 Gerar análise com IA'}
                </button>
              </div>
            )}

            <div className={styles.respostasLista}>
              <p className={styles.secaoTitulo}>Respostas ({respostas.length})</p>
              {respostas.map((r, i) => (
                <div key={r.id} className={styles.respostaItem}>
                  <p className={styles.respostaPergunta}>
                    <span className={styles.respostaNum}>{i + 1}</span>
                    {r.pergunta?.texto}
                  </p>
                  <p className={styles.respostaResposta}>
                    {r.resposta_opcao || r.resposta_texto || r.resposta_numero || '—'}
                  </p>
                </div>
              ))}
            </div>

            <div className={styles.deleteArea}>
              {!confirmDelete ? (
                <button className={styles.btnDelete} onClick={() => setConfirmDelete(true)}>
                  🗑 Excluir esta resposta
                </button>
              ) : (
                <div className={styles.confirmDelete}>
                  <p>Tem certeza? Remove todas as respostas deste envio.</p>
                  <div className={styles.confirmAcoes}>
                    <button className={styles.btnDeleteConfirm} onClick={deletarResposta} disabled={deletando}>
                      {deletando ? 'Excluindo...' : 'Sim, excluir'}
                    </button>
                    <button className={styles.btnCancelar} onClick={() => setConfirmDelete(false)}>Cancelar</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function VinculoColaborador({ convite, onVincular }) {
  const [editando, setEditando]       = useState(false)
  const [colaboradores, setColaboradores] = useState([])
  const [busca, setBusca]             = useState('')
  const [salvando, setSalvando]       = useState(false)

  async function abrirVinculo() {
    setEditando(true)
    const { data } = await supabase.from('colaboradores').select('id, nome, departamento')
      .eq('status', 'ativo').order('nome')
    setColaboradores(data ?? [])
  }

  async function salvar(id) {
    setSalvando(true); await onVincular(id); setEditando(false); setSalvando(false)
  }

  const filtrados = colaboradores.filter(c =>
    c.nome.toLowerCase().includes(busca.toLowerCase()) ||
    (c.departamento || '').toLowerCase().includes(busca.toLowerCase())
  )

  return (
    <div className={styles.vinculoBox}>
      <div className={styles.vinculoHeader}>
        <span className={styles.vinculoLabel}>Vínculo com colaborador</span>
        {convite.colaborador ? (
          <div className={styles.vinculoAtual}>
            <span className={styles.vinculoNome}>🔗 {convite.colaborador.nome}</span>
            <button className={styles.btnVinculoEditar} onClick={abrirVinculo}>Alterar</button>
            <button className={styles.btnVinculoRemover} onClick={() => salvar(null)}>✕</button>
          </div>
        ) : (
          <button className={styles.btnVincular} onClick={abrirVinculo}>+ Vincular colaborador</button>
        )}
      </div>
      {editando && (
        <div className={styles.vinculoSearch}>
          <input className={styles.vinculoBusca} placeholder="Buscar colaborador..."
            value={busca} onChange={e => setBusca(e.target.value)} autoFocus />
          <div className={styles.vinculoLista}>
            {filtrados.slice(0, 8).map(c => (
              <button key={c.id} className={styles.vinculoItem} onClick={() => salvar(c.id)}>
                <span className={styles.vinculoItemNome}>{c.nome}</span>
                <span className={styles.vinculoItemDept}>{c.departamento}</span>
              </button>
            ))}
          </div>
          <button className={styles.btnCancelar} onClick={() => setEditando(false)}>Cancelar</button>
        </div>
      )}
    </div>
  )
}

function iniciais(nome) { return (nome||'?').split(' ').slice(0,2).map(n=>n[0]).join('').toUpperCase() }
function formatarData(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('pt-BR', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })
}