import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { DISC_INFO } from '../lib/discService'
import styles from './DashboardEquipe.module.css'

const PERFIS = [
  { id: 'perfil_campo',       label: 'Campo',         icon: '🏃' },
  { id: 'perfil_atendimento', label: 'Atendimento',   icon: '🎧' },
  { id: 'perfil_execucao',    label: 'Execução',      icon: '⚙️' },
  { id: 'perfil_lideranca',   label: 'Liderança',     icon: '👑' },
  { id: 'perfil_prova_fogo',  label: 'Prova de fogo', icon: '🔥' },
]

export default function DashboardEquipe() {
  const navigate = useNavigate()
  const [colaboradores, setColaboradores] = useState([])
  const [metas, setMetas]                 = useState([])
  const [atestados, setAtestados]         = useState([])
  const [ferias, setFerias]               = useState([])
  const [movimentacao, setMovimentacao]   = useState([])
  const [mesRot, setMesRot]               = useState(new Date().getMonth())
  const [anoRot, setAnoRot]               = useState(new Date().getFullYear())
  const [loading, setLoading]             = useState(true)
  const [filtroDept, setFiltroDept]       = useState('todos')
  const [modalLista, setModalLista]       = useState(null) // { titulo, itens: [{id,nome,extra}] }

  useEffect(() => { carregar() }, [])

  async function carregar() {
    setLoading(true)
    const { data } = await supabase
      .from('colaboradores')
      .select('id,nome,cargo,departamento,foto_url,status,score_geral,skills_json,analise_json,data_nascimento,pdi,data_admissao,data_desligamento')
      .eq('status', 'ativo').order('nome')
    setColaboradores(data ?? [])

    // Busca admissões e desligamentos (todos, inclusive desligados) para rotatividade
    try {
      const { data: mov } = await supabase
        .from('colaboradores')
        .select('id,nome,data_admissao,data_desligamento,status')
      setMovimentacao(mov ?? [])
    } catch { setMovimentacao([]) }

    try {
      const { data: m } = await supabase.from('metas').select('*')
      setMetas(m ?? [])
    } catch { setMetas([]) }

    try {
      const { data: at } = await supabase.from('atestados_medicos').select('*')
      setAtestados(at ?? [])
    } catch { setAtestados([]) }

    try {
      const { data: fe } = await supabase.from('ferias').select('*')
      setFerias(fe ?? [])
    } catch { setFerias([]) }

    setLoading(false)
  }

  const departamentos = ['todos', ...new Set(colaboradores.map(c => c.departamento).filter(Boolean))]
  const filtrados = filtroDept === 'todos' ? colaboradores : colaboradores.filter(c => c.departamento === filtroDept)

  // ── Perfil DISC médio da equipe ──────────────────────────────
  const comDisc = filtrados.filter(c => c.analise_json?.disc_pct?.total > 0)
  const discMedio = { D: 0, I: 0, S: 0, C: 0 }
  if (comDisc.length > 0) {
    comDisc.forEach(c => {
      const d = c.analise_json.disc_pct
      discMedio.D += d.D || 0; discMedio.I += d.I || 0
      discMedio.S += d.S || 0; discMedio.C += d.C || 0
    })
    discMedio.D = +(discMedio.D / comDisc.length).toFixed(1)
    discMedio.I = +(discMedio.I / comDisc.length).toFixed(1)
    discMedio.S = +(discMedio.S / comDisc.length).toFixed(1)
    discMedio.C = +(discMedio.C / comDisc.length).toFixed(1)
  }
  const totalDisc = discMedio.D + discMedio.I + discMedio.S + discMedio.C || 1

  // ── PDIs ─────────────────────────────────────────────────────
  const comPDI = filtrados.filter(c => c.pdi && c.pdi.trim().length > 0)
  const semPDI = filtrados.filter(c => !c.pdi || c.pdi.trim().length === 0)

  // ── Metas alcançadas ─────────────────────────────────────────
  const idsFiltrados = new Set(filtrados.map(c => c.id))
  const metasFiltradas = metas.filter(m => idsFiltrados.has(m.colaborador_id))
  const metasAlcancadas = metasFiltradas.filter(m => m.status === 'alcancada')

  // ── Rotatividade (turnover) com filtro de mês/ano ────────────
  const anoAtual = new Date().getFullYear()

  function noMesFiltro(dataStr) {
    if (!dataStr) return false
    const d = new Date(dataStr + 'T00:00')
    return d.getFullYear() === anoRot && d.getMonth() === mesRot
  }
  function noAnoFiltro(dataStr) {
    if (!dataStr) return false
    return new Date(dataStr + 'T00:00').getFullYear() === anoRot
  }

  const MESES_ROT = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

  // Listas de quem entrou/saiu no mês filtrado (com nome + id para clicar)
  const entraramMesLista = movimentacao.filter(c => noMesFiltro(c.data_admissao))
  const sairamMesLista   = movimentacao.filter(c => noMesFiltro(c.data_desligamento))
  const entraramMes = entraramMesLista.length
  const sairamMes   = sairamMesLista.length

  const entraramAno = movimentacao.filter(c => noAnoFiltro(c.data_admissao)).length
  const sairamAno   = movimentacao.filter(c => noAnoFiltro(c.data_desligamento)).length

  // anos disponíveis para o seletor (do mais recente para trás)
  const anosDisponiveis = Array.from(new Set([
    anoAtual,
    ...movimentacao.flatMap(c => [c.data_admissao, c.data_desligamento])
      .filter(Boolean).map(d => new Date(d + 'T00:00').getFullYear())
  ])).sort((a, b) => b - a)

  const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro']
  const mesAtual = new Date().getMonth()
  const diaHoje = new Date().getDate()
  const aniversariantesMes = filtrados
    .filter(c => c.data_nascimento)
    .map(c => {
      const d = new Date(c.data_nascimento + 'T00:00')
      return { nome: c.nome, dia: d.getDate(), mes: d.getMonth(), id: c.id, foto: c.foto_url }
    })
    .filter(a => a.mes === mesRot)
    .sort((a, b) => a.dia - b.dia)

  // ── Dados mensais para o gráfico de linha (admissões x desligamentos x saldo) ──
  const dadosMensais = MESES.map((_, m) => {
    const adm = movimentacao.filter(c => {
      if (!c.data_admissao) return false
      const d = new Date(c.data_admissao + 'T00:00')
      return d.getFullYear() === anoRot && d.getMonth() === m
    }).length
    const des = movimentacao.filter(c => {
      if (!c.data_desligamento) return false
      const d = new Date(c.data_desligamento + 'T00:00')
      return d.getFullYear() === anoRot && d.getMonth() === m
    }).length
    return { mes: m, adm, des, saldo: adm - des }
  })

  // ── Distribuição por faixa etária (só colaboradores ativos) ──
  const FAIXAS = [
    { label: '16-17', min: 16, max: 17 },
    { label: '18-24', min: 18, max: 24 },
    { label: '25-34', min: 25, max: 34 },
    { label: '35-44', min: 35, max: 44 },
    { label: '45-59', min: 45, max: 59 },
    { label: '60+',   min: 60, max: 200 },
  ]
  function calcularIdade(dataStr) {
    if (!dataStr) return null
    const nasc = new Date(dataStr + 'T00:00')
    const hoje = new Date()
    let idade = hoje.getFullYear() - nasc.getFullYear()
    const m = hoje.getMonth() - nasc.getMonth()
    if (m < 0 || (m === 0 && hoje.getDate() < nasc.getDate())) idade--
    return idade
  }
  const ativos = filtrados.filter(c => c.status === 'ativo')
  const idades = ativos.map(c => calcularIdade(c.data_nascimento)).filter(i => i !== null && i >= 0)
  const faixasContagem = FAIXAS.map(f => ({
    ...f,
    qtd: idades.filter(i => i >= f.min && i <= f.max).length,
    pessoas: ativos.filter(c => { const i = calcularIdade(c.data_nascimento); return i !== null && i >= f.min && i <= f.max }),
  }))
  const semIdade = ativos.length - idades.length
  const idadeMedia = idades.length ? Math.round(idades.reduce((a, b) => a + b, 0) / idades.length) : null
  const semIdadeLista = ativos.filter(c => calcularIdade(c.data_nascimento) === null)

  // ── Distribuição por geração (pelo ANO de nascimento) ──
  const GERACOES = [
    { label: 'Geração Alfa', desc: '2013+',      min: 2013, max: 3000 },
    { label: 'Geração Z',    desc: '1997–2012',  min: 1997, max: 2012 },
    { label: 'Millennials',  desc: '1981–1996',  min: 1981, max: 1996 },
    { label: 'Geração X',    desc: '1965–1980',  min: 1965, max: 1980 },
    { label: 'Baby Boomers', desc: '1946–1964',  min: 1946, max: 1964 },
  ]
  const anosNasc = ativos
    .map(c => c.data_nascimento ? new Date(c.data_nascimento + 'T00:00').getFullYear() : null)
    .filter(a => a !== null && a > 1900)
  const geracoesContagem = GERACOES.map(g => ({
    ...g,
    qtd: anosNasc.filter(a => a >= g.min && a <= g.max).length,
    pessoas: ativos.filter(c => {
      if (!c.data_nascimento) return false
      const ano = new Date(c.data_nascimento + 'T00:00').getFullYear()
      return ano >= g.min && ano <= g.max
    }),
  }))
  const geracaoPredominante = [...geracoesContagem].sort((a, b) => b.qtd - a.qtd)[0]

  // ── Tempo de casa ──────────────────────────────────────────
  function calcularTempoCasaAnos(dataStr) {
    if (!dataStr) return null
    const adm = new Date(dataStr + 'T00:00')
    const hoje = new Date()
    let anos = hoje.getFullYear() - adm.getFullYear()
    const m = hoje.getMonth() - adm.getMonth()
    if (m < 0 || (m === 0 && hoje.getDate() < adm.getDate())) anos--
    return anos
  }
  function formatarTempoCasa(dataStr) {
    if (!dataStr) return '—'
    const adm = new Date(dataStr + 'T00:00')
    const hoje = new Date()
    let totalMeses = (hoje.getFullYear() - adm.getFullYear()) * 12 + (hoje.getMonth() - adm.getMonth())
    if (hoje.getDate() < adm.getDate()) totalMeses--
    if (totalMeses < 0) totalMeses = 0
    const anos = Math.floor(totalMeses / 12)
    const meses = totalMeses % 12
    if (anos === 0) return `${meses} ${meses === 1 ? 'mês' : 'meses'}`
    if (meses === 0) return `${anos} ${anos === 1 ? 'ano' : 'anos'}`
    return `${anos} ${anos === 1 ? 'ano' : 'anos'} e ${meses} ${meses === 1 ? 'mês' : 'meses'}`
  }
  const temposCasa = ativos.map(c => calcularTempoCasaAnos(c.data_admissao)).filter(t => t !== null && t >= 0)
  const tempoCasaMedio = temposCasa.length ? +(temposCasa.reduce((a, b) => a + b, 0) / temposCasa.length).toFixed(1) : null
  const FAIXAS_TEMPO = [
    { label: 'Menos de 1 ano', min: 0, max: 0 },
    { label: '1 a 2 anos',     min: 1, max: 2 },
    { label: '3 a 5 anos',     min: 3, max: 5 },
    { label: '6 a 10 anos',    min: 6, max: 10 },
    { label: 'Mais de 10 anos',min: 11, max: 200 },
  ]
  const tempoCasaContagem = FAIXAS_TEMPO.map(f => ({
    ...f,
    qtd: temposCasa.filter(t => t >= f.min && t <= f.max).length,
    pessoas: ativos.filter(c => { const t = calcularTempoCasaAnos(c.data_admissao); return t !== null && t >= f.min && t <= f.max }),
  }))
  const maisAntigo = [...ativos].filter(c => c.data_admissao)
    .sort((a, b) => new Date(a.data_admissao) - new Date(b.data_admissao))[0]
  const rankingAntiguidade = [...ativos].filter(c => c.data_admissao)
    .map(c => ({ ...c, tempoAnos: calcularTempoCasaAnos(c.data_admissao), tempoFormatado: formatarTempoCasa(c.data_admissao) }))
    .sort((a, b) => new Date(a.data_admissao) - new Date(b.data_admissao))

  const aniversariosCasaMes = ativos
    .filter(c => c.data_admissao && new Date(c.data_admissao + 'T00:00').getMonth() === mesRot)
    .map(c => {
      const d = new Date(c.data_admissao + 'T00:00')
      return { ...c, dia: d.getDate(), anos: anoRot - d.getFullYear() }
    })
    .filter(c => c.anos > 0)
    .sort((a, b) => a.dia - b.dia)

  // ── Atestados e férias do mês filtrado (pro Resumo do Mês) ──
  const mapaNomes = {}
  colaboradores.forEach(c => { mapaNomes[c.id] = c.nome })
  const atestadosMes = atestados
    .filter(a => noMesFiltro(a.data_inicio))
    .map(a => ({ id: a.colaborador_id, nome: mapaNomes[a.colaborador_id] || 'Colaborador', dias: a.dias, dataInicio: a.data_inicio, horaInicio: a.hora_inicio, horaFim: a.hora_fim }))
    .filter(a => a.id)
    .sort((a, b) => new Date(a.dataInicio) - new Date(b.dataInicio))
  const feriasMes = ferias
    .filter(f => noMesFiltro(f.data_inicio))
    .map(f => ({ id: f.colaborador_id, nome: mapaNomes[f.colaborador_id] || 'Colaborador', dias: f.dias, dataInicio: f.data_inicio }))
    .filter(f => f.id)
    .sort((a, b) => new Date(a.dataInicio) - new Date(b.dataInicio))

  // ── Essa semana (aniversários de vida e de casa nos próximos 7 dias) ──
  function diasAteProximo(dataStr) {
    if (!dataStr) return null
    const d = new Date(dataStr + 'T00:00')
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    let prox = new Date(hoje.getFullYear(), d.getMonth(), d.getDate())
    if (prox < hoje) prox = new Date(hoje.getFullYear() + 1, d.getMonth(), d.getDate())
    return Math.round((prox - hoje) / 86400000)
  }
  const aniversariosVidaSemana = ativos
    .filter(c => c.data_nascimento && diasAteProximo(c.data_nascimento) <= 6)
    .map(c => ({ ...c, dias: diasAteProximo(c.data_nascimento) }))
    .sort((a, b) => a.dias - b.dias)
  function anoDoProximoAniversario(dataStr) {
    const d = new Date(dataStr + 'T00:00')
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    let prox = new Date(hoje.getFullYear(), d.getMonth(), d.getDate())
    if (prox < hoje) prox = new Date(hoje.getFullYear() + 1, d.getMonth(), d.getDate())
    return prox.getFullYear()
  }
  const aniversariosCasaSemana = ativos
    .filter(c => c.data_admissao && diasAteProximo(c.data_admissao) <= 6)
    .map(c => ({
      ...c,
      dias: diasAteProximo(c.data_admissao),
      anos: anoDoProximoAniversario(c.data_admissao) - new Date(c.data_admissao + 'T00:00').getFullYear(),
    }))
    .sort((a, b) => a.dias - b.dias)

  if (loading) return <p className={styles.estado}>Carregando...</p>

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Dashboard da equipe</h1>
          <p className={styles.subtitle}>
            {filtrados.length} colaboradores · {comDisc.length} com perfil DISC · perfil médio da equipe
          </p>
        </div>
        <select className={styles.deptSelect} value={filtroDept} onChange={e => setFiltroDept(e.target.value)}>
          {departamentos.map(d => (
            <option key={d} value={d}>{d === 'todos' ? '👥 Todos os departamentos' : d}</option>
          ))}
        </select>
      </div>

      {/* ── RESUMO DO MÊS (estilo "notícias") ─────────────────── */}
      <div style={{
        background: 'linear-gradient(135deg, #1E2B4A 0%, #2A3B63 100%)',
        borderRadius: 16, padding: '22px 24px', marginBottom: 24,
        boxShadow: '0 8px 24px rgba(30,43,74,0.25)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
          <p style={{ color: '#fff', fontSize: 18, fontWeight: 800, letterSpacing: -0.02 }}>
            📰 Resumo de {MESES_ROT[mesRot]} de {anoRot}
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <select value={mesRot} onChange={e => setMesRot(Number(e.target.value))}
              style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff',
                borderRadius: 8, padding: '6px 10px', fontSize: 12 }}>
              {MESES_ROT.map((m, i) => <option key={i} value={i} style={{ color: '#000' }}>{m}</option>)}
            </select>
            <select value={anoRot} onChange={e => setAnoRot(Number(e.target.value))}
              style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff',
                borderRadius: 8, padding: '6px 10px', fontSize: 12 }}>
              {anosDisponiveis.map(a => <option key={a} value={a} style={{ color: '#000' }}>{a}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
          <ResumoCard cor="#10B981" tag="CHEGADAS" emoji="🎉"
            itens={entraramMesLista} navigate={navigate}
            vazio="Ninguém entrou esse mês" />
          <ResumoCard cor="#C03030" tag="SAÍDAS" emoji="👋"
            itens={sairamMesLista} navigate={navigate}
            vazio="Ninguém saiu esse mês" />
          <ResumoCard cor="#C9A84C" tag="ANIVERSÁRIO" emoji="🎂"
            itens={aniversariantesMes} navigate={navigate}
            vazio="Nenhum aniversário esse mês"
            extra={(a) => a.dia === diaHoje && mesRot === mesAtual ? '🎉 Hoje!' : `dia ${a.dia}`} />
          <ResumoCard cor="#3B82F6" tag="ANIVERSÁRIO DE CASA" emoji="🏆"
            itens={aniversariosCasaMes} navigate={navigate}
            vazio="Ninguém completa aniversário de casa esse mês"
            extra={(a) => `${a.anos} ${a.anos === 1 ? 'ano' : 'anos'} · dia ${a.dia}`} />
          <ResumoCard cor="#8B5CF6" tag="DE FÉRIAS" emoji="🏖️"
            itens={feriasMes} navigate={navigate}
            vazio="Ninguém tirou férias esse mês"
            extra={(a) => `${a.dias} ${a.dias === 1 ? 'dia' : 'dias'}`} />
          <ResumoCard cor="#F59E0B" tag="ATESTADOS" emoji="🩺"
            itens={atestadosMes} navigate={navigate}
            vazio="Nenhum atestado esse mês"
            extra={(a) => a.horaInicio ? `${a.horaInicio.slice(0,5)}-${a.horaFim.slice(0,5)}` : `${a.dias} ${a.dias === 1 ? 'dia' : 'dias'}`} />
        </div>
      </div>

      <div className={styles.discCard}>
        <div className={styles.discCardHeader}>
          <span className={styles.discCardIcon}>🧭</span>
          <div>
            <p className={styles.discCardTitulo}>Entenda o perfil da sua equipe</p>
            <p className={styles.discCardDesc}>
              Com o DISC, conseguimos traçar o perfil comportamental médio do time. Em média, seus colaboradores são:
            </p>
          </div>
        </div>

        {comDisc.length === 0 ? (
          <p className={styles.discVazio}>Nenhum colaborador com teste DISC ainda. Os perfis aparecerão aqui conforme os testes forem respondidos.</p>
        ) : (
          <div className={styles.discFaixa}>
            {['D','I','S','C'].map(letra => (
              <div key={letra} className={styles.discFaixaCol}>
                <span className={styles.discFaixaLetra} style={{ color: DISC_INFO[letra].cor }}>{letra}</span>
                <div className={styles.discFaixaBarra}>
                  <div className={styles.discFaixaFill} style={{ width: ((discMedio[letra]/totalDisc)*100)+'%', background: DISC_INFO[letra].cor }} />
                </div>
                <span className={styles.discFaixaPct}>{discMedio[letra]}%</span>
                <span className={styles.discFaixaNome}>{DISC_INFO[letra].nome}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── CARDS DE MÉTRICAS ─────────────────────────────────── */}
      <p className={styles.secaoLabel}>Acompanhe o desenvolvimento dos seus colaboradores</p>
      <div className={styles.metricasGrid}>

        <div className={`${styles.metricaCard} ${styles.metricaClicavel}`}
          onClick={() => navigate('/relatorios?aba=pendencias&foco=pdi')}>
          <div className={styles.metricaIcone} style={{ background: 'rgba(26,122,74,0.1)' }}>📈</div>
          <span className={styles.metricaLabel}>PDIs cadastrados</span>
          <span className={styles.metricaNum}>{comPDI.length}</span>
          <span className={styles.metricaSub}>colaboradores com plano ativo →</span>
        </div>

        <div className={`${styles.metricaCard} ${styles.metricaClicavel}`}
          onClick={() => navigate('/relatorios?aba=pendencias&foco=pdi')}>
          <div className={styles.metricaIcone} style={{ background: 'rgba(192,48,48,0.1)' }}>⚠️</div>
          <span className={styles.metricaLabel}>Colaboradores sem PDI</span>
          <span className={styles.metricaNum}>{semPDI.length}</span>
          <span className={styles.metricaSub}>ver pendentes →</span>
        </div>

        {/* Aniversários do mês */}
        <div className={`${styles.metricaCard} ${styles.metricaCardAniv}`}>
          <div className={styles.anivHeader}>
            <div className={styles.metricaIcone} style={{ background: 'rgba(37,99,235,0.1)', marginBottom: 0 }}>🎂</div>
            <div>
              <span className={styles.metricaLabel}>Aniversariantes de {MESES[mesRot]}</span>
              <span className={styles.anivContador}>{aniversariantesMes.length} {aniversariantesMes.length === 1 ? 'pessoa' : 'pessoas'}</span>
            </div>
          </div>
          {aniversariantesMes.length === 0 ? (
            <span className={styles.metricaSub}>Nenhum aniversário neste mês</span>
          ) : (
            <div className={styles.anivLista}>
              {aniversariantesMes.map(a => (
                <div key={a.id}
                  className={`${styles.anivItem} ${mesRot === mesAtual && a.dia === diaHoje ? styles.anivHoje : ''}`}
                  onClick={() => navigate(`/colaboradores/${a.id}`)}>
                  <span className={styles.anivDiaBadge}>{String(a.dia).padStart(2,'0')}</span>
                  <span className={styles.anivItemNome}>{a.nome}{mesRot === mesAtual && a.dia === diaHoje ? ' 🎉' : ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── ROTATIVIDADE (turnover) ───────────────────────────── */}
      <div className={styles.rotatividadeCard}>
        <div className={styles.rotHeader}>
          <span className={styles.rotTitulo}>📊 Rotatividade de pessoal</span>
          <div className={styles.rotFiltro}>
            <select value={mesRot} onChange={e => setMesRot(Number(e.target.value))} className={styles.rotSelect}>
              {MESES_ROT.map((m, i) => <option key={i} value={i}>{m}</option>)}
            </select>
            <select value={anoRot} onChange={e => setAnoRot(Number(e.target.value))} className={styles.rotSelect}>
              {anosDisponiveis.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        </div>

        <div className={styles.rotGrid}>
          {/* Entraram no mês */}
          <div className={styles.rotBloco}>
            <div className={styles.rotBlocoTopo}>
              <span className={styles.rotBlocoLabel}>Entraram em {MESES_ROT[mesRot]}</span>
              <span className={`${styles.rotNum} ${styles.rotEntrada}`}>+{entraramMes}</span>
            </div>
            {entraramMesLista.length === 0 ? (
              <span className={styles.rotVazio}>Nenhuma admissão neste mês</span>
            ) : (
              <div className={styles.rotLista}>
                {entraramMesLista.map(c => (
                  <span key={c.id} className={styles.rotNome} onClick={() => navigate(`/colaboradores/${c.id}`)}>
                    {c.nome}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Saíram no mês */}
          <div className={styles.rotBloco}>
            <div className={styles.rotBlocoTopo}>
              <span className={styles.rotBlocoLabel}>Saíram em {MESES_ROT[mesRot]}</span>
              <span className={`${styles.rotNum} ${styles.rotSaida}`}>−{sairamMes}</span>
            </div>
            {sairamMesLista.length === 0 ? (
              <span className={styles.rotVazio}>Nenhum desligamento neste mês</span>
            ) : (
              <div className={styles.rotLista}>
                {sairamMesLista.map(c => (
                  <span key={c.id} className={styles.rotNome} onClick={() => navigate(`/colaboradores/${c.id}`)}>
                    {c.nome}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Total do ano */}
        <div className={styles.rotAno}>
          <span className={styles.rotAnoLabel}>Total em {anoRot}:</span>
          <span className={styles.rotAnoItem}><strong className={styles.rotEntrada}>+{entraramAno}</strong> admissões</span>
          <span className={styles.rotAnoItem}><strong className={styles.rotSaida}>−{sairamAno}</strong> desligamentos</span>
          <span className={styles.rotAnoItem}>saldo <strong>{entraramAno - sairamAno >= 0 ? '+' : ''}{entraramAno - sairamAno}</strong></span>
        </div>

        {/* Gráfico de linha: admissões x desligamentos x saldo ao longo do ano */}
        {(entraramAno > 0 || sairamAno > 0) && (
          <div className={styles.rotGrafico}>
            <LinhaRotatividade dados={dadosMensais} />
            <div className={styles.rotLegenda}>
              <div className={styles.rotLegendaItem}>
                <span className={styles.rotLegendaLinha} style={{ background: '#1A7A4A' }} />
                Admissões
              </div>
              <div className={styles.rotLegendaItem}>
                <span className={styles.rotLegendaLinha} style={{ background: '#C03030' }} />
                Desligamentos
              </div>
              <div className={styles.rotLegendaItem}>
                <span className={styles.rotLegendaLinha} style={{ background: '#B8973D' }} />
                Saldo
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Card de distribuição por faixa etária */}
      <div className={styles.idadeCard}>
        <div className={styles.idadeHeader}>
          <h2 className={styles.secaoTituloDash}>👥 Faixa etária da equipe</h2>
          <div className={styles.idadeBadges}>
            {idadeMedia && <span className={styles.idadeMedia}>Idade média: {idadeMedia} anos</span>}
            {geracaoPredominante && geracaoPredominante.qtd > 0 && (
              <span className={styles.idadeMedia}>Predomina: {geracaoPredominante.label}</span>
            )}
          </div>
        </div>
        {idades.length === 0 ? (
          <p className={styles.idadeNota}>Nenhuma data de nascimento cadastrada ainda.</p>
        ) : (
          <>
            <DistribuicaoIdade faixas={faixasContagem} total={idades.length}
              aoClicar={(f) => setModalLista({ titulo: `Faixa etária: ${f.label} anos`, itens: f.pessoas })} />

            <div className={styles.geracaoDivisor} />
            <p className={styles.geracaoTitulo}>Por geração</p>
            <DistribuicaoIdade faixas={geracoesContagem.map(g => ({ label: g.label, sub: g.desc, qtd: g.qtd, pessoas: g.pessoas }))} total={anosNasc.length} comSub
              aoClicar={(f) => setModalLista({ titulo: f.label, itens: f.pessoas })} />
          </>
        )}
        {semIdade > 0 && (
          <p className={styles.idadeNota} style={{ cursor: 'pointer', textDecoration: 'underline' }}
            onClick={() => setModalLista({ titulo: 'Sem data de nascimento cadastrada', itens: semIdadeLista })}>
            {semIdade} colaborador(es) sem data de nascimento cadastrada. Ver quem →
          </p>
        )}
      </div>

      {/* ── TEMPO DE CASA ──────────────────────────────────────── */}
      {temposCasa.length > 0 && (
        <div className={styles.idadeCard}>
          <div className={styles.idadeHeader}>
            <h2 className={styles.secaoTituloDash}>🏆 Tempo de casa</h2>
            {filtroDept !== 'todos' && (
              <span className={styles.idadeMedia}>📍 {filtroDept}</span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 140, background: '#F8F6F2', borderRadius: 12, padding: '14px 16px' }}>
              <p style={{ fontSize: 22, fontWeight: 800, color: '#1E2B4A' }}>{tempoCasaMedio ?? '—'}</p>
              <p style={{ fontSize: 11, color: '#8C8680' }}>anos em média</p>
            </div>
            <div style={{ flex: 1, minWidth: 140, background: '#F8F6F2', borderRadius: 12, padding: '14px 16px' }}>
              <p style={{ fontSize: 22, fontWeight: 800, color: '#1E2B4A' }}>{ativos.length}</p>
              <p style={{ fontSize: 11, color: '#8C8680' }}>pessoas na equipe</p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            {/* Barras coloridas por faixa */}
            <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {tempoCasaContagem.filter(f => f.qtd > 0).map((f, idx) => {
                const pct = Math.round((f.qtd / temposCasa.length) * 100)
                const cor = CORES_IDADE[idx % CORES_IDADE.length]
                return (
                  <div key={f.label} style={{ cursor: 'pointer' }}
                    onClick={() => setModalLista({ titulo: `Tempo de casa: ${f.label}`, itens: f.pessoas })}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: 13, color: '#2A2A2A', fontWeight: 500 }}>{f.label}</span>
                      <span style={{ fontSize: 12, color: '#8C8680' }}>{f.qtd} · {pct}%</span>
                    </div>
                    <div style={{ height: 10, background: '#F0ECE6', borderRadius: 5, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: cor, borderRadius: 5, transition: 'width .3s' }} />
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Ranking dos mais antigos — lista completa, com rolagem */}
            <div style={{ flex: 1, minWidth: 240 }}>
              <p style={{ fontSize: 12, fontWeight: 700, color: '#8C8680', textTransform: 'uppercase', letterSpacing: 0.04, marginBottom: 10 }}>
                🎖️ Top permanência <span style={{ fontWeight: 400, textTransform: 'none' }}>({rankingAntiguidade.length})</span>
              </p>
              <div style={{ maxHeight: 260, overflowY: 'auto', paddingRight: 4 }}>
                {rankingAntiguidade.map((p, i) => (
                  <div key={p.id} onClick={() => navigate(`/colaboradores/${p.id}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', cursor: 'pointer',
                      borderBottom: i < rankingAntiguidade.length - 1 ? '1px solid #F0ECE6' : 'none' }}>
                    <span style={{ fontSize: 16, width: 22, textAlign: 'center', flexShrink: 0 }}>
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}º`}
                    </span>
                    <span style={{ fontSize: 13, color: '#2A2A2A', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nome}</span>
                    <span style={{ fontSize: 12, color: '#B8973D', fontWeight: 700, flexShrink: 0 }}>{p.tempoFormatado}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className={styles.interpretarCard}>
        <div className={styles.interpretarHeader}>
          <span className={styles.interpretarIcon}>💡</span>
          <span className={styles.interpretarTitulo}>Como interpretar o DISC</span>
        </div>
        <div className={styles.interpretarGrid}>
          {['D','I','S','C'].map(letra => (
            <div key={letra} className={styles.interpretarItem}>
              <div className={styles.interpretarLetraRow}>
                <span className={styles.interpretarLetra} style={{ color: DISC_INFO[letra].cor }}>{letra}</span>
                <span className={styles.interpretarNome}>{DISC_INFO[letra].nome}</span>
              </div>
              <p className={styles.interpretarTraits}>{DISC_INFO[letra].traits}</p>
              <div className={styles.interpretarTags}>
                {DISC_INFO[letra].tags.map(tag => (
                  <span key={tag} className={styles.interpretarTag}
                    style={{ background: hexBg(DISC_INFO[letra].cor), color: DISC_INFO[letra].cor }}>{tag}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── DISTRIBUIÇÃO POR PERFIL PREDOMINANTE ──────────────── */}
      {comDisc.length > 0 && (
        <div className={styles.distribCard}>
          <p className={styles.distribTitulo}>Distribuição da equipe por perfil predominante</p>
          <div className={styles.distribGrid}>
            {['D','I','S','C'].map(letra => {
              const qtd = comDisc.filter(c => c.analise_json.disc_pct.predominante === letra).length
              const pct = Math.round((qtd / comDisc.length) * 100)
              return (
                <div key={letra} className={styles.distribItem}>
                  <span className={styles.distribLetra} style={{ background: DISC_INFO[letra].cor }}>{letra}</span>
                  <div className={styles.distribInfo}>
                    <span className={styles.distribNome}>{DISC_INFO[letra].nome}</span>
                    <span className={styles.distribQtd}>{qtd} {qtd === 1 ? 'pessoa' : 'pessoas'} · {pct}%</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <ModalListaPessoas modalLista={modalLista} setModalLista={setModalLista} navigate={navigate} />
    </div>
  )
}

// Modal simples: mostra a lista de pessoas por trás de um número clicado
function ModalListaPessoas({ modalLista, setModalLista, navigate }) {
  if (!modalLista) return null
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(30,43,74,0.6)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={() => setModalLista(null)}>
      <div onClick={e => e.stopPropagation()} style={{
        background: '#fff', borderRadius: 16, width: '100%', maxWidth: 420, maxHeight: '75vh',
        display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
      }}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid #EFECE6', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p style={{ fontSize: 15, fontWeight: 700, color: '#1E2B4A' }}>{modalLista.titulo}</p>
            <p style={{ fontSize: 12, color: '#8C8680' }}>{modalLista.itens.length} pessoa(s)</p>
          </div>
          <button onClick={() => setModalLista(null)} style={{ background: 'none', border: 'none', fontSize: 22, color: '#8C8680', cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ overflowY: 'auto', padding: '8px 12px' }}>
          {modalLista.itens.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#8C8680', padding: 30, fontSize: 13 }}>Ninguém nessa lista.</p>
          ) : modalLista.itens.map(p => (
            <div key={p.id} onClick={() => { navigate(`/colaboradores/${p.id}`); setModalLista(null) }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 10px', borderRadius: 10, cursor: 'pointer' }}
              onMouseEnter={e => e.currentTarget.style.background = '#F8F6F2'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <span style={{ fontSize: 13, color: '#2A2A2A' }}>{p.nome}</span>
              {p.cargo && <span style={{ fontSize: 11, color: '#8C8680', marginLeft: 'auto' }}>{p.cargo}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function hexBg(hex) {
  const map = {
    '#C03030': 'rgba(192,48,48,0.1)',
    '#B07D20': 'rgba(176,125,32,0.1)',
    '#1A7A4A': 'rgba(26,122,74,0.1)',
    '#2563EB': 'rgba(37,99,235,0.1)',
  }
  return map[hex] || '#F0F0F0'
}

// Card estilo "notícia" — usado no Resumo do Mês
function ResumoCard({ cor, tag, emoji, itens, navigate, vazio, extra }) {
  const [expandido, setExpandido] = useState(false)
  const visiveis = expandido ? itens : itens.slice(0, 4)
  return (
    <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 12, padding: 16, borderLeft: `4px solid ${cor}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <span style={{ fontSize: 22 }}>{emoji}</span>
        <div>
          <p style={{ fontSize: 24, fontWeight: 800, color: '#fff', lineHeight: 1 }}>{itens.length}</p>
          <p style={{ fontSize: 10, fontWeight: 700, color: cor, letterSpacing: 0.05, textTransform: 'uppercase' }}>{tag}</p>
        </div>
      </div>
      {itens.length === 0 ? (
        <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)', fontStyle: 'italic' }}>{vazio}</p>
      ) : (
        <>
          {visiveis.map(a => (
            <div key={a.id} onClick={() => navigate(`/colaboradores/${a.id}`)}
              style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '4px 0', cursor: 'pointer' }}>
              <span style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.92)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.nome}</span>
              {extra && <span style={{ fontSize: 11, color: cor, fontWeight: 600, flexShrink: 0 }}>{extra(a)}</span>}
            </div>
          ))}
          {itens.length > 4 && (
            <button onClick={() => setExpandido(!expandido)}
              style={{ background: 'none', border: 'none', color: cor, fontSize: 11, fontWeight: 600, cursor: 'pointer', marginTop: 6, padding: 0 }}>
              {expandido ? '↑ Ver menos' : `+${itens.length - 4} mais →`}
            </button>
          )}
        </>
      )}
    </div>
  )
}

// Paleta de cores para as faixas etárias (estilo do gráfico de referência)
const CORES_IDADE = ['#2563EB', '#F0A830', '#E8B4B8', '#C0303D', '#3BA7A0', '#1E2B4A']

// Distribuição (faixa etária OU geração): donut + legenda, hover compartilhado
function DistribuicaoIdade({ faixas, total, comSub, aoClicar }) {
  const [hover, setHover] = useState(null)
  const r = 65, cx = 90, cy = 90, sw = 34, circ = 2 * Math.PI * r
  const comQtd = faixas.filter(f => f.qtd > 0)
  const corDe = (f) => CORES_IDADE[faixas.indexOf(f) % CORES_IDADE.length]
  const sufixo = comSub ? '' : ' anos'

  const faixaAtiva = hover !== null ? comQtd[hover] : null

  let acumulado = 0
  const segmentos = comQtd.map((f, i) => {
    const frac = f.qtd / total
    const dash = frac * circ
    const offset = -acumulado * circ + circ / 4
    acumulado += frac
    return { f, i, dash, offset, cor: corDe(f) }
  })

  return (
    <div className={styles.idadeDonutWrap}>
      <svg width="180" height="180" viewBox="0 0 180 180" style={{ overflow: 'visible' }}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#F0ECE6" strokeWidth={sw} />
        {segmentos.map(({ f, i, dash, offset, cor }) => {
          const ativo = hover === i
          return (
            <circle key={f.label} cx={cx} cy={cy} r={r} fill="none"
              stroke={cor}
              strokeWidth={ativo ? sw + 8 : sw}
              strokeDasharray={`${dash} ${circ - dash}`}
              strokeDashoffset={offset}
              transform={`rotate(-90 ${cx} ${cy})`}
              opacity={hover === null || ativo ? 1 : 0.4}
              style={{ transition: 'stroke-width 0.15s, opacity 0.15s', cursor: 'pointer' }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={() => aoClicar && aoClicar(f)} />
          )
        })}
        {faixaAtiva ? (
          <>
            <text x={cx} y={cy - 8} textAnchor="middle" fontSize="24" fontWeight="700" fill="#1E2B4A">{faixaAtiva.qtd}</text>
            <text x={cx} y={cy + 9} textAnchor="middle" fontSize={comSub ? 10 : 11} fill="#6B655C">{faixaAtiva.label}</text>
            <text x={cx} y={cy + 25} textAnchor="middle" fontSize="11" fontWeight="600" fill="#B8973D">{Math.round((faixaAtiva.qtd / total) * 100)}%</text>
          </>
        ) : (
          <>
            <text x={cx} y={cy - 4} textAnchor="middle" fontSize="30" fontWeight="700" fill="#1E2B4A">{total}</text>
            <text x={cx} y={cy + 16} textAnchor="middle" fontSize="11" fill="#8C8680">pessoas</text>
          </>
        )}
      </svg>

      <div className={styles.idadeLegenda}>
        {comQtd.map((f, i) => (
          <div key={f.label}
            className={styles.idadeLegendaItem}
            style={{ opacity: hover === null || hover === i ? 1 : 0.45, cursor: 'pointer', transition: 'opacity 0.15s' }}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onClick={() => aoClicar && aoClicar(f)}>
            <span className={styles.idadeLegendaCor} style={{ background: corDe(f) }} />
            <span className={styles.idadeLegendaLabel}>
              {f.label}{sufixo}
              {comSub && f.sub && <span className={styles.idadeLegendaSub}> ({f.sub})</span>}
            </span>
            <span className={styles.idadeLegendaValor}>{f.qtd} · {Math.round((f.qtd / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// Gráfico de linha: admissões, desligamentos e saldo ao longo do ano — SVG puro
function LinhaRotatividade({ dados }) {
  const W = 520, H = 240, padL = 34, padR = 16, padT = 20, padB = 30
  const plotW = W - padL - padR, plotH = H - padT - padB
  const MESES_CURTO = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

  const valores = dados.flatMap(d => [d.adm, d.des, d.saldo])
  const maxV = Math.max(1, ...valores)
  const minV = Math.min(0, ...valores)
  const range = maxV - minV || 1

  const x = i => padL + (i / 11) * plotW
  const y = v => padT + plotH - ((v - minV) / range) * plotH

  // pequeno deslocamento vertical p/ admissões e desligamentos não se cobrirem quando iguais
  const OFF = 1.6
  const yAdm = v => y(v) - OFF
  const yDes = v => y(v) + OFF

  const linhaAdm   = dados.map((d, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${yAdm(d.adm).toFixed(1)}`).join(' ')
  const linhaDes   = dados.map((d, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${yDes(d.des).toFixed(1)}`).join(' ')
  const linhaSaldo = dados.map((d, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(d.saldo).toFixed(1)}`).join(' ')

  // gridlines horizontais (0 até maxV)
  const ticks = []
  for (let v = 0; v <= maxV; v++) ticks.push(v)

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: 560 }}>
      {/* gridlines + rótulos do eixo Y */}
      {ticks.map(v => (
        <g key={v}>
          <line x1={padL} y1={y(v)} x2={W - padR} y2={y(v)} stroke="#EFECE6" strokeWidth="1" />
          <text x={padL - 8} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#B0AA9F">{v}</text>
        </g>
      ))}
      {/* linha do zero mais forte se houver saldo negativo */}
      {minV < 0 && <line x1={padL} y1={y(0)} x2={W - padR} y2={y(0)} stroke="#D9D4CC" strokeWidth="1.5" />}

      {/* área suave sob admissões */}
      <path d={`${linhaAdm} L ${x(11)} ${y(0)} L ${x(0)} ${y(0)} Z`} fill="rgba(26,122,74,0.07)" stroke="none" />

      {/* linhas */}
      <path d={linhaSaldo} fill="none" stroke="#B8973D" strokeWidth="2" strokeDasharray="5 4" opacity="0.8" />
      <path d={linhaDes} fill="none" stroke="#C03030" strokeWidth="2.5" />
      <path d={linhaAdm} fill="none" stroke="#1A7A4A" strokeWidth="2.5" />

      {/* pontos + valores onde há movimento */}
      {dados.map((d, i) => (
        <g key={i}>
          {d.adm > 0 && <>
            <circle cx={x(i)} cy={yAdm(d.adm)} r="4" fill="#fff" stroke="#1A7A4A" strokeWidth="2" />
            <text x={x(i)} y={yAdm(d.adm) - 9} textAnchor="middle" fontSize="10" fontWeight="700" fill="#1A7A4A">{d.adm}</text>
          </>}
          {d.des > 0 && <>
            <circle cx={x(i)} cy={yDes(d.des)} r="4" fill="#fff" stroke="#C03030" strokeWidth="2" />
            <text x={x(i)} y={yDes(d.des) + 16} textAnchor="middle" fontSize="10" fontWeight="700" fill="#C03030">{d.des}</text>
          </>}
        </g>
      ))}

      {/* eixo X */}
      {MESES_CURTO.map((m, i) => (
        <text key={i} x={x(i)} y={H - 10} textAnchor="middle" fontSize="9" fill="#8C8680">{m}</text>
      ))}
    </svg>
  )
}