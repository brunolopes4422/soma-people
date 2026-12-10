import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { podeVer } from '../lib/permissoes'
import { analisarPerfilComportamental, analisarColaboradorCompleto } from '../lib/iaService'
import { DISC_INFO, ARQUETIPOS, calcularScoreColaboradorPorCargo } from '../lib/discService'
import ModalCompartilhar from '../components/ui/ModalCompartilhar'
import PapelLideranca from '../components/lideres/PapelLideranca'
import styles from './FichaColaborador.module.css'

const ABAS = [
  { id: 'pessoal',        label: 'Pessoal' },
  { id: 'perfil',         label: 'Perfil & interesses' },
  { id: 'formacao',       label: 'Formação' },
  { id: 'comportamental', label: 'Perfil comportamental' },
  { id: 'analise',        label: '🧠 Análise completa' },
  { id: 'financeiro',     label: 'Financeiro', restrito: true },
  { id: 'pdi',            label: 'Avaliações & PDI' },
  { id: 'equipamentos',   label: '🖥️ Equipamentos' },
  { id: 'ausencias',      label: '🏖️ Ausências' },
  { id: 'lideranca',      label: '🧭 Liderança', soAdmin: true },
]


const PERFIS_ATUACAO = [
  { id: 'perfil_campo', label: 'Campo', icon: '🏃' },
  { id: 'perfil_atendimento', label: 'Atendimento', icon: '🎧' },
  { id: 'perfil_execucao', label: 'Execução', icon: '⚙️' },
  { id: 'perfil_lideranca', label: 'Liderança', icon: '👑' },
  { id: 'perfil_prova_fogo', label: 'Prova de fogo', icon: '🔥' },
]

