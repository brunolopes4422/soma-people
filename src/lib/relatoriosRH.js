// src/lib/relatoriosRH.js
// ─────────────────────────────────────────────────────────────────────────────
// Motor de relatórios do Soma People.
//
// Decisão de arquitetura: relatórios são FUNÇÕES PURAS sobre um contexto já
// carregado (colaboradores + atestados + férias). A tela só cuida de filtros,
// renderização e exportação. Vantagens:
//   • cada relatório é testável sem Supabase/React;
//   • trocar a fonte (hoje: Supabase; amanhã: API do Core + banco novo) só
//     muda o carregador (`normalizarColaborador`), não os relatórios;
//   • adicionar um relatório = adicionar um objeto em REPORTS.
//
// Retorno de `gerar(filtros, ctx)`:
//   { kpis: [{label, valor, hint?}], colunas: [{key,label,tipo,w?}],
//     linhas: [obj], grafico?: {titulo, itens:[{label,valor}]}, nota? }
// tipos de coluna: texto | data | num | moeda | pct | cpf
// ─────────────────────────────────────────────────────────────────────────────

// ── Datas (sempre locais, nunca `new Date('YYYY-MM-DD')` = UTC → erro de 1 dia)
export function parseISO(s) {
  if (!s) return null
  if (s instanceof Date) return isNaN(s) ? null : s
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s))
  if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, +m[3])
  return isNaN(d) ? null : d
}
export const toISO = d =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''
export const fmtData = d => (d ? d.toLocaleDateString('pt-BR') : '')
const inicioDoDia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** Meses completos entre a e b (a ≤ b). */
export function mesesEntre(a, b) {
  if (!a || !b || b < a) return 0
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth())
  if (b.getDate() < a.getDate()) m--
  return Math.max(0, m)
}
export function fmtTempo(meses) {
  if (meses == null) return ''
  const a = Math.floor(meses / 12), m = meses % 12
  const p = []
  if (a) p.push(`${a} ${a === 1 ? 'ano' : 'anos'}`)
  if (m || !a) p.push(`${m} ${m === 1 ? 'mês' : 'meses'}`)
  return p.join(' e ')
}
export function idadeEm(nasc, ref) {
  if (!nasc) return null
  let i = ref.getFullYear() - nasc.getFullYear()
  const fez = ref.getMonth() > nasc.getMonth() || (ref.getMonth() === nasc.getMonth() && ref.getDate() >= nasc.getDate())
  if (!fez) i--
  return i
}
export function geracao(nasc) {
  if (!nasc) return 'Não informado'
  const a = nasc.getFullYear()
  if (a >= 2010) return 'Geração Alpha'
  if (a >= 1997) return 'Geração Z'
  if (a >= 1981) return 'Millennials'
  if (a >= 1965) return 'Geração X'
  return 'Baby Boomers'
}
export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const mesAno = d => `${MESES[d.getMonth()].slice(0, 3)}/${String(d.getFullYear()).slice(2)}`
const chaveMes = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

export const fmtCPF = v => {
  const d = String(v || '').replace(/\D/g, '')
  return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : (v || '')
}
export const fmtMoeda = n => (n == null || n === '' ? '' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))

export const TIPOS_DESLIGAMENTO = {
  pedido_demissao: 'Pedido de demissão',
  sem_justa_causa: 'Dispensa sem justa causa',
  justa_causa: 'Dispensa por justa causa',
  acordo: 'Acordo (art. 484-A)',
  fim_contrato: 'Término de contrato',
  outro: 'Outro',
}

// ── Normalização: ÚNICO ponto que conhece o formato da fonte de dados ────────
// `data_desligamento` (migração 154) tem prioridade sobre `data_saida` (schema
// original); as duas colunas coexistem no banco atual.
export function normalizarColaborador(r, hoje, mapaNomes = {}) {
  const adm = parseISO(r.data_admissao)
  const desl = parseISO(r.data_desligamento) || parseISO(r.data_saida)
  const nasc = parseISO(r.data_nascimento)
  const fim = desl && desl < hoje ? desl : hoje
  return {
    ...r,
    depto: (r.departamento || '').trim() || 'Sem departamento',
    cargoTxt: (r.cargo || '').trim(),
    gestorNome: r.gestor_id ? mapaNomes[r.gestor_id] || '' : '',
    adm, desl, nasc,
    idade: idadeEm(nasc, hoje),
    geracao: geracao(nasc),
    tempoCasaMeses: adm ? mesesEntre(adm, fim) : null,
    tipoDeslTxt: TIPOS_DESLIGAMENTO[r.tipo_desligamento] || (r.tipo_desligamento ? r.tipo_desligamento : ''),
    enderecoTxt: [r.logradouro, r.numero, r.complemento, r.bairro, r.cidade && r.uf ? `${r.cidade}/${r.uf}` : r.cidade, r.cep]
      .filter(Boolean).join(', ') || r.endereco || '',
  }
}

