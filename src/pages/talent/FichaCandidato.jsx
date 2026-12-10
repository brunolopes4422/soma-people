import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { analisarCandidato, analisarCandidatoCompleto, analisarEneagramaDeRespostasSalvas } from '../../lib/iaService'
import { calcularDISC, DISC_INFO } from '../../lib/discService'
import RespostasTestes from '../../components/talent/RespostasTestes'
import styles from './FichaCandidato.module.css'

const FUNIL = [
  { id: 'novo',       label: 'Novo',              cor: 'purple' },
  { id: 'analisado',  label: 'Analisando',        cor: 'blue'   },
  { id: 'aprovado',   label: 'Banco de talentos', cor: 'green'  },
  { id: 'convertido', label: 'Contratado',        cor: 'teal'   },
  { id: 'rejeitado',  label: 'Rejeitado',         cor: 'red'    },
]



export default function FichaCandidato() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { perfil: userPerfil } = useAuth()

  const [candidato, setCandidato]     = useState(null)
  const [aba, setAba]                 = useState('perfil')
  const [loading, setLoading]         = useState(true)
  const [salvando, setSalvando]       = useState(false)
  const [analisando, setAnalisando]   = useState(false)
  const [recuperando, setRecuperando] = useState(false)
  const [erroRecuperar, setErroRecuperar] = useState('')
  const [gerandoCompleta, setGerandoCompleta] = useState(false)
  const [analiseCompleta, setAnaliseCompleta] = useState(null)
  const [contatos, setContatos]       = useState([])
  const [novoContato, setNovoContato] = useState('')
  const [editandoContato, setEditandoContato] = useState(null)
  const [textoEdicao, setTextoEdicao] = useState('')
  const [pdfUrl, setPdfUrl]           = useState(null)
  const [form, setForm]               = useState(null)
  const [convertendo, setConvertendo] = useState(false)
  const [modalConverter, setModalConverter] = useState(false)
  const [dataInicio, setDataInicio]   = useState('')
  const [formularios, setFormularios] = useState([])
  const [convitesCandidato, setConvitesCandidato] = useState([])
  const [gerandoLink, setGerandoLink] = useState(false)
  const [linkCopiado, setLinkCopiado] = useState(null)

  useEffect(() => { carregar() }, [id])

  async function carregar() {
    setLoading(true)
    const { data: c } = await supabase.from('candidatos').select('*').eq('id', id).single()
    setCandidato(c)
    setAnaliseCompleta(c?.analise_json?.analise_completa || null)
    setForm({
      nome: c.nome, email: c.email, telefone: c.telefone || '',
      linkedin: c.linkedin || '', nivel: c.nivel || 'medio',
      area_indicada: c.analise_json?.area_indicada || '',
      perfil: c.analise_json?.perfil || '',
      habilidades: (c.analise_json?.habilidades || []).join(', '),
      pontos_fracos: (c.analise_json?.pontos_fracos || []).join(', '),
      status: c.status || 'novo',
    })
    try { const parsed = JSON.parse(c.notas_admin || '[]'); if (Array.isArray(parsed)) setContatos(parsed) } catch { setContatos([]) }
    if (c.curriculo_url) {
      try { const { data } = await supabase.storage.from('curriculos').createSignedUrl(c.curriculo_url, 3600); if (data?.signedUrl) setPdfUrl(data.signedUrl) } catch {}
    }
    const { data: forms } = await supabase.from('formularios').select('id, titulo, tipo').eq('ativo', true).order('titulo')
    setFormularios(forms ?? [])
    const { data: convites } = await supabase.from('formulario_convites')
      .select('*, formulario:formularios(titulo), resultado_ia').eq('candidato_id', id).order('created_at', { ascending: false })
    setConvitesCandidato(convites ?? [])
    setLoading(false)
  }

  function atualizar(campo, valor) { setForm(f => ({ ...f, [campo]: valor })) }

  async function salvar() {
    setSalvando(true)
    const analise_json = { ...(candidato.analise_json || {}), area_indicada: form.area_indicada, perfil: form.perfil, habilidades: form.habilidades.split(',').map(h=>h.trim()).filter(Boolean), pontos_fracos: form.pontos_fracos.split(',').map(p=>p.trim()).filter(Boolean) }
    await supabase.from('candidatos').update({ nome: form.nome, email: form.email, telefone: form.telefone, linkedin: form.linkedin, nivel: form.nivel, analise_json, status: form.status }).eq('id', id)
    await carregar(); setSalvando(false)
  }

  async function mudarStatus(novoStatus) {
    const confirmacoes = {
      rejeitado:  `Tem certeza que deseja REJEITAR ${candidato?.nome}? O candidato sairá do processo ativo.`,
      convertido: `Marcar ${candidato?.nome} como contratado?`,
    }
    if (confirmacoes[novoStatus] && !window.confirm(confirmacoes[novoStatus])) return
    await supabase.from('candidatos').update({ status: novoStatus }).eq('id', id)
    setForm(f => ({ ...f, status: novoStatus })); await carregar()
  }

  const ehAprendiz = candidato?.analise_json?.setor_pretendido === 'Jovem Aprendiz'
    || candidato?.analise_json?.marcado_aprendiz === true

  async function alternarAprendiz() {
    const novaAnalise = {
      ...(candidato.analise_json || {}),
      marcado_aprendiz: !ehAprendiz,
    }
    await supabase.from('candidatos').update({ analise_json: novaAnalise }).eq('id', id)
    await carregar()
  }

  async function adicionarContato() {
    if (!novoContato.trim()) return
    const novos = [...contatos, { texto: novoContato, autor: userPerfil?.nome, data: new Date().toISOString() }]
    await supabase.from('candidatos').update({ notas_admin: JSON.stringify(novos) }).eq('id', id)
    setContatos(novos); setNovoContato('')
  }

  async function excluirContato(idx) {
    if (!window.confirm('Excluir este registro de contato?')) return
    const novos = contatos.filter((_, i) => i !== idx)
    await supabase.from('candidatos').update({ notas_admin: JSON.stringify(novos) }).eq('id', id)
    setContatos(novos)
    if (editandoContato === idx) setEditandoContato(null)
  }

  async function salvarEdicaoContato(idx) {
    if (!textoEdicao.trim()) return
    const novos = contatos.map((c, i) => i === idx ? { ...c, texto: textoEdicao } : c)
    await supabase.from('candidatos').update({ notas_admin: JSON.stringify(novos) }).eq('id', id)
    setContatos(novos); setEditandoContato(null); setTextoEdicao('')
  }

  async function analisarComIA() {
    setAnalisando(true)
    try {
      const resultado = await analisarCandidato({ curriculo: candidato.curriculo_texto || '', respostas: candidato.respostas_json })
      setForm(f => ({ ...f, nivel: resultado.nivel, area_indicada: resultado.area_indicada, perfil: resultado.perfil, habilidades: (resultado.habilidades || []).join(', '), pontos_fracos: (resultado.pontos_fracos || []).join(', ') }))
    } catch (e) { alert('Erro: ' + e.message) }
    setAnalisando(false)
  }

  async function gerarAnaliseCompleta() {
    setGerandoCompleta(true)
    try {
      const resultado = await analisarCandidatoCompleto(candidato)
      const analise_json = { ...(candidato.analise_json || {}), analise_completa: resultado }
      await supabase.from('candidatos').update({ analise_json }).eq('id', id)
      setAnaliseCompleta(resultado)
      await carregar()
    } catch (e) { alert('Erro ao gerar análise: ' + e.message) }
    setGerandoCompleta(false)
  }

  // Recupera o resultado do Eneagrama a partir das respostas já salvas
  // (caso a IA tenha falhado no momento do cadastro original)
  async function recuperarEneagrama() {
    if (!itensEneagramaSalvos) return
    setRecuperando(true); setErroRecuperar('')
    try {
      const resultado = await analisarEneagramaDeRespostasSalvas(candidato.nome, itensEneagramaSalvos)
      const analise_json = { ...(candidato.analise_json || {}), eneagrama: resultado }
      await supabase.from('candidatos').update({ analise_json }).eq('id', id)
      await carregar()
    } catch (e) {
      setErroRecuperar(e.message || 'Falha ao gerar. Tente novamente em instantes.')
    }
    setRecuperando(false)
  }

  async function gerarLinkFormulario(formularioId) {
    setGerandoLink(formularioId)
    try {
      const { data: convite } = await supabase.from('formulario_convites').insert({ formulario_id: formularioId, candidato_id: id, nome_destinatario: candidato.nome, email_destinatario: candidato.email || candidato.telefone, expira_em: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() }).select().single()
      if (convite) { navigator.clipboard.writeText(`${window.location.origin}/f/${convite.token}`); setLinkCopiado(convite.id); setTimeout(() => setLinkCopiado(null), 3000); await carregar() }
    } catch (e) { alert('Erro: ' + e.message) }
    setGerandoLink(null)
  }

  async function copiarLink(token, conviteId) {
    navigator.clipboard.writeText(`${window.location.origin}/f/${token}`)
    setLinkCopiado(conviteId); setTimeout(() => setLinkCopiado(null), 2000)
  }

  async function converter() {
    if (!dataInicio) { alert('Informe a data de início.'); return }
    setConvertendo(true)
    const { data: colab } = await supabase.from('colaboradores').insert({ nome: candidato.nome, email: candidato.email, whatsapp: candidato.telefone, cargo: form.area_indicada, data_admissao: dataInicio, analise_json: candidato.analise_json, status: 'ativo' }).select().single()
    if (colab) { await supabase.from('candidatos').update({ status: 'convertido', colaborador_id: colab.id }).eq('id', id); navigate(`/colaboradores/${colab.id}`) }
    setConvertendo(false)
  }

  if (loading) return <p className={styles.estado}>Carregando...</p>
  if (!candidato) return <p className={styles.estado}>Candidato não encontrado.</p>

  const analise = candidato.analise_json || {}
  const disc = analise.disc
  const eneagrama = analise.eneagrama
  // Respostas cruas do teste de Eneagrama, se foram salvas (permite recuperar o resultado)
  const testeEneaSalvo = (analise.respostas_testes || []).find(t => t.titulo?.toLowerCase().includes('eneagrama'))
  const itensEneagramaSalvos = testeEneaSalvo?.itens?.length > 0 ? testeEneaSalvo.itens : null
  // DISC em percentuais: usa o salvo ou recalcula das respostas do teste
  const discPct = analise.disc_pct && analise.disc_pct.total > 0
    ? analise.disc_pct
    : null
  const temComportamental = disc || eneagrama
  const temAnaliseCompleta = !!analiseCompleta

  const ABAS = [
    { id: 'perfil',         label: 'Perfil' },
    { id: 'analise',        label: temAnaliseCompleta ? '🧠 Análise completa ✓' : '🧠 Análise completa' },
    { id: 'comportamental', label: 'Comportamental' + (temComportamental ? ' ✓' : '') },
    { id: 'respostas',      label: 'Respostas' },
    { id: 'formularios',    label: `Formulários (${convitesCandidato.length})` },
    { id: 'contatos',       label: `Contatos (${contatos.length})` },
  ]

  const fitCor = analiseCompleta?.fit_vaga?.nivel_compatibilidade === 'Alto' ? 'green'
    : analiseCompleta?.fit_vaga?.nivel_compatibilidade === 'Médio' ? 'amber' : 'red'

  const decisaoCor = analiseCompleta?.recomendacao_final?.decisao?.includes('Avançar') ? 'green'
    : analiseCompleta?.recomendacao_final?.decisao?.includes('Banco') ? 'amber' : 'red'

  return (
    <div className={styles.page}>
      <button className={styles.voltar} onClick={() => navigate('/talentos')}>← Banco de talentos</button>

      <div className={styles.cabecalho}>
        <div className={styles.avatar}>{iniciais(candidato.nome)}</div>
        <div className={styles.cabecalhoInfo}>
          <h1 className={styles.nome}>{candidato.nome}</h1>
          <p className={styles.meta}>{candidato.email}{candidato.telefone && ` · ${candidato.telefone}`}</p>
          {candidato.analise_json?.setor_pretendido && (
            <span className={styles.cargoPretendido}>🎯 Quer trabalhar em: {candidato.analise_json.setor_pretendido}</span>
          )}
          {candidato.analise_json?.area_indicada && (
            <span className={styles.areaIndicadaIA}>Sugestão IA: {candidato.analise_json.area_indicada}</span>
          )}
          <div className={styles.tags}>
            {candidato.nivel && <span className={styles.tag}>{candidato.nivel}</span>}
            {temComportamental && <span className={styles.tagComportamental}>🧠 Perfil completo</span>}
            {temAnaliseCompleta && <span className={styles.tagAnalise}>📊 Análise gerada</span>}
          </div>
        </div>
        <div className={styles.acoesCabecalho}>
          {pdfUrl && <button className={styles.btnPDF} onClick={() => window.open(pdfUrl, '_blank')}>📄 Ver currículo</button>}
          {discPct && <button className={styles.btnPDF} onClick={() => window.open(`/relatorio-disc/candidato/${candidato.id}`, '_blank')}>📊 Relatório DISC</button>}
          {form?.status === 'aprovado' && <button className={styles.btnContratar} onClick={() => setModalConverter(true)}>✓ Contratar</button>}
        </div>
      </div>

      <div className={styles.funil}>
        {FUNIL.filter(f => f.id !== 'convertido').map(etapa => (
          <button key={etapa.id}
            className={`${styles.etapa} ${form?.status === etapa.id ? styles['etapaAtiva_' + etapa.cor] : ''}`}
            onClick={() => mudarStatus(etapa.id)}>{etapa.label}</button>
        ))}
        <button
          className={`${styles.etapa} ${ehAprendiz ? styles.etapaAprendiz : ''}`}
          onClick={alternarAprendiz}
          title="Marcar/desmarcar como Jovem Aprendiz">
          🎓 {ehAprendiz ? 'Aprendiz ✓' : 'Aprendiz'}
        </button>
      </div>

      <div className={styles.abas}>
        {ABAS.map(a => (
          <button key={a.id}
            className={`${styles.aba} ${aba === a.id ? styles.abaAtiva : ''}`}
            onClick={() => setAba(a.id)}>{a.label}</button>
        ))}
      </div>

      <div className={styles.conteudo}>

        {/* ABA PERFIL */}
        {aba === 'perfil' && (
          <div className={styles.secao}>
            <div className={styles.grid2}>
              <Campo label="Nome" valor={form.nome} onChange={v => atualizar('nome', v)} editavel />
              <Campo label="Email" valor={form.email} onChange={v => atualizar('email', v)} editavel />
              <Campo label="Telefone" valor={form.telefone} onChange={v => atualizar('telefone', v)} editavel />
              <Campo label="LinkedIn" valor={form.linkedin} onChange={v => atualizar('linkedin', v)} editavel />
              <CampoSelect label="Nível" valor={form.nivel} onChange={v => atualizar('nivel', v)}
                opcoes={[['iniciante','Iniciante'],['medio','Médio'],['avancado','Avançado']]} />
              <Campo label="Área indicada" valor={form.area_indicada} onChange={v => atualizar('area_indicada', v)} editavel />
            </div>
            <div className={styles.campo}><label>Perfil comportamental</label><textarea rows={3} value={form.perfil} onChange={e => atualizar('perfil', e.target.value)} /></div>
            <div className={styles.grid2}>
              <div className={styles.campo}><label>Habilidades (vírgula)</label><textarea rows={2} value={form.habilidades} onChange={e => atualizar('habilidades', e.target.value)} /></div>
              <div className={styles.campo}><label>Pontos fracos (vírgula)</label><textarea rows={2} value={form.pontos_fracos} onChange={e => atualizar('pontos_fracos', e.target.value)} /></div>
            </div>
            <div className={styles.acoes}>
              <button className={styles.btnSalvar} onClick={salvar} disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar alterações'}</button>
              <button className={styles.btnIA} onClick={analisarComIA} disabled={analisando}>{analisando ? '⏳ Analisando...' : '🤖 Reanalisar com IA'}</button>
            </div>
          </div>
        )}

        {/* ABA ANÁLISE COMPLETA */}
        {aba === 'analise' && (
          <div className={styles.secao}>
            {!analiseCompleta ? (
              <div className={styles.analiseVazia}>
                <p className={styles.analiseVaziaTitulo}>🧠 Análise completa do candidato</p>
                <p className={styles.analiseVaziaDesc}>
                  Gere um dossiê analítico completo cruzando as respostas da entrevista, perfil DISC e Eneagrama.
                  O resultado fica salvo e pode ser consultado a qualquer momento.
                </p>
                <div className={styles.analiseVaziaItens}>
                  <span>✓ Resumo executivo do perfil</span>
                  <span>✓ Fit com vagas disponíveis</span>
                  <span>✓ Análise comportamental cruzada</span>
                  <span>✓ Pontos fortes e de atenção</span>
                  <span>✓ Diferenciais identificados</span>
                  <span>✓ Recomendação final com próximos passos</span>
                </div>
                <button className={styles.btnGerarAnalise} onClick={gerarAnaliseCompleta} disabled={gerandoCompleta}>
                  {gerandoCompleta ? '⏳ Gerando análise...' : '🧠 Gerar análise completa'}
                </button>
              </div>
            ) : (
              <div className={styles.analiseConteudo}>

                {/* Header com botão reanalisar */}
                <div className={styles.analiseHeader}>
                  <p className={styles.analiseTituloPrincipal}>🧠 Dossiê do candidato</p>
                  <button className={styles.btnReanalisar} onClick={gerarAnaliseCompleta} disabled={gerandoCompleta}>
                    {gerandoCompleta ? '⏳ Gerando...' : '🔄 Reanalisar'}
                  </button>
                </div>

                {/* Resumo executivo */}
                {analiseCompleta.resumo_executivo && (
                  <div className={styles.analiseResumo}>
                    <p className={styles.analiseSecTitulo}>Resumo executivo</p>
                    <p className={styles.analiseTexto}>{analiseCompleta.resumo_executivo}</p>
                  </div>
                )}

                {/* Fit e Recomendação */}
                <div className={styles.analiseGrid2}>
                  {analiseCompleta.fit_vaga && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>🎯 Fit com a vaga</p>
                      <div className={styles.fitHeader}>
                        <span className={styles.fitArea}>{analiseCompleta.fit_vaga.area_recomendada}</span>
                        <span className={`${styles.fitBadge} ${styles['fit_' + fitCor]}`}>
                          {analiseCompleta.fit_vaga.nivel_compatibilidade}
                        </span>
                      </div>
                      <p className={styles.analiseTextoSm}>{analiseCompleta.fit_vaga.justificativa}</p>
                    </div>
                  )}

                  {analiseCompleta.recomendacao_final && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>✅ Recomendação final</p>
                      <span className={`${styles.decisaoBadge} ${styles['decisao_' + decisaoCor]}`}>
                        {analiseCompleta.recomendacao_final.decisao}
                      </span>
                      <p className={styles.analiseTextoSm}>{analiseCompleta.recomendacao_final.justificativa}</p>
                      {analiseCompleta.recomendacao_final.proximos_passos && (
                        <p className={styles.proximosPasso}>
                          <strong>Próximos passos:</strong> {analiseCompleta.recomendacao_final.proximos_passos}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Pontos fortes e de atenção */}
                <div className={styles.analiseGrid2}>
                  {analiseCompleta.pontos_fortes?.length > 0 && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>💪 Pontos fortes</p>
                      <div className={styles.chipCol}>
                        {analiseCompleta.pontos_fortes.map((p,i) => <span key={i} className={styles.chipVerde}>{p}</span>)}
                      </div>
                    </div>
                  )}
                  {analiseCompleta.pontos_atencao?.length > 0 && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>⚠️ Pontos de atenção</p>
                      <div className={styles.chipCol}>
                        {analiseCompleta.pontos_atencao.map((p,i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}
                      </div>
                    </div>
                  )}
                </div>

                {/* Diferenciais e Riscos */}
                <div className={styles.analiseGrid2}>
                  {analiseCompleta.diferenciais?.length > 0 && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>⭐ Diferenciais</p>
                      <div className={styles.chipCol}>
                        {analiseCompleta.diferenciais.map((d,i) => <span key={i} className={styles.chipAzul}>{d}</span>)}
                      </div>
                    </div>
                  )}
                  {analiseCompleta.riscos?.length > 0 && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>🚨 Riscos</p>
                      <div className={styles.chipCol}>
                        {analiseCompleta.riscos.map((r,i) => <span key={i} className={styles.chipVermelho}>{r}</span>)}
                      </div>
                    </div>
                  )}
                </div>

                {/* Perfil comportamental */}
                {analiseCompleta.perfil_comportamental && (
                  <div className={styles.analiseBox}>
                    <p className={styles.analiseSecTitulo}>🧩 Perfil comportamental</p>
                    <p className={styles.analiseTexto}>{analiseCompleta.perfil_comportamental.descricao}</p>
                    <div className={styles.analiseGrid2} style={{marginTop:'10px'}}>
                      {[
                        ['Estilo de trabalho', analiseCompleta.perfil_comportamental.estilo_trabalho],
                        ['Como motivar', analiseCompleta.perfil_comportamental.como_motivar],
                        ['Como comunicar', analiseCompleta.perfil_comportamental.como_comunicar],
                        ['Ambiente ideal', analiseCompleta.perfil_comportamental.ambiente_ideal],
                      ].map(([label, valor]) => valor ? (
                        <div key={label} className={styles.infoItem}>
                          <span className={styles.infoLabel}>{label}</span>
                          <span className={styles.infoValor}>{valor}</span>
                        </div>
                      ) : null)}
                    </div>
                  </div>
                )}

                {/* Análise entrevista */}
                {analiseCompleta.analise_entrevista && (
                  <div className={styles.analiseBox}>
                    <p className={styles.analiseSecTitulo}>💬 Análise das respostas</p>
                    <p className={styles.analiseTexto}>{analiseCompleta.analise_entrevista}</p>
                  </div>
                )}

                {/* Análise comportamental */}
                {analiseCompleta.analise_comportamental && (
                  <div className={styles.analiseBox}>
                    <p className={styles.analiseSecTitulo}>📊 Cruzamento DISC × Eneagrama</p>
                    <p className={styles.analiseTexto}>{analiseCompleta.analise_comportamental}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ABA COMPORTAMENTAL */}
        {aba === 'comportamental' && (
          <div className={styles.secao}>
            {!disc && !eneagrama && !discPct ? (
              <div className={styles.semComportamental}>
                <p>🧠 Nenhum perfil comportamental registrado ainda.</p>
                <p>O candidato precisará responder o DISC e o Eneagrama pelo formulário "Trabalhe Conosco" ou por link individual.</p>
              </div>
            ) : (
              <>
                {discPct && (
                  <div className={styles.discPainel}>
                    <div className={styles.discPainelHeader}>
                      <span className={styles.discPainelTitulo}>📊 Perfil DISC</span>
                      <span className={styles.discPainelPred}>
                        Predominante: <strong style={{color: DISC_INFO[discPct.predominante]?.cor}}>{DISC_INFO[discPct.predominante]?.nome}</strong>
                      </span>
                    </div>
                    <div className={styles.discBarras}>
                      {['D','I','S','C'].map(letra => (
                        <div key={letra} className={styles.discBarraRow}>
                          <span className={styles.discBarraLetra} style={{color: DISC_INFO[letra].cor}}>{letra}</span>
                          <span className={styles.discBarraNome}>{DISC_INFO[letra].nome}</span>
                          <div className={styles.discBarraTrilho}>
                            <div className={styles.discBarraFill} style={{width: (discPct[letra]||0)+'%', background: DISC_INFO[letra].cor}} />
                          </div>
                          <span className={styles.discBarraPct}>{discPct[letra]||0}%</span>
                        </div>
                      ))}
                    </div>
                    <div className={styles.discTraits}>
                      {['D','I','S','C'].map(letra => (
                        <div key={letra} className={styles.discTraitItem}>
                          <span className={styles.discTraitLetra} style={{background: DISC_INFO[letra].cor}}>{letra}</span>
                          <span className={styles.discTraitTexto}>{DISC_INFO[letra].traits}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {disc && (
                  <div className={styles.testeBox}>
                    <div className={styles.testeTitulo}><span>📊 DISC — análise detalhada</span><span className={styles.testePerfilTag}>{disc.perfil_predominante}</span></div>
                    {disc.perfil_secundario && <p className={styles.testeSecundario}>Secundário: {disc.perfil_secundario}</p>}
                    {disc.descricao && <p className={styles.testeDesc}>{disc.descricao}</p>}
                    <div className={styles.testeColunas}>
                      {disc.pontos_fortes?.length > 0 && <div><p className={styles.testeSubtitulo}>Pontos fortes</p><div className={styles.chipRow}>{disc.pontos_fortes.map((p,i) => <span key={i} className={styles.chipVerde}>{p}</span>)}</div></div>}
                      {disc.pontos_atencao?.length > 0 && <div><p className={styles.testeSubtitulo}>Pontos de atenção</p><div className={styles.chipRow}>{disc.pontos_atencao.map((p,i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}</div></div>}
                    </div>
                    {disc.recomendacao_gestao && <div className={styles.recBox}><p className={styles.recLabel}>Recomendação para gestão</p><p className={styles.recTexto}>{disc.recomendacao_gestao}</p></div>}
                  </div>
                )}
                {eneagrama && (
                  <div className={styles.testeBox}>
                    <div className={styles.testeTitulo}><span>🔮 Eneagrama</span><span className={styles.testePerfilTagEnea}>{eneagrama.perfil_predominante}</span></div>
                    {eneagrama.asa && <p className={styles.testeSecundario}>Asa: {eneagrama.asa}</p>}
                    {eneagrama.descricao && <p className={styles.testeDesc}>{eneagrama.descricao}</p>}
                    <div className={styles.testeColunas}>
                      {eneagrama.pontos_fortes?.length > 0 && <div><p className={styles.testeSubtitulo}>Pontos fortes</p><div className={styles.chipRow}>{eneagrama.pontos_fortes.map((p,i) => <span key={i} className={styles.chipVerde}>{p}</span>)}</div></div>}
                      {eneagrama.pontos_atencao?.length > 0 && <div><p className={styles.testeSubtitulo}>Pontos de atenção</p><div className={styles.chipRow}>{eneagrama.pontos_atencao.map((p,i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}</div></div>}
                    </div>
                    {eneagrama.motivacao_central && <div className={styles.recBox}><p className={styles.recLabel}>Motivação central</p><p className={styles.recTexto}>{eneagrama.motivacao_central}</p></div>}
                    {eneagrama.recomendacao_gestao && <div className={styles.recBox}><p className={styles.recLabel}>Recomendação para gestão</p><p className={styles.recTexto}>{eneagrama.recomendacao_gestao}</p></div>}
                  </div>
                )}

                {/* Eneagrama faltando, mas as respostas do teste foram salvas — permite recuperar */}
                {!eneagrama && itensEneagramaSalvos && (
                  <div className={styles.testeBoxFaltante}>
                    <p className={styles.faltanteTitulo}>⚠️ Eneagrama não processado</p>
                    <p className={styles.faltanteTexto}>
                      O candidato respondeu ao teste, mas o resultado não foi gerado na época
                      (provavelmente por instabilidade da IA). As respostas estão salvas e podem
                      ser reprocessadas agora.
                    </p>
                    <button className={styles.btnRecuperar} onClick={recuperarEneagrama} disabled={recuperando}>
                      {recuperando ? 'Gerando...' : '🔄 Gerar eneagrama agora'}
                    </button>
                    {erroRecuperar && <p className={styles.faltanteErro}>Erro: {erroRecuperar}</p>}
                  </div>
                )}

                <RespostasTestes candidatoId={candidato.id} analiseJson={analise} />
              </>
            )}
          </div>
        )}

        {/* ABA RESPOSTAS */}
        {aba === 'respostas' && (
          <div className={styles.secao}>
            {!candidato.respostas_json || Object.keys(candidato.respostas_json).length === 0 ? (
              <p className={styles.vazio}>Nenhuma resposta registrada.</p>
            ) : [['motivacao','Interesse na Soma Prime'],['objetivo','Maior objetivo profissional'],['ambiente','Situação que superou um desafio'],['pontos_fortes','Atividades com mais facilidade'],['dificuldades','O que busca desenvolver'],['diferencial','Maior diferencial']].map(([key, label]) => candidato.respostas_json[key] ? (
              <div key={key} className={styles.respostaItem}>
                <span className={styles.respostaLabel}>{label}</span>
                <p className={styles.respostaTexto}>{candidato.respostas_json[key]}</p>
              </div>
            ) : null)}
          </div>
        )}

        {/* ABA FORMULÁRIOS */}
        {aba === 'formularios' && (
          <div className={styles.secao}>
            <p className={styles.secaoTitulo}>Enviar formulário</p>
            <div className={styles.formulariosGrid}>
              {formularios.map(f => (
                <button key={f.id} className={styles.formularioCard} onClick={() => gerarLinkFormulario(f.id)} disabled={gerandoLink === f.id}>
                  <span className={styles.formularioTitulo}>{f.titulo}</span>
                  <span className={styles.formularioBtnGerar}>{gerandoLink === f.id ? '⏳' : '+ Gerar link'}</span>
                </button>
              ))}
            </div>
            {convitesCandidato.length > 0 && (
              <>
                <div className={styles.divisorSec} />
                <p className={styles.secaoTitulo}>Links gerados</p>
                <div className={styles.convitesList}>
                  {convitesCandidato.map(c => (
                    <div key={c.id} className={styles.conviteItem}>
                      <div className={styles.conviteInfo}>
                        <span className={styles.conviteTitulo}>{c.formulario?.titulo}</span>
                        <span className={`${styles.conviteStatus} ${styles['conv_' + c.status]}`}>{c.status}</span>
                        <span className={styles.conviteData}>{new Date(c.created_at).toLocaleDateString('pt-BR')}</span>
                      </div>
                      <div className={styles.conviteAcoes}>
                        {c.status === 'respondido' ? <span className={styles.conviteRespondido}>✓ Respondido</span> : (
                          <button className={`${styles.btnCopiarLink} ${linkCopiado === c.id ? styles.linkCopiado : ''}`} onClick={() => copiarLink(c.token, c.id)}>
                            {linkCopiado === c.id ? '✓ Copiado!' : '📋 Copiar link'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ABA CONTATOS */}
        {aba === 'contatos' && (
          <div className={styles.secao}>
            <p className={styles.secaoTitulo}>Histórico de contato</p>
            {contatos.length === 0 ? <p className={styles.vazio}>Nenhum contato registrado ainda.</p> : (
              <div className={styles.contatosList}>
                {contatos.map((c, realIdx) => c).slice().reverse().map((c) => {
                  const realIdx = contatos.indexOf(c)
                  const emEdicao = editandoContato === realIdx
                  return (
                    <div key={realIdx} className={styles.contatoItem}>
                      <div className={styles.contatoHeader}>
                        <span className={styles.contatoAutor}>{c.autor}</span>
                        <div className={styles.contatoAcoes}>
                          <span className={styles.contatoData}>{formatarData(c.data)}</span>
                          {!emEdicao && (
                            <>
                              <button className={styles.contatoBtn} title="Editar"
                                onClick={() => { setEditandoContato(realIdx); setTextoEdicao(c.texto) }}>✏️</button>
                              <button className={styles.contatoBtn} title="Excluir"
                                onClick={() => excluirContato(realIdx)}>🗑</button>
                            </>
                          )}
                        </div>
                      </div>
                      {emEdicao ? (
                        <div className={styles.contatoEdicao}>
                          <textarea className={styles.contatoInput} rows={6} value={textoEdicao}
                            onChange={e => setTextoEdicao(e.target.value)} />
                          <div className={styles.contatoEdicaoBtns}>
                            <button className={styles.btnSalvar} onClick={() => salvarEdicaoContato(realIdx)}>Salvar</button>
                            <button className={styles.btnCancelar} onClick={() => setEditandoContato(null)}>Cancelar</button>
                          </div>
                        </div>
                      ) : (
                        <p className={styles.contatoTexto}>{c.texto}</p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
            <div className={styles.novoContato}>
              <textarea className={styles.contatoInput} rows={4} value={novoContato}
                onChange={e => setNovoContato(e.target.value)}
                placeholder="Ex: Entrei em contato pelo WhatsApp...&#10;&#10;Dica: use Enter para separar em tópicos/parágrafos." />
              <button className={styles.btnSalvar} onClick={adicionarContato} disabled={!novoContato.trim()}>+ Registrar contato</button>
            </div>
          </div>
        )}
      </div>

      {modalConverter && (
        <div className={styles.overlay} onClick={e => e.target === e.currentTarget && setModalConverter(false)}>
          <div className={styles.modal}>
            <h3 className={styles.modalTitulo}>✓ Contratar {candidato.nome}</h3>
            <p className={styles.modalDesc}>Isso vai criar uma ficha de colaborador completa.</p>
            <div className={styles.campo}><label>Data de início *</label><input type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)} /></div>
            <div className={styles.modalAcoes}>
              <button className={styles.btnContratar} onClick={converter} disabled={convertendo}>{convertendo ? 'Criando ficha...' : '✓ Confirmar contratação'}</button>
              <button className={styles.btnCancelar} onClick={() => setModalConverter(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Campo({ label, valor, onChange, editavel }) {
  return (
    <div className={styles.campo}>
      <label>{label}</label>
      {editavel ? <input value={valor || ''} onChange={e => onChange(e.target.value)} /> : <span className={styles.campoValor}>{valor || '—'}</span>}
    </div>
  )
}
function CampoSelect({ label, valor, onChange, opcoes }) {
  return (
    <div className={styles.campo}>
      <label>{label}</label>
      <select value={valor} onChange={e => onChange(e.target.value)}>{opcoes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </div>
  )
}
function iniciais(nome) { return (nome||'?').split(' ').slice(0,2).map(n=>n[0]).join('').toUpperCase() }
function formatarData(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('pt-BR', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })
}