export default function FichaColaborador() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { perfil: userPerfil } = useAuth()

  const [colab, setColab] = useState(null)
  const [veioDoBanco, setVeioDoBanco] = useState(false)
  const [equipamentos, setEquipamentos] = useState([])
  const [insumos, setInsumos] = useState([])
  const [atestados, setAtestados] = useState([])
  const [ferias, setFerias] = useState([])
  const [aba, setAba] = useState('pessoal')
  const [loading, setLoading] = useState(true)
  const [avaliacoes, setAvaliacoes] = useState([])
  const [snapshots, setSnapshots] = useState([])
  const [modalTipo, setModalTipo] = useState(null)
  const [editandoPDI, setEditandoPDI] = useState(false)
  const [pdiTexto, setPdiTexto] = useState('')
  const [analisandoComportamental, setAnalisandoComportamental] = useState(false)
  const [analiseIntegrada, setAnaliseIntegrada] = useState(null)
  const [analiseCompleta, setAnaliseCompleta] = useState(null)
  const [gerandoCompleta, setGerandoCompleta] = useState(false)
  const [subindoFoto, setSubindoFoto] = useState(false)
  const [scoreInfo, setScoreInfo] = useState(null)
  const [recalculandoScore, setRecalculandoScore] = useState(false)
  const [gerandoLink, setGerandoLink] = useState(false)
  const [gerandoBoasVindas, setGerandoBoasVindas] = useState(false)
  const [menuAberto, setMenuAberto] = useState(false)
  const [gerandoPref, setGerandoPref] = useState(false)
  const [modalShare, setModalShare] = useState(null) // { titulo, url, mensagem }

  const verFinanceiro = podeVer(userPerfil?.perfil, 'verFinanceiro')
  const verAvaliacoes = podeVer(userPerfil?.perfil, 'verAvaliacoes')
  const podeEditar = podeVer(userPerfil?.perfil, 'editarColaborador')
  const podeDP = podeVer(userPerfil?.perfil, 'acessarDP')
  const atestadosUltimos12m = atestados.filter(a => a.data_inicio >= isoMesesAtras(12)).length

  useEffect(() => { carregar() }, [id])

  async function carregar() {
    setLoading(true)
    const { data } = await supabase
      .from('colaboradores').select('*').eq('id', id).single()
    setColab(data)
    setPdiTexto(data?.pdi || '')
    setAnaliseIntegrada(data?.analise_json?.analise_integrada || null)
    setAnaliseCompleta(data?.analise_json?.analise_completa || null)

    // Verifica se este colaborador veio de um candidato do banco de talentos
    try {
      const { data: origem } = await supabase
        .from('candidatos').select('id').eq('colaborador_id', id).limit(1)
      setVeioDoBanco(origem?.length > 0)
    } catch { setVeioDoBanco(false) }

    // Equipamentos de TI em posse do colaborador (leitura, gerido pelo Inventário)
    try {
      const { data: equips } = await supabase
        .from('inv_equipamentos')
        .select('id, patrimonio, nome, categoria_nome, marca, modelo, etiqueta, localizacao')
        .eq('colaborador_id', id).eq('ativo', true).order('patrimonio')
      setEquipamentos(equips ?? [])
    } catch { setEquipamentos([]) }

    // Insumos/periféricos alocados (leitura, gerido pelo Inventário)
    try {
      const { data: insumosData } = await supabase
        .from('inv_insumo_alocacoes')
        .select('id, insumo_nome, categoria_nome, data_entrega')
        .eq('colaborador_id', id).eq('ativo', true).order('data_entrega', { ascending: false })
      setInsumos(insumosData ?? [])
    } catch { setInsumos([]) }

    // Atestados médicos
    try {
      const { data: atestadosData } = await supabase
        .from('atestados_medicos')
        .select('*')
        .eq('colaborador_id', id).order('data_inicio', { ascending: false })
      setAtestados(atestadosData ?? [])
    } catch { setAtestados([]) }

    // Férias
    try {
      const { data: feriasData } = await supabase
        .from('ferias')
        .select('*')
        .eq('colaborador_id', id).order('data_inicio', { ascending: false })
      setFerias(feriasData ?? [])
    } catch { setFerias([]) }

    if (verAvaliacoes) {
      const { data: avs } = await supabase
        .from('avaliacoes')
        .select('*, autor:users_soma(nome)')
        .eq('colaborador_id', id)
        .order('created_at', { ascending: false })
      setAvaliacoes(avs ?? [])
    }

    try {
      const { data: snaps } = await supabase
        .from('employee_snapshots').select('*')
        .eq('colaborador_id', id)
        .order('snapshot_date', { ascending: false }).limit(5)
      setSnapshots(snaps ?? [])
    } catch { setSnapshots([]) }

    // Calcula o score com base em DISC (fit ao cargo) + avaliações + tempo de casa
    if (data) {
      const avsParaScore = verAvaliacoes ? (await supabase
        .from('avaliacoes').select('tipo,texto').eq('colaborador_id', id)).data || [] : []
      // busca o cargo (com perfil DISC ideal) se houver vínculo
      let cargo = null
      if (data.cargo_disc_id) {
        const { data: c } = await supabase.from('cargos_disc').select('*').eq('id', data.cargo_disc_id).single()
        cargo = c
      }
      const info = calcularScoreColaboradorPorCargo(data, cargo, avsParaScore)
      setScoreInfo(info)
      if (info.score !== data.score_geral) {
        await supabase.from('colaboradores').update({ score_geral: info.score }).eq('id', id)
      }
    }

    setLoading(false)
  }

  async function recalcularScore() {
    setRecalculandoScore(true)
    try {
      let cargo = null
      if (colab.cargo_disc_id) {
        const { data: c } = await supabase.from('cargos_disc').select('*').eq('id', colab.cargo_disc_id).single()
        cargo = c
      }
      const info = calcularScoreColaboradorPorCargo(colab, cargo, avaliacoes)
      setScoreInfo(info)
      await supabase.from('colaboradores').update({ score_geral: info.score }).eq('id', id)
      await carregar()
    } catch (e) { alert('Erro ao recalcular: ' + e.message) }
    setRecalculandoScore(false)
  }

  async function gerarLinkCadastro() {
    setGerandoLink(true)
    try {
      const { data, error } = await supabase
        .from('convites_cadastro')
        .insert({ colaborador_id: id, criado_por: userPerfil?.id })
        .select('token').single()
      if (error) throw error
      const url = `${window.location.origin}/atualizar-cadastro/${data.token}`
      const primeiroNome = (colab?.nome || '').split(' ')[0]
      const mensagem =
`Olá, ${primeiroNome}!

Para completar seu cadastro na *Soma Prime*, preencha seus dados neste link (uso único):

👉 ${url}

Qualquer dúvida, estamos à disposição.
_Equipe Soma Prime_`
      setModalShare({ titulo: 'Link de cadastro', url, mensagem })
    } catch (e) {
      alert('Erro ao gerar link: ' + e.message)
    }
    setGerandoLink(false)
  }

  async function gerarLinkBoasVindas() {
    setGerandoBoasVindas(true)
    try {
      const { data, error } = await supabase
        .from('convites_boasvindas')
        .insert({ colaborador_id: id, criado_por: userPerfil?.id })
        .select('codigo_curto, token').single()
      if (error) throw error
      const codigo = data.codigo_curto || data.token
      const url = `${window.location.origin}/b/${codigo}`
      const primeiroNome = (colab?.nome || '').split(' ')[0]
      const mensagem =
`Olá, ${primeiroNome}! 🎉

Seja muito bem-vindo(a) à *Soma Prime Contabilidade*! Estamos muito felizes por ter você no nosso time.

Preparamos uma página de boas-vindas especial pra você, com uma mensagem da nossa CEO Leonor Froes, informações sobre a empresa, seus acessos e as ferramentas que você vai usar no dia a dia.

👉 Acesse aqui: ${url}

Qualquer dúvida, estamos à disposição. Bora somar! 💛
_Equipe Soma Prime_`
      setModalShare({ titulo: 'Link de boas-vindas', url, mensagem })
    } catch (e) {
      alert('Erro ao gerar link: ' + e.message)
    }
    setGerandoBoasVindas(false)
  }

  async function gerarLinkPreferencias() {
    setGerandoPref(true)
    try {
      const { data, error } = await supabase
        .from('convites_preferencias')
        .insert({ colaborador_id: id, criado_por: userPerfil?.id })
        .select('codigo_curto, token').single()
      if (error) throw error
      const codigo = data.codigo_curto || data.token
      const url = `${window.location.origin}/p/${codigo}`
      const primeiroNome = (colab?.nome || '').split(' ')[0]
      const mensagem =
`Olá, ${primeiroNome}! 💛

Na Soma Prime, queremos tratar cada pessoa do jeito que ela gosta. Você pode nos contar algumas coisas que te deixam confortável (e outras que prefere evitar) preenchendo este formulário rápido:

👉 ${url}

Leva menos de 2 minutos. Obrigado!
_Equipe Soma Prime_`
      setModalShare({ titulo: 'Link "Como me tratar"', url, mensagem })
    } catch (e) {
      alert('Erro ao gerar link: ' + e.message)
    }
    setGerandoPref(false)
  }

  async function salvarAvaliacao(texto, tipo) {
    if (!texto.trim()) return
    await supabase.from('avaliacoes').insert({
      colaborador_id: id, autor_id: userPerfil?.id, tipo, texto,
    })
    setModalTipo(null)
    await carregar()
  }

  async function excluirAvaliacao(avaliacaoId) {
    if (!confirm('Excluir esta avaliação?')) return
    await supabase.from('avaliacoes').delete().eq('id', avaliacaoId)
    await carregar()
  }

  async function editarAvaliacao(avaliacaoId, novoTexto) {
    await supabase.from('avaliacoes').update({ texto: novoTexto }).eq('id', avaliacaoId)
    await carregar()
  }

  async function salvarPDI() {
    await supabase.from('colaboradores').update({ pdi: pdiTexto }).eq('id', id)
    setEditandoPDI(false)
    await carregar()
  }

  async function adicionarAnotacaoComportamental(texto) {
    const analise_atual = colab.analise_json || {}
    const anotacoes = analise_atual.anotacoes || []
    const novas = [...anotacoes, {
      id: Date.now().toString(), texto,
      autor: userPerfil?.nome, autor_perfil: userPerfil?.perfil,
      data: new Date().toISOString(),
    }]
    await supabase.from('colaboradores').update({
      analise_json: { ...analise_atual, anotacoes: novas }
    }).eq('id', id)
    await carregar()
  }

  async function excluirAnotacao(anotacaoId) {
    if (!confirm('Excluir esta anotação?')) return
    const analise_atual = colab.analise_json || {}
    const anotacoes = (analise_atual.anotacoes || []).filter(a => a.id !== anotacaoId)
    await supabase.from('colaboradores').update({
      analise_json: { ...analise_atual, anotacoes }
    }).eq('id', id)
    await carregar()
  }

  async function resetarTeste(tipo) {
    const msg = tipo === 'disc' ? 'Remover resultado do DISC?' : 'Remover resultado do Eneagrama?'
    if (!confirm(msg)) return
    const analise = { ...(colab.analise_json || {}) }
    delete analise[tipo]
    if (tipo === 'disc') delete analise.disc_pct
    await supabase.from('colaboradores').update({ analise_json: analise }).eq('id', id)
    await carregar()
  }

  async function gerarAnaliseComportamental() {
    setAnalisandoComportamental(true)
    try {
      const analiseIA = colab.analise_json || {}
      const resultado = await analisarPerfilComportamental(
        colab, analiseIA.disc, analiseIA.eneagrama, analiseIA.anotacoes
      )
      const analise_atual = colab.analise_json || {}
      await supabase.from('colaboradores').update({
        analise_json: { ...analise_atual, analise_integrada: resultado }
      }).eq('id', id)
      setAnaliseIntegrada(resultado)
      await carregar()
    } catch (e) { alert('Erro: ' + e.message) }
    setAnalisandoComportamental(false)
  }

  async function gerarAnaliseCompleta() {
    setGerandoCompleta(true)
    try {
      const resultado = await analisarColaboradorCompleto(colab, avaliacoes, snapshots)
      const analise_atual = colab.analise_json || {}
      await supabase.from('colaboradores').update({
        analise_json: { ...analise_atual, analise_completa: resultado }
      }).eq('id', id)
      setAnaliseCompleta(resultado)
      await carregar()
    } catch (e) { alert('Erro ao gerar análise: ' + e.message) }
    setGerandoCompleta(false)
  }

  async function uploadFoto(file) {
    if (!file) return
    if (!file.type.startsWith('image/')) { alert('Selecione um arquivo de imagem.'); return }
    if (file.size > 5 * 1024 * 1024) { alert('Imagem muito grande (máx. 5MB).'); return }
    setSubindoFoto(true)
    try {
      // nome único e sanitizado dentro de uma pasta por colaborador
      const ext = file.name.split('.').pop().toLowerCase()
      const caminho = `colaborador_${id}/${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage.from('fotos').upload(caminho, file, { upsert: true })
      if (upErr) throw upErr
      // bucket privado: gera URL pública assinada de longa duração
      const { data: pub } = supabase.storage.from('fotos').getPublicUrl(caminho)
      let url = pub?.publicUrl
      // se o bucket for privado, getPublicUrl não funciona; cai pro signed
      if (!url) {
        const { data: signed } = await supabase.storage.from('fotos').createSignedUrl(caminho, 60 * 60 * 24 * 365)
        url = signed?.signedUrl
      }
      await supabase.from('colaboradores').update({ foto_url: url }).eq('id', id)
      await carregar()
    } catch (e) { alert('Erro ao enviar foto: ' + e.message) }
    setSubindoFoto(false)
  }

  if (loading) return <p className={styles.estado}>Carregando ficha...</p>
  if (!colab) return <p className={styles.estado}>Colaborador não encontrado.</p>

  const analiseIA = colab.analise_json || {}
  const abasFiltradas = ABAS.filter(a => (!a.restrito || verFinanceiro) && (!a.soAdmin || podeVer(userPerfil?.perfil, 'gerirUsuarios')))
  const temAnaliseCompleta = !!analiseCompleta
  const potencialCor = analiseCompleta?.potencial_lideranca?.nivel === 'Alto' ? 'green'
    : analiseCompleta?.potencial_lideranca?.nivel === 'Médio' ? 'amber' : 'red'

  return (
    <div className={styles.page}>
      {modalShare && (
        <ModalCompartilhar
          titulo={modalShare.titulo}
          url={modalShare.url}
          mensagem={modalShare.mensagem}
          onFechar={() => setModalShare(null)}
        />
      )}
      <button className={styles.voltar} onClick={() => navigate('/colaboradores')}>← Voltar</button>

      <div className={styles.cabecalho}>
        <div className={styles.avatarWrap}>
          {colab.foto_url
            ? <img src={colab.foto_url} className={styles.avatarImg} alt={colab.nome} />
            : <span className={styles.avatarLetra}>{iniciais(colab.nome)}</span>}
          {podeEditar && (
            <label className={styles.avatarUpload} title="Trocar foto">
              {subindoFoto ? '⏳' : '📷'}
              <input type="file" accept="image/*" hidden
                onChange={e => uploadFoto(e.target.files[0])} disabled={subindoFoto} />
            </label>
          )}
        </div>
        <div className={styles.cabecalhoInfo}>
          <h1 className={styles.nome}>{colab.nome}</h1>
          <p className={styles.cargo}>{colab.cargo || '—'}</p>
          <div className={styles.tags}>
            <span className={`${styles.tag} ${styles['tag_' + colab.status]}`}>{colab.status}</span>
            {colab.data_admissao && (
              <span className={styles.tag}>
                desde {new Date(colab.data_admissao + 'T00:00').toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })}
              </span>
            )}
            {colab.modalidade && <span className={styles.tag}>{colab.modalidade}</span>}
            {veioDoBanco && <span className={styles.tagBanco}>🎯 Veio do banco de talentos</span>}
            {temAnaliseCompleta && <span className={styles.tagAnaliseColab}>📊 Dossiê gerado</span>}
          </div>
        </div>

        <div className={styles.cabecalhoAcoes}>
          {podeEditar && (
            <button className={styles.btnEditar} onClick={() => navigate(`/colaboradores/${id}/editar`)}>
              Editar
            </button>
          )}
          <button className={styles.btnPDF} onClick={() => window.open(`/pdf/colaborador/${id}`, '_blank')}>
            📄 Exportar PDF
          </button>
          {colab.analise_json?.disc_pct && (
            <button className={styles.btnPDF} onClick={() => window.open(`/relatorio-disc/colaborador/${id}`, '_blank')}>
              📊 Relatório DISC
            </button>
          )}
          {podeEditar && (
            <div className={styles.menuWrap}>
              <button className={styles.btnMais} onClick={() => setMenuAberto(v => !v)} title="Mais ações">
                + Links
              </button>
              {menuAberto && (
                <>
                  <div className={styles.menuBackdrop} onClick={() => setMenuAberto(false)} />
                  <div className={styles.menuDropdown}>
                    <button className={styles.menuItem} onClick={() => { setMenuAberto(false); gerarLinkCadastro() }} disabled={gerandoLink}>
                      🔗 {gerandoLink ? 'Gerando...' : 'Link de cadastro'}
                    </button>
                    <button className={styles.menuItem} onClick={() => { setMenuAberto(false); gerarLinkPreferencias() }} disabled={gerandoPref}>
                      💛 {gerandoPref ? 'Gerando...' : 'Link "Como me tratar"'}
                    </button>
                    <div className={styles.menuDivisor} />
                    <button className={styles.menuItem} onClick={() => { setMenuAberto(false); gerarLinkBoasVindas() }} disabled={gerandoBoasVindas}>
                      🎉 {gerandoBoasVindas ? 'Gerando...' : 'Link de boas-vindas'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className={styles.abas}>
        {abasFiltradas.map(a => (
          <button key={a.id}
            className={aba === a.id ? `${styles.aba} ${styles.abaActive}` : styles.aba}
            onClick={() => setAba(a.id)}>
            {a.label}
            {a.restrito && <span className={styles.lock}>🔒</span>}
          </button>
        ))}
      </div>

      <div className={styles.conteudo}>

        {aba === 'pessoal' && (
          <div className={styles.secao}>
            <div className={styles.grid2}>
              <Campo label="Data de nascimento" valor={colab.data_nascimento ? new Date(colab.data_nascimento + 'T00:00').toLocaleDateString('pt-BR') : null} />
              <Campo label="Estado civil" valor={colab.estado_civil} />
              <Campo label="Filhos" valor={colab.filhos} />
              <Campo label="Telefone" valor={colab.telefone} />
              <Campo label="WhatsApp" valor={colab.whatsapp} />
              <Campo label="Email" valor={colab.email} />
            </div>

            <div className={styles.divisor} />
            <p className={styles.secaoTitulo}>Documentos</p>
            <div className={styles.grid2}>
              <Campo label="CPF" valor={colab.cpf} />
              <Campo label="RG" valor={colab.rg} />
              <Campo label="CTPS" valor={colab.ctps} />
              <Campo label="PIS/PASEP" valor={colab.pis} />
            </div>

            <div className={styles.divisor} />
            <p className={styles.secaoTitulo}>Endereço</p>
            <div className={styles.grid2}>
              <Campo label="CEP" valor={colab.cep} />
              <Campo label="Logradouro" valor={colab.logradouro} />
              <Campo label="Número" valor={colab.numero} />
              <Campo label="Complemento" valor={colab.complemento} />
              <Campo label="Bairro" valor={colab.bairro} />
              <Campo label="Cidade" valor={colab.cidade} />
              <Campo label="UF" valor={colab.uf} />
            </div>

            <div className={styles.divisor} />
            <p className={styles.secaoTitulo}>Contato de emergência</p>
            <div className={styles.grid2}>
              <Campo label="Nome" valor={colab.emergencia_nome} />
              <Campo label="Telefone" valor={colab.emergencia_telefone} />
              <Campo label="Parentesco" valor={colab.emergencia_parentesco} />
            </div>
          </div>
        )}

        {aba === 'perfil' && (
          <div className={styles.secao}>
            <p className={styles.secaoTitulo}>Estilo de vida</p>
            <div className={styles.grid2}>
              <Campo label="Fuma" valor={colab.fuma} />
              <Campo label="Bebe" valor={colab.bebe} />
              <Campo label="Atividade física" valor={colab.atividade_fisica} />
              <Campo label="Religião" valor={colab.religiao} />
            </div>
            <div className={styles.divisor} />
            <p className={styles.secaoTitulo}>Interesses & sonhos</p>
            <div className={styles.grid2}>
              <Campo label="Hobbies" valor={colab.hobbies} fullWidth />
              <Campo label="Objetivo profissional" valor={colab.objetivo_profissional} fullWidth />
            </div>
            {colab.maior_sonho && (
              <div className={styles.sonhoBox}>
                <p className={styles.sonhoLabel}>Maior sonho</p>
                <p className={styles.sonhoTexto}>"{colab.maior_sonho}"</p>
              </div>
            )}

            <div className={styles.divisor} />
            <ComoMeTratar colab={colab} podeEditar={podeEditar} colabId={id} onSalvar={carregar} />
          </div>
        )}

        {aba === 'formacao' && (
          <div className={styles.secao}>
            <div className={styles.grid2}>
              <Campo label="Escolaridade" valor={colab.escolaridade} />
              <Campo label="Graduação" valor={colab.graduacao} />
              <Campo label="Cursos / certificações" valor={colab.cursos} fullWidth />
              <Campo label="Idiomas" valor={colab.idiomas} />
              <Campo label="Interesses na carteira" valor={colab.interesses_carteira} fullWidth />
            </div>

            <div className={styles.divisor} />
            <p className={styles.secaoTitulo}>Trajetória na empresa</p>
            <div className={styles.grid2}>
              <Campo label="Cargo anterior" valor={colab.cargo_anterior} />
              <Campo label="Modalidade" valor={colab.modalidade} />
              <Campo label="Histórico de promoções" valor={colab.historico_promocoes} fullWidth />
            </div>
          </div>
        )}


        {aba === 'comportamental' && (
          <SecaoComportamental
            analise={analiseIA} podeEditar={podeEditar}
            colab={colab} colabId={id}
            onAdicionarAnotacao={adicionarAnotacaoComportamental}
            onExcluirAnotacao={excluirAnotacao}
            onResetar={resetarTeste}
            onGerarAnalise={gerarAnaliseComportamental}
            analisandoComportamental={analisandoComportamental}
            analiseIntegrada={analiseIntegrada}
          />
        )}

        {/* ── ABA ANÁLISE COMPLETA ─────────────────────────────── */}
        {aba === 'analise' && (
          <div className={styles.secao}>
            {!analiseCompleta ? (
              <div className={styles.analiseVazia}>
                <p className={styles.analiseVaziaTitulo}>🧠 Dossiê completo do colaborador</p>
                <p className={styles.analiseVaziaDesc}>
                  Gere o relatório mais completo possível cruzando DISC, Eneagrama, avaliações, histórico e perfil pessoal.
                  O resultado fica salvo e disponível a qualquer momento.
                </p>
                <div className={styles.analiseVaziaItens}>
                  <span>✓ Resumo executivo do perfil completo</span>
                  <span>✓ Análise comportamental cruzada (DISC × Eneagrama)</span>
                  <span>✓ Adequação ao cargo (fit DISC)</span>
                  <span>✓ Análise dos perfis de atuação</span>
                  <span>✓ Pontos fortes, diferenciais e riscos</span>
                  <span>✓ Potencial de liderança</span>
                  <span>✓ Análise das avaliações recebidas</span>
                  <span>✓ Recomendações, PDI sugerido e mensagem ao gestor</span>
                </div>
                <button className={styles.btnGerarAnalise} onClick={gerarAnaliseCompleta} disabled={gerandoCompleta}>
                  {gerandoCompleta ? '⏳ Gerando dossiê...' : '🧠 Gerar dossiê completo'}
                </button>
              </div>
            ) : (
              <div className={styles.analiseConteudo}>
                <div className={styles.analiseHeader}>
                  <p className={styles.analiseTituloPrincipal}>🧠 Dossiê do colaborador</p>
                  <button className={styles.btnReanalisar} onClick={gerarAnaliseCompleta} disabled={gerandoCompleta}>
                    {gerandoCompleta ? '⏳ Gerando...' : '🔄 Reatualizar dossiê'}
                  </button>
                </div>

                {analiseCompleta.resumo_executivo && (
                  <div className={styles.analiseResumo}>
                    <p className={styles.analiseSecTitulo}>Resumo executivo</p>
                    <p className={styles.analiseTexto}>{analiseCompleta.resumo_executivo}</p>
                  </div>
                )}

                <div className={styles.analiseGrid2}>
                  {analiseCompleta.potencial_lideranca && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>👑 Potencial de liderança</p>
                      <span className={`${styles.fitBadge} ${styles['fit_' + potencialCor]}`}>
                        {analiseCompleta.potencial_lideranca.nivel}
                      </span>
                      <p className={styles.analiseTextoSm}>{analiseCompleta.potencial_lideranca.justificativa}</p>
                    </div>
                  )}
                  {analiseCompleta.perfis_atuacao && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>🎯 Melhor perfil de atuação</p>
                      <p className={styles.analiseTexto}>{analiseCompleta.perfis_atuacao.melhor_perfil}</p>
                    </div>
                  )}
                </div>

                <div className={styles.analiseGrid2}>
                  {analiseCompleta.pontos_fortes?.length > 0 && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>💪 Pontos fortes</p>
                      <div className={styles.chipCol}>{analiseCompleta.pontos_fortes.map((p,i) => <span key={i} className={styles.chipVerde}>{p}</span>)}</div>
                    </div>
                  )}
                  {analiseCompleta.pontos_atencao?.length > 0 && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>⚠️ Pontos de atenção</p>
                      <div className={styles.chipCol}>{analiseCompleta.pontos_atencao.map((p,i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}</div>
                    </div>
                  )}
                </div>

                <div className={styles.analiseGrid2}>
                  {analiseCompleta.diferenciais?.length > 0 && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>⭐ Diferenciais únicos</p>
                      <div className={styles.chipCol}>{analiseCompleta.diferenciais.map((d,i) => <span key={i} className={styles.chipAzul}>{d}</span>)}</div>
                    </div>
                  )}
                  {analiseCompleta.riscos_retencao?.length > 0 && (
                    <div className={styles.analiseBox}>
                      <p className={styles.analiseSecTitulo}>🚨 Riscos de retenção</p>
                      <div className={styles.chipCol}>{analiseCompleta.riscos_retencao.map((r,i) => <span key={i} className={styles.chipVermelho}>{r}</span>)}</div>
                    </div>
                  )}
                </div>

                {analiseCompleta.perfil_comportamental && (
                  <div className={styles.analiseBox}>
                    <p className={styles.analiseSecTitulo}>🧩 Perfil comportamental integrado</p>
                    <p className={styles.analiseTexto}>{analiseCompleta.perfil_comportamental.descricao}</p>
                    <div className={styles.analiseGrid2} style={{marginTop:'10px'}}>
                      {[
                        ['Estilo de trabalho', analiseCompleta.perfil_comportamental.estilo_trabalho],
                        ['Como motivar', analiseCompleta.perfil_comportamental.como_motivar],
                        ['Como comunicar', analiseCompleta.perfil_comportamental.como_comunicar],
                        ['Ambiente ideal', analiseCompleta.perfil_comportamental.ambiente_ideal],
                        ['Estilo de liderança', analiseCompleta.perfil_comportamental.estilo_lideranca],
                      ].filter(([,v]) => v).map(([label, valor]) => (
                        <div key={label} className={styles.infoItem}>
                          <span className={styles.infoLabel}>{label}</span>
                          <span className={styles.infoValor}>{valor}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {analiseCompleta.adequacao_funcao && (
                  <div className={styles.analiseBox}>
                    <p className={styles.analiseSecTitulo}>🎯 Adequação à função</p>
                    <p className={styles.analiseTexto}>{analiseCompleta.adequacao_funcao.analise}</p>
                    <div className={styles.analiseGrid2} style={{marginTop:'10px'}}>
                      {analiseCompleta.adequacao_funcao.pontos_alinhados?.length > 0 && (
                        <div>
                          <p className={styles.analiseSecTitulo} style={{marginBottom:'6px'}}>Alinhado com a função</p>
                          <div className={styles.chipCol}>{analiseCompleta.adequacao_funcao.pontos_alinhados.map((d,i) => <span key={i} className={styles.chipVerde}>{d}</span>)}</div>
                        </div>
                      )}
                      {analiseCompleta.adequacao_funcao.pontos_tensao?.length > 0 && (
                        <div>
                          <p className={styles.analiseSecTitulo} style={{marginBottom:'6px'}}>Pontos de atenção</p>
                          <div className={styles.chipCol}>{analiseCompleta.adequacao_funcao.pontos_tensao.map((d,i) => <span key={i} className={styles.chipAmbar}>{d}</span>)}</div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {analiseCompleta.analise_avaliacoes && (
                  <div className={styles.analiseBox}>
                    <p className={styles.analiseSecTitulo}>💬 O que as avaliações revelam</p>
                    <p className={styles.analiseTexto}>{analiseCompleta.analise_avaliacoes}</p>
                  </div>
                )}

                {analiseCompleta.evolucao_historica && (
                  <div className={styles.analiseBox}>
                    <p className={styles.analiseSecTitulo}>📈 Evolução histórica</p>
                    <p className={styles.analiseTexto}>{analiseCompleta.evolucao_historica}</p>
                  </div>
                )}

                {analiseCompleta.recomendacoes && (
                  <div className={styles.analiseBox}>
                    <p className={styles.analiseSecTitulo}>✅ Recomendações</p>
                    <div className={styles.infoItem}>
                      <span className={styles.infoLabel}>Cargo ideal</span>
                      <span className={styles.infoValor}>{analiseCompleta.recomendacoes.cargo_ideal}</span>
                    </div>
                    {analiseCompleta.recomendacoes.acoes_imediatas?.length > 0 && (
                      <div>
                        <p className={styles.analiseSecTitulo} style={{margin:'8px 0 6px'}}>Ações imediatas</p>
                        <div className={styles.chipCol}>{analiseCompleta.recomendacoes.acoes_imediatas.map((a,i) => <span key={i} className={styles.chipAzul}>{a}</span>)}</div>
                      </div>
                    )}
                    {analiseCompleta.recomendacoes.pdi_sugerido && (
                      <div className={styles.infoItem} style={{marginTop:'8px'}}>
                        <span className={styles.infoLabel}>PDI sugerido pela IA</span>
                        <span className={styles.infoValor}>{analiseCompleta.recomendacoes.pdi_sugerido}</span>
                      </div>
                    )}
                    {analiseCompleta.recomendacoes.mensagem_gestor && (
                      <div className={styles.analiseResumo} style={{marginTop:'8px'}}>
                        <p className={styles.analiseSecTitulo}>📢 Mensagem ao gestor</p>
                        <p className={styles.analiseTexto}>{analiseCompleta.recomendacoes.mensagem_gestor}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {aba === 'financeiro' && verFinanceiro && (
          <div className={styles.secao}>
            <div className={styles.alertaRestrito}>🔒 Informações confidenciais</div>
            <div className={styles.grid2}>
              <Campo label="Salário atual" valor={colab.salario ? `R$ ${Number(colab.salario).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : null} />
              <Campo label="Último reajuste" valor={colab.ultimo_reajuste} />
              <Campo label="Benefícios" valor={colab.beneficios} fullWidth />
            </div>

            <div className={styles.divisor} />
            <p className={styles.secaoTitulo}>Dados bancários</p>
            <div className={styles.grid2}>
              <Campo label="Banco" valor={colab.banco} />
              <Campo label="Agência" valor={colab.agencia} />
              <Campo label="Conta" valor={colab.conta} />
              <Campo label="Tipo de conta" valor={colab.tipo_conta} />
              <Campo label="Chave PIX" valor={colab.pix} fullWidth />
            </div>
          </div>
        )}

        {aba === 'pdi' && verAvaliacoes && (
          <div className={styles.secao}>
            <div className={styles.pdiHeader}>
              <p className={styles.secaoTitulo}>Avaliações e elogios</p>
              {podeEditar && (
                <div className={styles.pdiAcoes}>
                  <button className={styles.btnAdd} onClick={() => setModalTipo('elogio')}>+ Elogio</button>
                  <button className={styles.btnAdd} onClick={() => setModalTipo('avaliacao')}>+ Avaliação</button>
                </div>
              )}
            </div>

            {avaliacoes.length === 0 ? (
              <p className={styles.vazio}>Nenhum registro ainda.</p>
            ) : avaliacoes.map(a => (
              <AvaliacaoEditavel key={a.id} avaliacao={a} podeEditar={podeEditar}
                onEditar={editarAvaliacao} onExcluir={excluirAvaliacao} />
            ))}

            <div className={styles.divisor} />
            <div className={styles.pdiHeader}>
              <p className={styles.secaoTitulo}>PDI — Plano de desenvolvimento</p>
              {podeEditar && !editandoPDI && (
                <button className={styles.btnAdd} onClick={() => setEditandoPDI(true)}>✏️ Editar</button>
              )}
            </div>

            {editandoPDI ? (
              <div className={styles.pdiEditor}>
                <textarea className={styles.pdiTextarea} rows={6} value={pdiTexto}
                  onChange={e => setPdiTexto(e.target.value)}
                  placeholder="Descreva as metas e o plano de desenvolvimento..." autoFocus />
                <div className={styles.pdiEditorAcoes}>
                  <button className={styles.btnSalvarSkills} onClick={salvarPDI}>Salvar PDI</button>
                  <button className={styles.btnCancelar} onClick={() => { setEditandoPDI(false); setPdiTexto(colab.pdi || '') }}>Cancelar</button>
                </div>
              </div>
            ) : colab.pdi ? (
              <div className={styles.pdiBox}><p className={styles.pdiTexto}>{colab.pdi}</p></div>
            ) : (
              <p className={styles.vazio}>PDI não preenchido ainda.</p>
            )}
          </div>
        )}

        {aba === 'lideranca' && <PapelLideranca colaboradorId={id} />}

        {aba === 'equipamentos' && (
          <div className={styles.secao}>
            <p className={styles.secaoTitulo}>Equipamentos de TI em posse</p>
            {equipamentos.length === 0 ? (
              <p className={styles.vazio}>Nenhum equipamento alocado no momento.</p>
            ) : (
              <div className={styles.listaSimples}>
                {equipamentos.map(eq => (
                  <div key={eq.id} className={styles.itemSimples}>
                    <div>
                      <p className={styles.itemSimplesTitulo}>{eq.nome}</p>
                      <p className={styles.itemSimplesSub}>
                        {eq.categoria_nome} {eq.marca && `· ${eq.marca}`} {eq.modelo && `· ${eq.modelo}`}
                        {eq.localizacao && <span className={styles.itemSimplesLocal}> → {eq.localizacao}</span>}
                      </p>
                    </div>
                    <span className={styles.itemSimplesBadge}>{eq.patrimonio}</span>
                  </div>
                ))}
              </div>
            )}

            <div className={styles.divisor} />
            <p className={styles.secaoTitulo}>Insumos e periféricos alocados</p>
            {insumos.length === 0 ? (
              <p className={styles.vazio}>Nenhum insumo alocado no momento.</p>
            ) : (
              <div className={styles.listaSimples}>
                {insumos.map(ins => (
                  <div key={ins.id} className={styles.itemSimples}>
                    <div>
                      <p className={styles.itemSimplesTitulo}>{ins.insumo_nome}</p>
                      <p className={styles.itemSimplesSub}>{ins.categoria_nome}</p>
                    </div>
                    <span className={styles.itemSimplesData}>
                      {ins.data_entrega ? new Date(ins.data_entrega).toLocaleDateString('pt-BR') : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <p className={styles.notaDiscreta}>Gerenciado pelo sistema de Inventário de TI. Somente leitura aqui.</p>
          </div>
        )}

        {aba === 'ausencias' && (
          <div className={styles.secao}>
            <p className={styles.notaDiscreta} style={{ marginBottom: 14 }}>
              Férias e atestados são controlados pelo Departamento Pessoal. Aqui fica só a consulta.
            </p>
            {podeDP && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
                <button onClick={() => navigate(`/dp/ferias/colaborador/${id}`)}
                  style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: 'var(--text)' }}>
                  🏖️ Gerenciar férias no DP →
                </button>
                <button onClick={() => navigate(`/dp/atestados?colaborador=${id}`)}
                  style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: 'var(--text)' }}>
                  🩺 Gerenciar atestados no DP →
                </button>
              </div>
            )}

            <p className={styles.secaoTitulo}>Férias</p>
            {ferias.length === 0 ? (
              <p className={styles.vazio}>Nenhuma férias registrada.</p>
            ) : (
              <div className={styles.listaSimples}>
                {ferias.slice(0, 6).map(f => {
                  const hoje = hojeLocalISO()
                  const situ = f.data_fim < hoje ? 'Tirada' : f.data_inicio > hoje ? 'Agendada' : 'Em curso'
                  return (
                    <div key={f.id} className={styles.itemSimples}>
                      <div>
                        <p className={styles.itemSimplesTitulo}>
                          {dataBR(f.data_inicio)} → {dataBR(f.data_fim)}
                          <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-3)', fontWeight: 400 }}>({f.dias} {f.dias === 1 ? 'dia' : 'dias'})</span>
                        </p>
                        <p className={styles.itemSimplesSub}>{situ}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            {ferias.length > 6 && <p className={styles.notaDiscreta}>Mostrando as 6 mais recentes de {ferias.length}.</p>}

            <div className={styles.divisor} />
            <p className={styles.secaoTitulo}>
              Atestados
              <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-3)', fontWeight: 400 }}>
                {atestadosUltimos12m} nos últimos 12 meses
              </span>
            </p>
            {atestados.length === 0 ? (
              <p className={styles.vazio}>Nenhum atestado registrado.</p>
            ) : (
              <div className={styles.listaSimples}>
                {atestados.slice(0, 6).map(a => (
                  <div key={a.id} className={styles.itemSimples}>
                    <div>
                      <p className={styles.itemSimplesTitulo}>
                        {a.hora_inicio
                          ? <>{dataBR(a.data_inicio)}<span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-3)', fontWeight: 400 }}>({a.hora_inicio.slice(0, 5)} às {a.hora_fim.slice(0, 5)})</span></>
                          : <>{dataBR(a.data_inicio)}{a.data_fim !== a.data_inicio && <> → {dataBR(a.data_fim)}</>}<span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-3)', fontWeight: 400 }}>({a.dias} {a.dias === 1 ? 'dia' : 'dias'})</span></>}
                      </p>
                      {/* motivo e CID são dados de saúde: só o DP vê */}
                      {podeDP && <p className={styles.itemSimplesSub}>{a.motivo || 'Sem motivo informado'}{a.cid && ` · CID ${a.cid}`}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {atestados.length > 6 && <p className={styles.notaDiscreta}>Mostrando os 6 mais recentes de {atestados.length}.</p>}
          </div>
        )}
      </div>

      {modalTipo && (
        <ModalAvaliacao tipo={modalTipo} onClose={() => setModalTipo(null)} onSalvar={salvarAvaliacao} />
      )}
    </div>
  )
}

// ── Avaliação editável ────────────────────────────────────────────

// datas 'YYYY-MM-DD' sempre locais (new Date('YYYY-MM-DD') seria UTC e erraria 1 dia)
const dataBR = s => new Date(s + 'T00:00').toLocaleDateString('pt-BR')
function hojeLocalISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function isoMesesAtras(n) {
  const d = new Date(); d.setMonth(d.getMonth() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function AvaliacaoEditavel({ avaliacao: a, podeEditar, onEditar, onExcluir }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(a.texto)
  const [salvando, setSalvando] = useState(false)

  async function salvar() {
    setSalvando(true)
    await onEditar(a.id, texto)
    setEditando(false)
    setSalvando(false)
  }

  return (
    <div className={`${styles.avaliacaoCard} ${styles['aval_' + a.tipo]}`}>
      <div className={styles.avaliacaoHeader}>
        <span className={styles.avaliacaoAutor}>{a.autor?.nome || '—'}</span>
        <span className={styles.avaliacaoTipo}>{a.tipo}</span>
        <span className={styles.avaliacaoData}>{formatarData(a.created_at)}</span>
        {podeEditar && (
          <div className={styles.avaliacaoAcoes}>
            <button className={styles.btnAvalAcao} onClick={() => setEditando(e => !e)}>✏️</button>
            <button className={styles.btnAvalAcao} onClick={() => onExcluir(a.id)}>🗑</button>
          </div>
        )}
      </div>
      {editando ? (
        <div className={styles.avaliacaoEdit}>
          <textarea className={styles.avaliacaoTextarea} rows={3} value={texto}
            onChange={e => setTexto(e.target.value)} autoFocus />
          <div className={styles.avaliacaoEditAcoes}>
            <button className={styles.btnSalvarSkills} onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando...' : 'Salvar'}
            </button>
            <button className={styles.btnCancelar} onClick={() => { setEditando(false); setTexto(a.texto) }}>Cancelar</button>
          </div>
        </div>
      ) : (
        <p className={styles.avaliacaoTexto}>{a.texto}</p>
      )}
    </div>
  )
}

// ── Seção Comportamental ──────────────────────────────────────────

function SecaoComportamental({ analise, podeEditar, colab, colabId, onAdicionarAnotacao, onExcluirAnotacao, onResetar, onGerarAnalise, analisandoComportamental, analiseIntegrada }) {
  const eneagrama = analise.eneagrama
  const discPct = analise.disc_pct && analise.disc_pct.total > 0 ? analise.disc_pct : null

  // O texto do DISC deriva do CÁLCULO REAL (disc_pct + arquétipos) para bater
  // sempre com o gráfico. Só cai no texto da IA se não houver cálculo disponível.
  const disc = discPct
    ? discDerivadoDoCalculo(discPct)
    : analise.disc

  const anotacoes = analise.anotacoes || []
  const [novaAnotacao, setNovaAnotacao] = useState('')
  const [adicionando, setAdicionando] = useState(false)

  async function salvarAnotacao() {
    if (!novaAnotacao.trim()) return
    setAdicionando(true)
    await onAdicionarAnotacao(novaAnotacao)
    setNovaAnotacao('')
    setAdicionando(false)
  }

  return (
    <div className={styles.secao}>

      {/* Painel DISC visual (modelo novo) */}
      {discPct && (
        <div className={styles.discPainel}>
          <div className={styles.discPainelHeader}>
            <span className={styles.discPainelTitulo}>📊 Perfil DISC</span>
            <div style={{display:'flex',alignItems:'center',gap:'10px'}}>
              <span className={styles.discPainelPred}>
                Predominante: <strong style={{color: DISC_INFO[discPct.predominante]?.cor}}>{DISC_INFO[discPct.predominante]?.nome}</strong>
              </span>
              {colabId && (
                <button className={styles.btnRelDisc}
                  onClick={() => window.open(`/relatorio-disc/colaborador/${colabId}`, '_blank')}>
                  Ver relatório completo →
                </button>
              )}
            </div>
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
        </div>
      )}

      {disc ? (
        <div className={styles.testeBox}>
          <div className={styles.testeTitulo}>
            <span className={styles.testeIcone}>📊</span>
            <span>DISC</span>
            <span className={`${styles.perfilTag} ${styles.tagDisc}`}>{disc.perfil_predominante}</span>
            {podeEditar && <button className={styles.btnResetTeste} onClick={() => onResetar('disc')}>🗑</button>}
          </div>
          {disc.perfil_secundario && <p className={styles.testeSecundario}>Secundário: {disc.perfil_secundario}</p>}
          {disc.descricao && <p className={styles.testeDesc}>{disc.descricao}</p>}
          <div className={styles.testeColunas}>
            {disc.pontos_fortes?.length > 0 && (
              <div><p className={styles.testeSubtitulo}>Pontos fortes</p>
                <div className={styles.chipRow}>{disc.pontos_fortes.map((p, i) => <span key={i} className={styles.chipVerde}>{p}</span>)}</div>
              </div>
            )}
            {disc.pontos_atencao?.length > 0 && (
              <div><p className={styles.testeSubtitulo}>Pontos de atenção</p>
                <div className={styles.chipRow}>{disc.pontos_atencao.map((p, i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}</div>
              </div>
            )}
          </div>
          {disc.recomendacao_gestao && (
            <div className={styles.recBox}><p className={styles.recLabel}>Recomendação para gestão</p><p className={styles.texto}>{disc.recomendacao_gestao}</p></div>
          )}
        </div>
      ) : <div className={styles.testeSemDados}><p>📊 DISC não aplicado ainda</p></div>}

      {eneagrama ? (
        <div className={styles.testeBox}>
          <div className={styles.testeTitulo}>
            <span className={styles.testeIcone}>🔮</span>
            <span>Eneagrama</span>
            <span className={`${styles.perfilTag} ${styles.tagEnea}`}>{eneagrama.perfil_predominante}</span>
            {podeEditar && <button className={styles.btnResetTeste} onClick={() => onResetar('eneagrama')}>🗑</button>}
          </div>
          {eneagrama.asa && <p className={styles.testeSecundario}>Asa: {eneagrama.asa}</p>}
          {eneagrama.descricao && <p className={styles.testeDesc}>{eneagrama.descricao}</p>}
          <div className={styles.testeColunas}>
            {eneagrama.pontos_fortes?.length > 0 && (
              <div><p className={styles.testeSubtitulo}>Pontos fortes</p>
                <div className={styles.chipRow}>{eneagrama.pontos_fortes.map((p, i) => <span key={i} className={styles.chipVerde}>{p}</span>)}</div>
              </div>
            )}
            {eneagrama.pontos_atencao?.length > 0 && (
              <div><p className={styles.testeSubtitulo}>Pontos de atenção</p>
                <div className={styles.chipRow}>{eneagrama.pontos_atencao.map((p, i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}</div>
              </div>
            )}
          </div>
          {eneagrama.recomendacao_gestao && (
            <div className={styles.recBox}><p className={styles.recLabel}>Recomendação para gestão</p><p className={styles.texto}>{eneagrama.recomendacao_gestao}</p></div>
          )}
        </div>
      ) : <div className={styles.testeSemDados}><p>🔮 Eneagrama não aplicado ainda</p></div>}

      {podeEditar && (disc || eneagrama) && (
        <div className={styles.analiseIntegradaWrap}>
          <div className={styles.analiseIntegradaHeader}>
            <p className={styles.secaoTitulo}>🧠 Análise integrada</p>
            <button className={styles.btnAnalisarIA} onClick={onGerarAnalise} disabled={analisandoComportamental}>
              {analisandoComportamental ? '⏳ Analisando...' : analiseIntegrada ? '🔄 Reanalisar' : '🤖 Gerar análise integrada'}
            </button>
          </div>
          {analiseIntegrada && (
            <div className={styles.analiseIntegradaBox}>
              {analiseIntegrada.resumo_executivo && <p className={styles.textoIA}>{analiseIntegrada.resumo_executivo}</p>}
              <div className={styles.testeColunas}>
                {analiseIntegrada.pontos_fortes?.length > 0 && (
                  <div><p className={styles.testeSubtitulo}>Pontos fortes</p>
                    <div className={styles.chipRow}>{analiseIntegrada.pontos_fortes.map((p, i) => <span key={i} className={styles.chipVerde}>{p}</span>)}</div>
                  </div>
                )}
                {analiseIntegrada.pontos_atencao?.length > 0 && (
                  <div><p className={styles.testeSubtitulo}>Pontos de atenção</p>
                    <div className={styles.chipRow}>{analiseIntegrada.pontos_atencao.map((p, i) => <span key={i} className={styles.chipAmbar}>{p}</span>)}</div>
                  </div>
                )}
              </div>
              {analiseIntegrada.como_motivar && <div className={styles.infoRow}><span className={styles.infoLabel}>Como motivar</span><span className={styles.infoValor}>{analiseIntegrada.como_motivar}</span></div>}
              {analiseIntegrada.como_comunicar && <div className={styles.infoRow}><span className={styles.infoLabel}>Como comunicar</span><span className={styles.infoValor}>{analiseIntegrada.como_comunicar}</span></div>}
              {analiseIntegrada.recomendacao_gestao && <div className={styles.recBox}><p className={styles.recLabel}>Recomendação para gestão</p><p className={styles.texto}>{analiseIntegrada.recomendacao_gestao}</p></div>}
            </div>
          )}
        </div>
      )}

      <div className={styles.divisor} />
      <div className={styles.anotacoesHeader}>
        <p className={styles.secaoTitulo}>Observações comportamentais</p>
        <span className={styles.anotacoesDesc}>Anotações livres da equipe de RH</span>
      </div>

      {anotacoes.length === 0 ? (
        <p className={styles.vazio}>Nenhuma observação registrada ainda.</p>
      ) : [...anotacoes].reverse().map(a => (
        <div key={a.id} className={styles.anotacaoCard}>
          <div className={styles.anotacaoHeader}>
            <span className={styles.anotacaoAutor}>{a.autor}</span>
            <span className={styles.anotacaoPerfil}>{traduzirPerfil(a.autor_perfil)}</span>
            <span className={styles.anotacaoData}>{formatarData(a.data)}</span>
            {podeEditar && <button className={styles.btnAvalAcao} onClick={() => onExcluirAnotacao(a.id)}>🗑</button>}
          </div>
          <p className={styles.anotacaoTexto}>{a.texto}</p>
        </div>
      ))}

      {podeEditar && (
        <div className={styles.novaAnotacao}>
          <textarea className={styles.novaAnotacaoInput} rows={3} value={novaAnotacao}
            onChange={e => setNovaAnotacao(e.target.value)}
            placeholder="Adicione uma observação comportamental..." />
          <button className={styles.btnSalvarSkills} onClick={salvarAnotacao} disabled={adicionando || !novaAnotacao.trim()}>
            {adicionando ? 'Salvando...' : '+ Adicionar observação'}
          </button>
        </div>
      )}

      {podeEditar && (
        <div className={styles.resetArea}>
          <p className={styles.secaoTitulo}>Gerenciar dados</p>
          <div className={styles.resetBtns}>
            <button className={styles.btnReset} onClick={() => onResetar('disc')}>🗑 Remover DISC</button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Seção Skills ──────────────────────────────────────────────────


function ModalAvaliacao({ tipo, onClose, onSalvar }) {
  const [texto, setTexto] = useState('')
  return (
    <div className={styles.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h3 className={styles.modalTitulo}>{tipo === 'elogio' ? '⭐ Adicionar elogio' : '📝 Adicionar avaliação'}</h3>
        <textarea className={styles.modalTextarea} rows={5} value={texto}
          onChange={e => setTexto(e.target.value)}
          placeholder={tipo === 'elogio' ? 'Descreva o elogio...' : 'Escreva a avaliação...'} autoFocus />
        <div className={styles.modalAcoes}>
          <button className={styles.btnSalvarSkills} onClick={() => onSalvar(texto, tipo)}>Salvar</button>
          <button className={styles.btnCancelar} onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}

// ── Helpers ───────────────────────────────────────────────────────

function Campo({ label, valor, fullWidth }) {
  return (
    <div className={fullWidth ? `${styles.campo} ${styles.campoFull}` : styles.campo}>
      <span className={styles.campoLabel}>{label}</span>
      <span className={styles.campoValor}>{valor || <em className={styles.campoVazio}>não informado</em>}</span>
    </div>
  )
}

function iniciais(nome) { return (nome || '?').split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() }

// Seção "Como me tratar" — preferências de trato (3 gosta + 3 não gosta + observação)
function ComoMeTratar({ colab, podeEditar, colabId, onSalvar }) {
  const pref = colab.analise_json?.preferencias_trato
  const [editando, setEditando] = useState(false)
  const [gosta, setGosta] = useState(['', '', ''])
  const [naoGosta, setNaoGosta] = useState(['', '', ''])
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)

  function abrirEdicao() {
    const g = pref?.gosta || []
    const n = pref?.nao_gosta || []
    setGosta([g[0] || '', g[1] || '', g[2] || ''])
    setNaoGosta([n[0] || '', n[1] || '', n[2] || ''])
    setObs(pref?.observacao || '')
    setEditando(true)
  }

  async function salvar() {
    setSalvando(true)
    try {
      const novaAnalise = {
        ...(colab.analise_json || {}),
        preferencias_trato: {
          gosta: gosta.map(g => g.trim()).filter(Boolean),
          nao_gosta: naoGosta.map(n => n.trim()).filter(Boolean),
          observacao: obs.trim() || null,
          preenchido_por: 'rh',
          preenchido_em: new Date().toISOString(),
        },
      }
      await supabase.from('colaboradores').update({ analise_json: novaAnalise }).eq('id', colabId)
      setEditando(false)
      onSalvar && onSalvar()
    } catch (e) {
      alert('Erro ao salvar: ' + e.message)
    }
    setSalvando(false)
  }

  function setItem(lista, setLista, i, v) { const x = [...lista]; x[i] = v; setLista(x) }

  return (
    <div>
      <div className={styles.comoTratarHeader}>
        <p className={styles.secaoTitulo}>💛 Como me tratar</p>
        {podeEditar && !editando && (
          <button className={styles.btnEditarPref} onClick={abrirEdicao}>
            {pref ? 'Editar' : '+ Adicionar'}
          </button>
        )}
      </div>

      {!editando && !pref && (
        <p className={styles.comoTratarVazio}>
          Nenhuma preferência registrada. O RH pode adicionar manualmente ou enviar o link "Como me tratar" para o colaborador preencher.
        </p>
      )}

      {!editando && pref && (
        <>
          <div className={styles.comoTratarGrid}>
            {pref.gosta?.length > 0 && (
              <div className={styles.comoTratarCol}>
                <p className={styles.comoTratarSub}>😊 Gosta</p>
                <ul className={styles.comoTratarLista}>
                  {pref.gosta.map((g, i) => <li key={i} className={styles.itemGosta}>{g}</li>)}
                </ul>
              </div>
            )}
            {pref.nao_gosta?.length > 0 && (
              <div className={styles.comoTratarCol}>
                <p className={styles.comoTratarSub}>🚫 Não gosta</p>
                <ul className={styles.comoTratarLista}>
                  {pref.nao_gosta.map((n, i) => <li key={i} className={styles.itemNaoGosta}>{n}</li>)}
                </ul>
              </div>
            )}
          </div>
          {pref.observacao && (
            <div className={styles.comoTratarObs}>
              <p className={styles.comoTratarSub}>Observação</p>
              <p className={styles.comoTratarObsTexto}>{pref.observacao}</p>
            </div>
          )}
          {pref.preenchido_por && (
            <p className={styles.comoTratarOrigem}>
              Preenchido {pref.preenchido_por === 'colaborador' ? 'pelo colaborador' : 'pelo RH'}
            </p>
          )}
        </>
      )}

      {editando && (
        <div className={styles.comoTratarEdicao}>
          <p className={styles.comoTratarSub}>😊 3 coisas que gosta</p>
          {gosta.map((v, i) => (
            <input key={i} className={styles.inputPref} value={v} maxLength={120}
              placeholder={`Gosta #${i+1}`}
              onChange={e => setItem(gosta, setGosta, i, e.target.value)} />
          ))}
          <p className={styles.comoTratarSub} style={{ marginTop: '12px' }}>🚫 3 coisas que não gosta</p>
          {naoGosta.map((v, i) => (
            <input key={i} className={styles.inputPref} value={v} maxLength={120}
              placeholder={`Não gosta #${i+1}`}
              onChange={e => setItem(naoGosta, setNaoGosta, i, e.target.value)} />
          ))}
          <p className={styles.comoTratarSub} style={{ marginTop: '12px' }}>💬 Observação (opcional)</p>
          <textarea className={styles.textareaPref} rows={3} value={obs} maxLength={500}
            onChange={e => setObs(e.target.value)} />
          <div className={styles.comoTratarBotoes}>
            <button className={styles.btnSalvarPref} onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando...' : 'Salvar'}
            </button>
            <button className={styles.btnCancelarPref} onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  )
}

// Monta o "texto" do DISC a partir do cálculo real (disc_pct + arquétipos),
// garantindo que o perfil exibido bata sempre com o gráfico de barras.
function discDerivadoDoCalculo(discPct) {
  const pred = discPct.predominante
  const sec  = discPct.secundario
  const arqP = ARQUETIPOS[pred]
  if (!arqP) return null
  const infoP = DISC_INFO[pred]
  const infoS = sec ? DISC_INFO[sec] : null

  return {
    perfil_predominante: `${pred} — ${infoP.nome}`,
    perfil_secundario: infoS ? `${sec} — ${infoS.nome}` : null,
    descricao: arqP.descricao,
    pontos_fortes: infoP.tags || [],
    pontos_atencao: (arqP.desenvolver || []).map(d => d.replace(/;$/, '')),
    recomendacao_gestao: arqP.valor_org,
  }
}

function formatarData(iso) { if (!iso) return '—'; return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) }
function traduzirPerfil(p) { return { super_admin: 'Super Admin', gestor: 'Gestor', rh: 'RH', colaborador: 'Colaborador' }[p] || p || '' }