// ── Utilidades de filtro ─────────────────────────────────────────────────────
export function resolverPeriodo(f, hoje) {
  const y = hoje.getFullYear(), m = hoje.getMonth()
  switch (f.preset) {
    case 'mes':        return [new Date(y, m, 1), new Date(y, m + 1, 0)]
    case 'mes_ant':    return [new Date(y, m - 1, 1), new Date(y, m, 0)]
    case '3m':         return [new Date(y, m - 2, 1), new Date(y, m + 1, 0)]
    case '6m':         return [new Date(y, m - 5, 1), new Date(y, m + 1, 0)]
    case 'ano':        return [new Date(y, 0, 1), new Date(y, 11, 31)]
    case 'ano_ant':    return [new Date(y - 1, 0, 1), new Date(y - 1, 11, 31)]
    case '12m':        return [new Date(y, m - 11, 1), new Date(y, m + 1, 0)]
    case 'tudo':       return [new Date(1900, 0, 1), new Date(2999, 11, 31)]
    default: {
      const de = parseISO(f.de) || new Date(y, 0, 1)
      const ate = parseISO(f.ate) || new Date(y, 11, 31)
      return [de, ate]
    }
  }
}
const noPeriodo = (d, [de, ate]) => d && d >= inicioDoDia(de) && d <= inicioDoDia(ate)
const soStatus = (lista, f) => (f.status && f.status !== 'todos' ? lista.filter(c => c.status === f.status) : lista)
const soDepto = (lista, f) => (f.departamento ? lista.filter(c => c.depto === f.departamento) : lista)
const soBusca = (lista, f) => {
  const q = (f.busca || '').trim().toLowerCase()
  return q ? lista.filter(c => (c.nome || '').toLowerCase().includes(q)) : lista
}
const base = (ctx, f) => soBusca(soDepto(soStatus(ctx.colaboradores, f), f), f)

function contar(lista, fn) {
  const m = new Map()
  lista.forEach(x => { const k = fn(x); m.set(k, (m.get(k) || 0) + 1) })
  return [...m.entries()].map(([label, valor]) => ({ label, valor })).sort((a, b) => b.valor - a.valor)
}
/** Série mensal contínua (inclui meses zerados) entre dois limites. */
function serieMensal(de, ate, itens, getData) {
  const mapa = new Map()
  const cur = new Date(de.getFullYear(), de.getMonth(), 1)
  const fim = new Date(ate.getFullYear(), ate.getMonth(), 1)
  let guard = 0
  while (cur <= fim && guard++ < 240) {
    mapa.set(chaveMes(cur), { label: mesAno(cur), valor: 0 })
    cur.setMonth(cur.getMonth() + 1)
  }
  itens.forEach(i => { const d = getData(i); const k = d && chaveMes(d); if (mapa.has(k)) mapa.get(k).valor++ })
  return [...mapa.values()]
}
const media = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0)
const r1 = n => Math.round(n * 10) / 10

// Interseção de dois períodos em dias (inclusive) — para atestados/férias que cruzam o filtro
function diasNoPeriodo(ini, fim, [de, ate]) {
  const a = ini > de ? ini : de, b = fim < ate ? fim : ate
  return b < a ? 0 : Math.round((inicioDoDia(b) - inicioDoDia(a)) / 86400000) + 1
}

// ── Colunas reutilizáveis ────────────────────────────────────────────────────
const C = {
  nome:    { key: 'nome', label: 'Colaborador', tipo: 'texto' },
  depto:   { key: 'depto', label: 'Departamento', tipo: 'texto' },
  cargo:   { key: 'cargoTxt', label: 'Cargo', tipo: 'texto' },
  status:  { key: 'status', label: 'Status', tipo: 'texto' },
  adm:     { key: 'adm', label: 'Admissão', tipo: 'data' },
  desl:    { key: 'desl', label: 'Desligamento', tipo: 'data' },
  nasc:    { key: 'nasc', label: 'Nascimento', tipo: 'data' },
  idade:   { key: 'idade', label: 'Idade', tipo: 'num' },
  tempo:   { key: 'tempoTxt', label: 'Tempo de casa', tipo: 'texto' },
}
const addTempo = c => ({ ...c, tempoTxt: fmtTempo(c.tempoCasaMeses) })

// ═════════════════════════════════════════════════════════════════════════════
// CATÁLOGO
// `req`: permissão exigida ('dadosPessoais' | 'financeiro'); sem `req` = RH/Gestor
// `filtros`: quais controles a tela mostra
// ═════════════════════════════════════════════════════════════════════════════
export const CATEGORIAS = [
  { id: 'cadastro',    titulo: 'Cadastro e quadro de pessoal', icon: '👥' },
  { id: 'movimento',   titulo: 'Admissões e desligamentos',    icon: '🔄' },
  { id: 'datas',       titulo: 'Datas e aniversários',         icon: '🎂' },
  { id: 'ausencias',   titulo: 'Afastamentos e férias',        icon: '🏖️' },
  { id: 'qualidade',   titulo: 'Qualidade e financeiro',       icon: '🛡️' },
]

