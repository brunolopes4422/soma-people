import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { analisarCandidato } from '../../lib/iaService'
import PerfilComportamental from '../../components/talent/PerfilComportamental'
import RespostasTestes from '../../components/talent/RespostasTestes'
import styles from './TriagemCandidatos.module.css'

// Rótulos das respostas — alinhados com as 6 perguntas do Trabalhe Conosco
const RESPOSTAS_LABELS = [
  ['motivacao',     'Interesse na Soma Prime'],
  ['objetivo',      'Maior objetivo profissional'],
  ['ambiente',      'Situação que superou um desafio'],
  ['pontos_fortes', 'Atividades com mais facilidade'],
  ['dificuldades',  'O que busca desenvolver'],
  ['diferencial',   'Maior diferencial'],
]

export default function TriagemCandidatos() {
  const navigate = useNavigate()
  const [candidatos, setCandidatos]       = useState([])
  const [selecionado, setSelecionado]     = useState(null)
  const [loading, setLoading]             = useState(true)
  const [analisando, setAnalisando]       = useState(false)
  const [salvando, setSalvando]           = useState(false)
  const [deletando, setDeletando]         = useState(null)
  const [carregandoPDF, setCarregandoPDF] = useState(false)
  const [pdfUrl, setPdfUrl]               = useState(null)
  const [pdfBase64, setPdfBase64]         = useState(null)
  const [form, setForm]                   = useState(null)
  const [busca, setBusca]                 = useState('')
  const [filtroStatus, setFiltroStatus]   = useState('todos')
  const [filtroSetor, setFiltroSetor]     = useState('todos')
  const [ordenacao, setOrdenacao]         = useState('recentes')

  useEffect(() => { carregar() }, [])

  // Lista de setores pretendidos únicos (para o filtro)
  const setoresDisponiveis = ['todos', ...Array.from(new Set(
    candidatos.map(c => c.analise_json?.setor_pretendido).filter(Boolean)
  )).sort()]

  // Aplica busca + filtros + ordenação
  const candidatosFiltrados = candidatos
    .filter(c => {
      const mBusca = !busca ||
        c.nome?.toLowerCase().includes(busca.toLowerCase()) ||
        c.email?.toLowerCase().includes(busca.toLowerCase())
      const mStatus = filtroStatus === 'todos' || c.status === filtroStatus
      const mSetor  = filtroSetor === 'todos' || c.analise_json?.setor_pretendido === filtroSetor
      return mBusca && mStatus && mSetor
    })
    .sort((a, b) => {
      if (ordenacao === 'nome') return (a.nome || '').localeCompare(b.nome || '')
      if (ordenacao === 'antigos') return new Date(a.created_at) - new Date(b.created_at)
      return new Date(b.created_at) - new Date(a.created_at) // recentes (padrão)
    })

  async function carregar() {
    setLoading(true)
    const { data } = await supabase
      .from('candidatos').select('*')
      .in('status', ['novo','analisado'])
      .order('created_at', { ascending: false })
    setCandidatos(data ?? [])
    setLoading(false)
  }

  async function selecionar(c) {
    setSelecionado(c); setPdfUrl(null); setPdfBase64(null)
    setForm({
      nome: c.nome, email: c.email, telefone: c.telefone || '',
      nivel: c.nivel || 'medio',
      area_indicada: c.analise_json?.area_indicada || '',
      perfil: c.analise_json?.perfil || '',
      habilidades: (c.analise_json?.habilidades || []).join(', '),
      pontos_fracos: (c.analise_json?.pontos_fracos || []).join(', '),
      notas_admin: c.notas_admin || '',
    })
    if (c.curriculo_url) {
      setCarregandoPDF(true)
      try {
        const { data } = await supabase.storage.from('curriculos').createSignedUrl(c.curriculo_url, 3600)
        if (data?.signedUrl) setPdfUrl(data.signedUrl)
      } catch {}
      setCarregandoPDF(false)
    }
  }

  function atualizar(campo, valor) { setForm(f => ({ ...f, [campo]: valor })) }

  async function extrairBase64(url) {
    try {
      const res = await fetch(url)
      const blob = await res.blob()
      return new Promise(resolve => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.readAsDataURL(blob)
      })
    } catch { return null }
  }

  async function analisarComIA() {
    setAnalisando(true)
    try {
      let base64 = pdfBase64
      if (!base64 && pdfUrl) { base64 = await extrairBase64(pdfUrl); if (base64) setPdfBase64(base64) }
      const resultado = await analisarCandidato({
        curriculo: selecionado.curriculo_texto || '',
        pdfBase64: base64,
        respostas: selecionado.respostas_json,
      })
      setForm(f => ({
        ...f,
        nivel: resultado.nivel, area_indicada: resultado.area_indicada,
        perfil: resultado.perfil,
        habilidades: (resultado.habilidades || []).join(', '),
        pontos_fracos: (resultado.pontos_fracos || []).join(', '),
      }))
    } catch (e) { alert('Erro: ' + e.message) }
    setAnalisando(false)
  }

  async function salvar(status) {
    setSalvando(true)
    const analise_json = {
      ...(selecionado.analise_json || {}),
      area_indicada: form.area_indicada, perfil: form.perfil,
      habilidades: form.habilidades.split(',').map(h=>h.trim()).filter(Boolean),
      pontos_fracos: form.pontos_fracos.split(',').map(p=>p.trim()).filter(Boolean),
    }
    await supabase.from('candidatos').update({
      nome: form.nome, email: form.email, telefone: form.telefone,
      nivel: form.nivel,
      analise_json, notas_admin: form.notas_admin, status,
    }).eq('id', selecionado.id)
    await carregar(); setSelecionado(null); setForm(null); setPdfUrl(null); setSalvando(false)
  }

  async function deletar(candidato) {
    if (!confirm(`Excluir ${candidato.nome} da triagem? Esta ação não pode ser desfeita.`)) return
    setDeletando(candidato.id)
    const { data: convites } = await supabase
      .from('formulario_convites').select('id').eq('candidato_id', candidato.id)
    if (convites?.length) {
      await supabase.from('formulario_respostas').delete()
        .in('convite_id', convites.map(c => c.id))
      await supabase.from('formulario_convites').delete().eq('candidato_id', candidato.id)
    }
    await supabase.from('candidatos').delete().eq('id', candidato.id)
    if (selecionado?.id === candidato.id) { setSelecionado(null); setForm(null) }
    setDeletando(null)
    await carregar()
  }

  const novos    = candidatos.filter(c => c.status === 'novo').length
  const pendentes = candidatos.filter(c => c.status === 'analisado').length

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Triagem de candidatos</h1>
          <p className={styles.subtitle}>{novos} novos · {pendentes} revisando · {candidatos.length} no total</p>
        </div>
        <button className={styles.btnVoltar} onClick={() => navigate('/talentos')}>← Banco</button>
      </div>

      {/* Busca + filtros */}
      <div className={styles.controles}>
        <input className={styles.buscaInput}
          placeholder="🔍 Buscar por nome ou email..."
          value={busca} onChange={e => setBusca(e.target.value)} />
        <div className={styles.filtrosLinha}>
          <div className={styles.filtroGrupo}>
            {[['todos','Todos'],['novo','Novos'],['analisado','Revisando']].map(([v,l]) => (
              <button key={v}
                className={`${styles.chip} ${filtroStatus === v ? styles.chipOn : ''}`}
                onClick={() => setFiltroStatus(v)}>{l}</button>
            ))}
          </div>
          <select className={styles.select} value={filtroSetor} onChange={e => setFiltroSetor(e.target.value)}>
            {setoresDisponiveis.map(s => (
              <option key={s} value={s}>{s === 'todos' ? 'Todos os setores' : s}</option>
            ))}
          </select>
          <select className={styles.select} value={ordenacao} onChange={e => setOrdenacao(e.target.value)}>
            <option value="recentes">Mais recentes</option>
            <option value="antigos">Mais antigos</option>
            <option value="nome">Nome (A-Z)</option>
          </select>
        </div>
      </div>

      <div className={styles.layout}>
        <div className={styles.lista}>
          {loading ? <p className={styles.estado}>Carregando...</p>
          : candidatosFiltrados.length === 0 ? <p className={styles.estado}>Nenhum candidato encontrado.</p>
          : candidatosFiltrados.map(c => (
            <div key={c.id} className={`${styles.listaItemWrap} ${selecionado?.id === c.id ? styles.listaAtivo : ''}`}>
              <button className={styles.listaItem} onClick={() => selecionar(c)}>
                <div className={styles.listaAvatar}>{iniciais(c.nome)}</div>
                <div className={styles.listaInfo}>
                  <div className={styles.listaTopo}>
                    <span className={styles.listaNome}>{c.nome}</span>
                    <span className={`${styles.badge} ${c.status === 'novo' ? styles.badgeNovo : styles.badgeRevisar}`}>
                      {c.status === 'novo' ? 'Novo' : 'Revisar'}
                    </span>
                  </div>
                  <span className={styles.listaEmail}>{c.email}</span>
                  {c.analise_json?.setor_pretendido && (
                    <span className={styles.listaCargo}>🎯 {c.analise_json.setor_pretendido}</span>
                  )}
                  <div className={styles.listaFlags}>
                    {c.analise_json?.disc_pct?.predominante && (
                      <span className={styles.flagDisc}>DISC: {c.analise_json.disc_pct.predominante}</span>
                    )}
                    {c.curriculo_url && <span className={styles.flagPDF}>PDF</span>}
                    <span className={styles.listaData}>{new Date(c.created_at).toLocaleDateString('pt-BR')}</span>
                  </div>
                </div>
              </button>
              <button
                className={styles.btnDeleteLista}
                onClick={() => deletar(c)}
                disabled={deletando === c.id}
                title="Excluir candidato"
              >
                {deletando === c.id ? '...' : '🗑'}
              </button>
            </div>
          ))}
        </div>

        {!form ? (
          <div className={styles.vazio}><p>Selecione um candidato para revisar</p></div>
        ) : (
          <div className={styles.painel}>
            <div className={styles.painelHeader}>
              <div>
                <h2 className={styles.painelNome}>{form.nome}</h2>
                {selecionado?.analise_json?.setor_pretendido && (
                  <span className={styles.cargoPretendido}>🎯 Quer trabalhar em: {selecionado.analise_json.setor_pretendido}</span>
                )}
              </div>
              <div className={styles.painelAcoes}>
                {carregandoPDF && <span className={styles.loadingPDF}>Carregando PDF...</span>}
                {pdfUrl && !carregandoPDF && (
                  <button className={styles.btnPDF} onClick={() => window.open(pdfUrl,'_blank')}>📄 Ver</button>
                )}
                {pdfUrl && !carregandoPDF && (
                  <a href={pdfUrl} download className={styles.btnDownload}>↓ Baixar</a>
                )}
                {!selecionado?.curriculo_url && !carregandoPDF && (
                  <span className={styles.semPDF}>Sem currículo</span>
                )}
                <button className={styles.btnIA} onClick={analisarComIA} disabled={analisando}>
                  {analisando ? '⏳ Analisando...' : '🤖 Analisar com IA'}
                </button>
              </div>
            </div>

            {pdfUrl && <div className={styles.avisoPDF}>📎 PDF disponível — a IA vai ler o currículo na análise.</div>}

            {/* Perfil comportamental completo (DISC + Eneagrama + integrada) */}
            {selecionado?.analise_json && (
              <div className={styles.secao}>
                <p className={styles.secaoTitulo}>Perfil comportamental</p>
                <PerfilComportamental analiseJson={selecionado.analise_json} />
                <RespostasTestes candidatoId={selecionado.id} analiseJson={selecionado.analise_json} />
              </div>
            )}

            <div className={styles.secao}>
              <p className={styles.secaoTitulo}>Dados básicos</p>
              <div className={styles.grid2}>
                <Campo label="Nome" valor={form.nome} onChange={v => atualizar('nome', v)} />
                <Campo label="Email" valor={form.email} onChange={v => atualizar('email', v)} />
                <Campo label="Telefone" valor={form.telefone} onChange={v => atualizar('telefone', v)} />
                <div className={styles.campo}>
                  <label>Nível</label>
                  <select value={form.nivel} onChange={e => atualizar('nivel', e.target.value)}>
                    <option value="iniciante">Iniciante</option>
                    <option value="medio">Médio</option>
                    <option value="avancado">Avançado</option>
                  </select>
                </div>
                <div className={styles.campo} style={{ gridColumn: '1/-1' }}>
                  <label>Área indicada</label>
                  <input value={form.area_indicada} onChange={e => atualizar('area_indicada', e.target.value)} />
                </div>
              </div>
            </div>

            <div className={styles.secao}>
              <p className={styles.secaoTitulo}>Análise</p>
              <div className={styles.campo}>
                <label>Perfil comportamental</label>
                <textarea rows={3} value={form.perfil} onChange={e => atualizar('perfil', e.target.value)} />
              </div>
              <div className={styles.grid2}>
                <div className={styles.campo}>
                  <label>Habilidades (vírgula)</label>
                  <textarea rows={2} value={form.habilidades} onChange={e => atualizar('habilidades', e.target.value)} />
                </div>
                <div className={styles.campo}>
                  <label>Pontos fracos (vírgula)</label>
                  <textarea rows={2} value={form.pontos_fracos} onChange={e => atualizar('pontos_fracos', e.target.value)} />
                </div>
              </div>
            </div>

            {selecionado?.respostas_json && Object.keys(selecionado.respostas_json).length > 0 && (
              <div className={styles.secao}>
                <p className={styles.secaoTitulo}>Respostas da entrevista</p>
                {RESPOSTAS_LABELS.map(([k,l]) =>
                  selecionado.respostas_json[k] ? (
                    <div key={k} className={styles.resposta}>
                      <span className={styles.respostaLabel}>{l}</span>
                      <p className={styles.respostaTexto}>{selecionado.respostas_json[k]}</p>
                    </div>
                  ) : null
                )}
              </div>
            )}

            <div className={styles.secao}>
              <p className={styles.secaoTitulo}>Notas internas</p>
              <div className={styles.campo}>
                <label>Observações</label>
                <textarea rows={3} value={form.notas_admin}
                  onChange={e => atualizar('notas_admin', e.target.value)}
                  placeholder="Impressões, pontos de atenção..." />
              </div>
            </div>

            <div className={styles.acoes}>
              <button className={styles.btnAprovar} onClick={() => salvar('aprovado')} disabled={salvando}>✓ Aprovar</button>
              <button className={styles.btnSalvar}  onClick={() => salvar('analisado')} disabled={salvando}>Salvar</button>
              <button className={styles.btnRejeitar} onClick={() => salvar('rejeitado')} disabled={salvando}>✕ Rejeitar</button>
              <button className={styles.btnRejeitar} style={{marginLeft:'auto'}}
                onClick={() => deletar(selecionado)} disabled={deletando === selecionado?.id}>
                🗑 Excluir
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Campo({ label, valor, onChange }) {
  return (
    <div className={styles.campo}>
      <label>{label}</label>
      <input value={valor} onChange={e => onChange(e.target.value)} />
    </div>
  )
}

function iniciais(nome) { return (nome||'?').split(' ').slice(0,2).map(n=>n[0]).join('').toUpperCase() }