// Grupos de colunas do relatório "Cadastro completo"
export const GRUPOS_CADASTRO = [
  { id: 'basico',    label: 'Básico',     padrao: true },
  { id: 'datas',     label: 'Datas',      padrao: true },
  { id: 'contato',   label: 'Contato',    padrao: true },
  { id: 'documentos', label: 'Documentos (CPF, RG…)', req: 'dadosPessoais' },
  { id: 'endereco',  label: 'Endereço',   req: 'dadosPessoais' },
  { id: 'emergencia', label: 'Emergência', req: 'dadosPessoais' },
  { id: 'bancario',  label: 'Bancário',   req: 'financeiro' },
  { id: 'salario',   label: 'Salário',    req: 'financeiro' },
]

const COLUNAS_CADASTRO = {
  basico: [
    C.nome, C.status, C.depto, C.cargo,
    { key: 'gestorNome', label: 'Gestor', tipo: 'texto' },
    { key: 'modalidade', label: 'Modalidade', tipo: 'texto' },
  ],
  datas: [C.nasc, C.idade, C.adm, C.tempo, C.desl],
  contato: [
    { key: 'email', label: 'E-mail pessoal', tipo: 'texto' },
    { key: 'email_corporativo', label: 'E-mail corporativo', tipo: 'texto' },
    { key: 'whatsapp', label: 'WhatsApp', tipo: 'texto' },
    { key: 'telefone', label: 'Telefone', tipo: 'texto' },
  ],
  documentos: [
    { key: 'cpf', label: 'CPF', tipo: 'cpf' },
    { key: 'rg', label: 'RG', tipo: 'texto' },
    { key: 'pis', label: 'PIS', tipo: 'texto' },
    { key: 'ctps', label: 'CTPS', tipo: 'texto' },
  ],
  endereco: [{ key: 'enderecoTxt', label: 'Endereço', tipo: 'texto', w: 280 }],
  emergencia: [
    { key: 'emergencia_nome', label: 'Contato emergência', tipo: 'texto' },
    { key: 'emergencia_telefone', label: 'Tel. emergência', tipo: 'texto' },
    { key: 'emergencia_parentesco', label: 'Parentesco', tipo: 'texto' },
  ],
  bancario: [
    { key: 'banco', label: 'Banco', tipo: 'texto' },
    { key: 'agencia', label: 'Agência', tipo: 'texto' },
    { key: 'conta', label: 'Conta', tipo: 'texto' },
    { key: 'tipo_conta', label: 'Tipo conta', tipo: 'texto' },
    { key: 'pix', label: 'PIX', tipo: 'texto' },
  ],
  salario: [{ key: 'salario', label: 'Salário', tipo: 'moeda' }],
}

export const REPORTS = [
  // ── Cadastro ───────────────────────────────────────────────────────────────
  {
    id: 'cadastro_completo', categoria: 'cadastro', icon: '📇',
    titulo: 'Cadastro completo de colaboradores',
    desc: 'Todos os colaboradores com os dados que você escolher: CPF, aniversário, admissão, contato, endereço…',
    filtros: ['status', 'departamento', 'busca', 'grupos'], statusPadrao: 'ativo',
    gerar(f, ctx) {
      const lista = base(ctx, f).map(addTempo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      const grupos = (f.grupos?.length ? f.grupos : GRUPOS_CADASTRO.filter(g => g.padrao).map(g => g.id))
        .filter(id => {
          const g = GRUPOS_CADASTRO.find(x => x.id === id)
          return g && (!g.req || ctx.perm[g.req])
        })
      const colunas = grupos.flatMap(id => COLUNAS_CADASTRO[id])
      return {
        kpis: [
          { label: 'Colaboradores', valor: lista.length },
          { label: 'Idade média', valor: r1(media(lista.map(c => c.idade).filter(x => x != null))) || '—' },
          { label: 'Tempo médio de casa', valor: fmtTempo(Math.round(media(lista.map(c => c.tempoCasaMeses).filter(x => x != null)))) || '—' },
        ],
        colunas, linhas: lista,
        sensivel: grupos.some(g => ['documentos', 'endereco', 'emergencia', 'bancario', 'salario'].includes(g)),
      }
    },
  },
  {
    id: 'quadro_departamento', categoria: 'cadastro', icon: '🏢',
    titulo: 'Quadro de pessoal por departamento',
    desc: 'Headcount, idade média e tempo médio de casa por departamento.',
    filtros: ['status'], statusPadrao: 'ativo',
    gerar(f, ctx) {
      const lista = soStatus(ctx.colaboradores, f)
      const deptos = [...new Set(lista.map(c => c.depto))]
      const linhas = deptos.map(d => {
        const p = lista.filter(c => c.depto === d)
        return {
          depto: d, total: p.length,
          ativos: p.filter(c => c.status === 'ativo').length,
          afastados: p.filter(c => c.status === 'afastado').length,
          idadeMedia: r1(media(p.map(c => c.idade).filter(x => x != null))),
          tempoMedio: fmtTempo(Math.round(media(p.map(c => c.tempoCasaMeses).filter(x => x != null)))),
        }
      }).sort((a, b) => b.total - a.total)
      return {
        kpis: [{ label: 'Departamentos', valor: deptos.length }, { label: 'Colaboradores', valor: lista.length }],
        colunas: [
          C.depto,
          { key: 'total', label: 'Total', tipo: 'num' }, { key: 'ativos', label: 'Ativos', tipo: 'num' },
          { key: 'afastados', label: 'Afastados', tipo: 'num' },
          { key: 'idadeMedia', label: 'Idade média', tipo: 'num' }, { key: 'tempoMedio', label: 'Tempo médio de casa', tipo: 'texto' },
        ],
        linhas,
        grafico: { titulo: 'Colaboradores por departamento', itens: linhas.map(l => ({ label: l.depto, valor: l.total })) },
      }
    },
  },
  {
    id: 'perfil_demografico', categoria: 'cadastro', icon: '📊',
    titulo: 'Perfil demográfico',
    desc: 'Distribuição por geração, faixa etária e faixa de tempo de casa.',
    filtros: ['status', 'departamento'], statusPadrao: 'ativo',
    gerar(f, ctx) {
      const lista = soDepto(soStatus(ctx.colaboradores, f), f)
      const faixaIdade = i => i == null ? 'Não informado' : i < 20 ? 'Até 19' : i < 30 ? '20–29' : i < 40 ? '30–39' : i < 50 ? '40–49' : '50+'
      const faixaCasa = m => m == null ? 'Não informado' : m < 6 ? 'Menos de 6 meses' : m < 12 ? '6 a 12 meses' : m < 36 ? '1 a 3 anos' : m < 60 ? '3 a 5 anos' : '5+ anos'
      const linhas = [
        ...contar(lista, c => c.geracao).map(x => ({ dimensao: 'Geração', ...x })),
        ...contar(lista, c => faixaIdade(c.idade)).sort((a, b) => a.label.localeCompare(b.label)).map(x => ({ dimensao: 'Faixa etária', ...x })),
        ...contar(lista, c => faixaCasa(c.tempoCasaMeses)).map(x => ({ dimensao: 'Tempo de casa', ...x })),
      ].map(x => ({ ...x, pct: lista.length ? r1((x.valor / lista.length) * 100) : 0 }))
      return {
        kpis: [{ label: 'Colaboradores', valor: lista.length }, { label: 'Sem nascimento', valor: lista.filter(c => !c.nasc).length, hint: 'não entram nas faixas etárias' }],
        colunas: [
          { key: 'dimensao', label: 'Dimensão', tipo: 'texto' }, { key: 'label', label: 'Grupo', tipo: 'texto' },
          { key: 'valor', label: 'Pessoas', tipo: 'num' }, { key: 'pct', label: '%', tipo: 'pct' },
        ],
        linhas,
      }
    },
  },

  // ── Admissões e desligamentos ─────────────────────────────────────────────
  {
    id: 'admissoes', categoria: 'movimento', icon: '🟢',
    titulo: 'Admissões por período',
    desc: 'Quem entrou no período, por mês e por departamento.',
    filtros: ['periodo', 'departamento', 'busca'], presetPadrao: '12m',
    gerar(f, ctx) {
      const per = resolverPeriodo(f, ctx.hoje)
      const lista = soBusca(soDepto(ctx.colaboradores, f), f).filter(c => noPeriodo(c.adm, per))
        .map(addTempo).sort((a, b) => b.adm - a.adm)
      return {
        kpis: [
          { label: 'Admissões', valor: lista.length },
          { label: 'Ainda ativos', valor: lista.filter(c => c.status !== 'desligado').length },
          { label: 'Desligados', valor: lista.filter(c => c.status === 'desligado').length, hint: 'entraram e já saíram' },
        ],
        colunas: [C.adm, C.nome, C.depto, C.cargo, C.status, C.tempo],
        linhas: lista,
        grafico: { titulo: 'Admissões por mês', itens: serieMensal(per[0], per[1] > ctx.hoje ? ctx.hoje : per[1], lista, c => c.adm), ordem: 'cronologica' },
      }
    },
  },
  {
    id: 'desligamentos', categoria: 'movimento', icon: '🔴',
    titulo: 'Desligamentos por período',
    desc: 'Quem saiu no período, tempo de casa na saída e motivo.',
    filtros: ['periodo', 'departamento', 'busca'], presetPadrao: '12m',
    gerar(f, ctx) {
      const per = resolverPeriodo(f, ctx.hoje)
      const lista = soBusca(soDepto(ctx.colaboradores, f), f).filter(c => noPeriodo(c.desl, per))
        .map(addTempo).sort((a, b) => b.desl - a.desl)
      const semMotivo = lista.filter(c => !c.tipo_desligamento).length
      return {
        kpis: [
          { label: 'Desligamentos', valor: lista.length },
          { label: 'Tempo médio de casa na saída', valor: fmtTempo(Math.round(media(lista.map(c => c.tempoCasaMeses).filter(x => x != null)))) || '—' },
          { label: 'Sem motivo registrado', valor: semMotivo, hint: ctx.temCampoMotivo ? 'preencher na ficha' : 'rode a migração 323 para registrar motivos' },
        ],
        colunas: [C.desl, C.nome, C.depto, C.cargo, C.adm, C.tempo,
          { key: 'tipoDeslTxt', label: 'Tipo', tipo: 'texto' }, { key: 'motivo_desligamento', label: 'Motivo', tipo: 'texto', w: 220 }],
        linhas: lista,
        grafico: { titulo: 'Desligamentos por mês', itens: serieMensal(per[0], per[1] > ctx.hoje ? ctx.hoje : per[1], lista, c => c.desl), ordem: 'cronologica' },
        nota: ctx.temCampoMotivo ? null : 'Os campos "tipo" e "motivo" do desligamento ainda não existem no banco. Rode o SQL 323 e passe a registrá-los na ficha para este relatório ficar completo.',
      }
    },
  },
  {
    id: 'turnover', categoria: 'movimento', icon: '♻️',
    titulo: 'Movimentação e turnover mensal',
    desc: 'Quadro inicial, entradas, saídas, quadro final e turnover % mês a mês.',
    filtros: ['periodo', 'departamento'], presetPadrao: '12m',
    gerar(f, ctx) {
      const per = resolverPeriodo(f, ctx.hoje)
      const lista = soDepto(ctx.colaboradores, f)
      const linhas = []
      const cur = new Date(per[0].getFullYear(), per[0].getMonth(), 1)
      const ultimo = new Date(Math.min(per[1], ctx.hoje))
      let g = 0
      while (cur <= ultimo && g++ < 240) {
        const ini = new Date(cur), fimMes = new Date(cur.getFullYear(), cur.getMonth() + 1, 0)
        // ativo no dia D = admitido até D e (sem desligamento ou desligado depois de D)
        const ativoEm = (c, d) => c.adm && c.adm <= d && (!c.desl || c.desl > d)
        const dIni = new Date(ini.getFullYear(), ini.getMonth(), 0) // último dia do mês anterior
        const inicial = lista.filter(c => ativoEm(c, dIni)).length
        const final = lista.filter(c => ativoEm(c, fimMes)).length
        const entradas = lista.filter(c => c.adm && c.adm >= ini && c.adm <= fimMes).length
        const saidas = lista.filter(c => c.desl && c.desl >= ini && c.desl <= fimMes).length
        const mediaQ = (inicial + final) / 2
        linhas.push({
          mes: `${MESES[cur.getMonth()]}/${cur.getFullYear()}`, inicial, entradas, saidas, final,
          turnover: mediaQ ? r1(((entradas + saidas) / 2 / mediaQ) * 100) : 0,
          turnoverSaidas: mediaQ ? r1((saidas / mediaQ) * 100) : 0,
        })
        cur.setMonth(cur.getMonth() + 1)
      }
      const totE = linhas.reduce((a, l) => a + l.entradas, 0), totS = linhas.reduce((a, l) => a + l.saidas, 0)
      const mq = media(linhas.map(l => (l.inicial + l.final) / 2))
      return {
        kpis: [
          { label: 'Entradas', valor: totE }, { label: 'Saídas', valor: totS },
          { label: 'Saldo', valor: totE - totS },
          { label: 'Turnover do período', valor: mq ? r1(((totE + totS) / 2 / mq) * 100) + '%' : '—', hint: '(entradas + saídas) ÷ 2 ÷ quadro médio' },
        ],
        colunas: [
          { key: 'mes', label: 'Mês', tipo: 'texto' }, { key: 'inicial', label: 'Quadro inicial', tipo: 'num' },
          { key: 'entradas', label: 'Entradas', tipo: 'num' }, { key: 'saidas', label: 'Saídas', tipo: 'num' },
          { key: 'final', label: 'Quadro final', tipo: 'num' },
          { key: 'turnover', label: 'Turnover %', tipo: 'pct' }, { key: 'turnoverSaidas', label: 'Turnover só saídas %', tipo: 'pct' },
        ],
        linhas,
        grafico: { titulo: 'Quadro final por mês', itens: linhas.map(l => ({ label: l.mes.slice(0, 3), valor: l.final })), ordem: 'cronologica' },
        nota: 'Depende de data de admissão e desligamento corretas no cadastro. Quem não tem admissão não entra na conta.',
      }
    },
  },

  // ── Datas ─────────────────────────────────────────────────────────────────
  {
    id: 'aniversariantes', categoria: 'datas', icon: '🎂',
    titulo: 'Aniversariantes (idade)',
    desc: 'Aniversários de nascimento por mês, com a idade que a pessoa completa.',
    filtros: ['mes', 'departamento', 'status'], statusPadrao: 'ativo', mesPadrao: 'atual',
    gerar(f, ctx) {
      const mes = f.mes === 'todos' ? null : (f.mes === 'atual' || f.mes == null ? ctx.hoje.getMonth() : Number(f.mes))
      const lista = soDepto(soStatus(ctx.colaboradores, f), f).filter(c => c.nasc && (mes == null || c.nasc.getMonth() === mes))
        .map(c => {
          const prox = new Date(ctx.hoje.getFullYear(), c.nasc.getMonth(), c.nasc.getDate())
          return { ...c, diaMes: `${String(c.nasc.getDate()).padStart(2, '0')}/${String(c.nasc.getMonth() + 1).padStart(2, '0')}`,
            completa: prox.getFullYear() - c.nasc.getFullYear(), _ord: c.nasc.getMonth() * 100 + c.nasc.getDate() }
        }).sort((a, b) => a._ord - b._ord)
      return {
        kpis: [{ label: 'Aniversariantes', valor: lista.length }, { label: 'Sem data de nascimento', valor: soDepto(soStatus(ctx.colaboradores, f), f).filter(c => !c.nasc).length, hint: 'não aparecem aqui' }],
        colunas: [{ key: 'diaMes', label: 'Dia', tipo: 'texto' }, C.nome, C.depto, C.cargo, { key: 'completa', label: 'Completa', tipo: 'num', sufixo: ' anos' }],
        linhas: lista,
      }
    },
  },
  {
    id: 'aniv_empresa', categoria: 'datas', icon: '🏅',
    titulo: 'Aniversário de empresa',
    desc: 'Quem completa anos de casa (por mês), para reconhecimento e premiações.',
    filtros: ['mes', 'departamento'], mesPadrao: 'atual',
    gerar(f, ctx) {
      const mes = f.mes === 'todos' ? null : (f.mes === 'atual' || f.mes == null ? ctx.hoje.getMonth() : Number(f.mes))
      const lista = soDepto(ctx.colaboradores.filter(c => c.status !== 'desligado'), f)
        .filter(c => c.adm && c.adm.getFullYear() < ctx.hoje.getFullYear() && (mes == null || c.adm.getMonth() === mes))
        .map(c => ({ ...c, diaMes: `${String(c.adm.getDate()).padStart(2, '0')}/${String(c.adm.getMonth() + 1).padStart(2, '0')}`,
          anos: ctx.hoje.getFullYear() - c.adm.getFullYear(), _ord: c.adm.getMonth() * 100 + c.adm.getDate() }))
        .sort((a, b) => a._ord - b._ord)
      return {
        kpis: [{ label: 'Completam ano de casa', valor: lista.length }, { label: 'Maior tempo', valor: lista.length ? Math.max(...lista.map(c => c.anos)) + ' anos' : '—' }],
        colunas: [{ key: 'diaMes', label: 'Dia', tipo: 'texto' }, C.nome, C.depto, C.adm, { key: 'anos', label: 'Completa', tipo: 'num', sufixo: ' anos' }],
        linhas: lista,
        nota: 'Ignora quem foi admitido no ano corrente (ainda não completou um ano).',
      }
    },
  },
  {
    id: 'tempo_casa', categoria: 'datas', icon: '⏳',
    titulo: 'Ranking de tempo de casa',
    desc: 'Antiguidade dos colaboradores, do mais antigo ao mais novo.',
    filtros: ['status', 'departamento', 'busca'], statusPadrao: 'ativo',
    gerar(f, ctx) {
      const lista = base(ctx, f).filter(c => c.adm).map(addTempo).sort((a, b) => b.tempoCasaMeses - a.tempoCasaMeses)
        .map((c, i) => ({ ...c, pos: i + 1 }))
      return {
        kpis: [{ label: 'Média', valor: fmtTempo(Math.round(media(lista.map(c => c.tempoCasaMeses)))) || '—' }, { label: 'Sem admissão', valor: base(ctx, f).filter(c => !c.adm).length, hint: 'ficam fora do ranking' }],
        colunas: [{ key: 'pos', label: '#', tipo: 'num' }, C.nome, C.depto, C.adm, C.tempo],
        linhas: lista,
      }
    },
  },

  // ── Ausências ─────────────────────────────────────────────────────────────
  {
    id: 'atestados', categoria: 'ausencias', icon: '🩺',
    titulo: 'Atestados médicos por período',
    desc: 'Atestados lançados, dias de afastamento e ranking por colaborador/departamento.',
    filtros: ['periodo', 'departamento', 'busca'], presetPadrao: '12m',
    gerar(f, ctx) {
      const per = resolverPeriodo(f, ctx.hoje)
      const porId = new Map(ctx.colaboradores.map(c => [c.id, c]))
      const mostrarCid = ctx.perm.dadosPessoais
      const linhas = ctx.atestados.map(a => {
        const c = porId.get(a.colaborador_id)
        const ini = parseISO(a.data_inicio), fim = parseISO(a.data_fim)
        return { ...a, c, nome: c?.nome || '(removido)', depto: c?.depto || '—', ini, fim,
          diasPeriodo: ini && fim ? diasNoPeriodo(ini, fim, per) : 0,
          horas: a.hora_inicio && a.hora_fim ? `${String(a.hora_inicio).slice(0, 5)}–${String(a.hora_fim).slice(0, 5)}` : 'Dia inteiro' }
      }).filter(l => l.ini && l.diasPeriodo > 0 && (!f.departamento || l.depto === f.departamento)
        && (!(f.busca || '').trim() || l.nome.toLowerCase().includes(f.busca.trim().toLowerCase())))
        .sort((a, b) => b.ini - a.ini)
      const dias = linhas.reduce((s, l) => s + (l.horas === 'Dia inteiro' ? l.diasPeriodo : 0), 0)
      const porPessoa = contar(linhas, l => l.nome)
      return {
        kpis: [
          { label: 'Atestados', valor: linhas.length },
          { label: 'Dias de afastamento', valor: dias, hint: 'atestados por hora não somam dias' },
          { label: 'Colaboradores', valor: porPessoa.length },
          { label: 'Por hora', valor: linhas.filter(l => l.horas !== 'Dia inteiro').length },
        ],
        colunas: [
          { key: 'ini', label: 'Início', tipo: 'data' }, { key: 'fim', label: 'Fim', tipo: 'data' },
          C.nome, C.depto, { key: 'horas', label: 'Horário', tipo: 'texto' }, { key: 'dias', label: 'Dias', tipo: 'num' },
          ...(mostrarCid ? [{ key: 'cid', label: 'CID', tipo: 'texto' }, { key: 'motivo', label: 'Motivo', tipo: 'texto', w: 200 }] : []),
        ],
        linhas,
        grafico: { titulo: 'Atestados por departamento', itens: contar(linhas, l => l.depto) },
        sensivel: mostrarCid,
        nota: mostrarCid ? 'CID e motivo são dado de saúde (LGPD, art. 11): a exportação fica registrada.' : 'CID e motivo ocultos para o seu perfil.',
      }
    },
  },
  {
    id: 'ferias', categoria: 'ausencias', icon: '🏖️',
    titulo: 'Férias por período',
    desc: 'Férias lançadas que cruzam o período e quem está de férias hoje.',
    filtros: ['periodo', 'departamento', 'busca'], presetPadrao: 'ano',
    gerar(f, ctx) {
      const per = resolverPeriodo(f, ctx.hoje)
      const porId = new Map(ctx.colaboradores.map(c => [c.id, c]))
      const hojeD = inicioDoDia(ctx.hoje)
      const linhas = ctx.ferias.map(a => {
        const c = porId.get(a.colaborador_id)
        const ini = parseISO(a.data_inicio), fim = parseISO(a.data_fim)
        const situacao = !ini || !fim ? '' : fim < hojeD ? 'Concluída' : ini > hojeD ? 'Programada' : 'Em andamento'
        return { ...a, nome: c?.nome || '(removido)', depto: c?.depto || '—', ini, fim, situacao,
          diasPeriodo: ini && fim ? diasNoPeriodo(ini, fim, per) : 0 }
      }).filter(l => l.ini && l.diasPeriodo > 0 && (!f.departamento || l.depto === f.departamento)
        && (!(f.busca || '').trim() || l.nome.toLowerCase().includes(f.busca.trim().toLowerCase())))
        .sort((a, b) => a.ini - b.ini)
      return {
        kpis: [
          { label: 'Períodos de férias', valor: linhas.length },
          { label: 'Em andamento', valor: linhas.filter(l => l.situacao === 'Em andamento').length },
          { label: 'Programadas', valor: linhas.filter(l => l.situacao === 'Programada').length },
          { label: 'Dias no período', valor: linhas.reduce((s, l) => s + l.diasPeriodo, 0) },
        ],
        colunas: [{ key: 'ini', label: 'Início', tipo: 'data' }, { key: 'fim', label: 'Fim', tipo: 'data' }, C.nome, C.depto,
          { key: 'dias', label: 'Dias', tipo: 'num' }, { key: 'situacao', label: 'Situação', tipo: 'texto' }],
        linhas,
        nota: 'Controle de período aquisitivo/vencimento de férias será tratado no módulo de Departamento Pessoal.',
      }
    },
  },

  // ── Qualidade e financeiro ────────────────────────────────────────────────
  {
    id: 'qualidade_cadastro', categoria: 'qualidade', icon: '🧹',
    titulo: 'Pendências de cadastro',
    desc: 'Quem está com dados essenciais faltando (nascimento, admissão, CPF, e-mail corporativo…).',
    filtros: ['status', 'departamento', 'busca'], statusPadrao: 'ativo',
    gerar(f, ctx) {
      const regras = [
        ['Departamento', c => c.departamento && c.departamento.trim()],
        ['Cargo', c => c.cargoTxt],
        ['Admissão', c => c.adm],
        ['Nascimento', c => c.nasc],
        ['WhatsApp', c => c.whatsapp],
        ['E-mail corporativo', c => c.email_corporativo],
        ...(ctx.perm.dadosPessoais ? [['CPF', c => c.cpf], ['PIS', c => c.pis]] : []),
      ]
      const lista = base(ctx, f).map(c => {
        const faltando = regras.filter(([, ok]) => !ok(c)).map(([n]) => n)
        return { ...c, faltando: faltando.join(', '), nFalta: faltando.length,
          completo: Math.round(((regras.length - faltando.length) / regras.length) * 100) }
      }).filter(c => c.nFalta > 0).sort((a, b) => b.nFalta - a.nFalta || a.nome.localeCompare(b.nome, 'pt-BR'))
      const total = base(ctx, f).length
      return {
        kpis: [
          { label: 'Com pendência', valor: lista.length, hint: `de ${total}` },
          { label: 'Cadastros completos', valor: total - lista.length },
          { label: 'Campos verificados', valor: regras.length },
        ],
        colunas: [C.nome, C.depto, { key: 'completo', label: 'Completo', tipo: 'pct' }, { key: 'faltando', label: 'Faltando', tipo: 'texto', w: 320 }],
        linhas: lista,
        grafico: { titulo: 'Campos mais faltantes', itens: regras.map(([n, ok]) => ({ label: n, valor: base(ctx, f).filter(c => !ok(c)).length })).filter(x => x.valor).sort((a, b) => b.valor - a.valor) },
      }
    },
  },
  {
    id: 'massa_salarial', categoria: 'qualidade', icon: '💰', req: 'financeiro',
    titulo: 'Massa salarial por departamento',
    desc: 'Soma e média salarial por departamento (somente Super Admin).',
    filtros: ['status'], statusPadrao: 'ativo',
    gerar(f, ctx) {
      const lista = soStatus(ctx.colaboradores, f).filter(c => c.salario != null && Number(c.salario) > 0)
      const deptos = [...new Set(lista.map(c => c.depto))]
      const linhas = deptos.map(d => {
        const p = lista.filter(c => c.depto === d), v = p.map(c => Number(c.salario))
        return { depto: d, pessoas: p.length, soma: v.reduce((a, b) => a + b, 0), media: media(v), maior: Math.max(...v), menor: Math.min(...v) }
      }).sort((a, b) => b.soma - a.soma)
      const totalSoma = linhas.reduce((a, l) => a + l.soma, 0)
      return {
        kpis: [
          { label: 'Massa salarial', valor: fmtMoeda(totalSoma) },
          { label: 'Salário médio', valor: fmtMoeda(media(lista.map(c => Number(c.salario)))) },
          { label: 'Sem salário cadastrado', valor: soStatus(ctx.colaboradores, f).length - lista.length },
        ],
        colunas: [C.depto, { key: 'pessoas', label: 'Pessoas', tipo: 'num' }, { key: 'soma', label: 'Soma', tipo: 'moeda' },
          { key: 'media', label: 'Média', tipo: 'moeda' }, { key: 'maior', label: 'Maior', tipo: 'moeda' }, { key: 'menor', label: 'Menor', tipo: 'moeda' }],
        linhas,
        grafico: { titulo: 'Massa salarial por departamento', itens: linhas.map(l => ({ label: l.depto, valor: Math.round(l.soma) })), moeda: true },
        sensivel: true,
        nota: 'Salário bruto cadastrado, sem encargos e benefícios.',
      }
    },
  },
]

// ── Formatação de célula (tela e CSV usam a mesma regra) ─────────────────────
export function valorCelula(col, linha) {
  const v = linha[col.key]
  if (v == null || v === '') return ''
  switch (col.tipo) {
    case 'data':  return fmtData(v instanceof Date ? v : parseISO(v))
    case 'cpf':   return fmtCPF(v)
    case 'moeda': return fmtMoeda(v)
    case 'pct':   return `${String(v).replace('.', ',')}%`
    case 'num':   return col.sufixo ? `${v}${col.sufixo}` : String(v)
    default:      return String(v)
  }
}

// ── Exportação CSV (padrão Excel pt-BR: ';' + BOM UTF-8) ─────────────────────
// Neutraliza "CSV injection": célula iniciando com = + - @ vira texto.
const esc = s => {
  let t = String(s ?? '')
  if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+([.,]\d+)?%?$/.test(t)) t = "'" + t
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}
export function gerarCSV(colunas, linhas) {
  const cab = colunas.map(c => esc(c.label)).join(';')
  const corpo = linhas.map(l => colunas.map(c => esc(valorCelula(c, l))).join(';'))
  return '﻿' + [cab, ...corpo].join('\r\n')
}
export function baixarCSV(nomeBase, colunas, linhas) {
  const blob = new Blob([gerarCSV(colunas, linhas)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${nomeBase}_${toISO(new Date())}.csv`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}