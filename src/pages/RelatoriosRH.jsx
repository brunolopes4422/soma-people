// src/pages/RelatoriosRH.jsx
// Central de relatórios de RH. A lógica de cada relatório mora em
// lib/relatoriosRH.js (funções puras); aqui só: carregar dados, filtros,
// tabela, gráfico simples, exportação e log de exportação.
import { useEffect, useMemo, useState, useCallback } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { podeVer } from '../lib/permissoes'
import {
  REPORTS, CATEGORIAS, GRUPOS_CADASTRO, MESES,
  normalizarColaborador, valorCelula, baixarCSV,
} from '../lib/relatoriosRH'
import styles from './RelatoriosRH.module.css'

// ── Colunas pedidas ao banco, por nível de permissão ─────────────────────────
// Dados pessoais/financeiros só são BUSCADOS se o perfil pode vê-los: o que não
// chega ao navegador não vaza no DevTools. (A barreira real continua sendo o
// RLS; ver nota de colunas sensíveis na entrega.)
const COLS_BASE = ['id', 'nome', 'email', 'email_corporativo', 'whatsapp', 'telefone', 'status', 'departamento',
  'cargo', 'gestor_id', 'modalidade', 'data_nascimento', 'data_admissao', 'data_desligamento', 'data_saida',
  'tipo_desligamento', 'motivo_desligamento']
const COLS_PESSOAIS = ['cpf', 'rg', 'pis', 'ctps', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade',
  'uf', 'endereco', 'emergencia_nome', 'emergencia_telefone', 'emergencia_parentesco']
const COLS_FIN = ['banco', 'agencia', 'conta', 'tipo_conta', 'pix', 'salario']

/** Select resiliente: se uma coluna ainda não existe (migração pendente), remove-a e tenta de novo. */
async function selecionarColaboradores(colunas) {
  let cols = [...colunas]
  const ausentes = []
  for (let i = 0; i < 12; i++) {
    const { data, error } = await supabase.from('colaboradores').select(cols.join(',')).order('nome').limit(1000)
    if (!error) return { data: data ?? [], ausentes }
    const m = /column (?:\w+\.)?"?(\w+)"? does not exist/i.exec(error.message || '')
    if (!m || !cols.includes(m[1])) throw error
    ausentes.push(m[1]); cols = cols.filter(c => c !== m[1])
  }
  throw new Error('Não foi possível carregar os colaboradores')
}

const PRESETS = [
  ['mes', 'Este mês'], ['mes_ant', 'Mês passado'], ['3m', 'Últimos 3 meses'], ['6m', 'Últimos 6 meses'],
  ['12m', 'Últimos 12 meses'], ['ano', 'Este ano'], ['ano_ant', 'Ano passado'], ['tudo', 'Todo o período'], ['custom', 'Personalizado'],
]

function filtrosIniciais(r) {
  return {
    status: r.statusPadrao || 'todos', preset: r.presetPadrao || '12m', de: '', ate: '',
    departamento: '', busca: '', mes: r.mesPadrao || 'atual',
    grupos: GRUPOS_CADASTRO.filter(g => g.padrao).map(g => g.id),
  }
}

export default function RelatoriosRH() {
  const { perfil } = useAuth()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const perm = useMemo(() => ({
    dadosPessoais: podeVer(perfil?.perfil, 'verDadosPessoais'),
    financeiro: podeVer(perfil?.perfil, 'verFinanceiro'),
  }), [perfil])

  const [dados, setDados] = useState(null) // { colaboradores, atestados, ferias, temCampoMotivo, hoje }
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [filtros, setFiltros] = useState({})
  const [ordem, setOrdem] = useState({ key: null, dir: 1 })

  const reportId = params.get('r')
  const catalogo = useMemo(() => REPORTS.filter(r => !r.req || perm[r.req]), [perm])
  const report = catalogo.find(r => r.id === reportId) || null

  // Carrega uma vez; relatórios são calculados em memória (≈ dezenas/centenas de linhas)
  const carregar = useCallback(async () => {
    setErro('')
    try {
      const cols = [...COLS_BASE, ...(perm.dadosPessoais ? COLS_PESSOAIS : []), ...(perm.financeiro ? COLS_FIN : [])]
      const [{ data: colabs, ausentes }, at, fe] = await Promise.all([
        selecionarColaboradores(cols),
        supabase.from('atestados_medicos').select('*').limit(5000),
        supabase.from('ferias').select('*').limit(5000),
      ])
      const hoje = new Date()
      const nomes = Object.fromEntries(colabs.map(c => [c.id, c.nome]))
      setDados({
        hoje,
        colaboradores: colabs.map(c => normalizarColaborador(c, hoje, nomes)),
        atestados: at.data ?? [], ferias: fe.data ?? [],
        temCampoMotivo: !ausentes.includes('tipo_desligamento'),
      })
    } catch (e) { setErro(e.message || 'Erro ao carregar dados') }
  }, [perm])

  useEffect(() => { if (perfil) carregar() }, [perfil, carregar])

  // ao trocar de relatório, aplica os padrões dele
  useEffect(() => { if (report) { setFiltros(filtrosIniciais(report)); setOrdem({ key: null, dir: 1 }) } }, [report?.id]) // eslint-disable-line

  const ctx = useMemo(() => dados && ({ ...dados, perm }), [dados, perm])
  const resultado = useMemo(() => {
    if (!report || !ctx || !Object.keys(filtros).length) return null
    try { return report.gerar(filtros, ctx) } catch (e) { console.error(e); return { erro: e.message } }
  }, [report, ctx, filtros])

  const departamentos = useMemo(
    () => (dados ? [...new Set(dados.colaboradores.map(c => c.depto))].sort((a, b) => a.localeCompare(b, 'pt-BR')) : []),
    [dados])

  const linhasOrdenadas = useMemo(() => {
    if (!resultado?.linhas) return []
    if (!ordem.key) return resultado.linhas
    const col = resultado.colunas.find(c => c.key === ordem.key)
    const val = l => { const v = l[ordem.key]; return col?.tipo === 'data' ? (v ? +v : 0) : v }
    return [...resultado.linhas].sort((a, b) => {
      const x = val(a), y = val(b)
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * ordem.dir
      return String(x ?? '').localeCompare(String(y ?? ''), 'pt-BR', { numeric: true }) * ordem.dir
    })
  }, [resultado, ordem])

  const set = (k, v) => setFiltros(f => ({ ...f, [k]: v }))
  const abrir = id => { setParams(id ? { r: id } : {}); window.scrollTo?.(0, 0) }

  // Log de exportação (LGPD): best-effort, nunca bloqueia o usuário
  async function registrarLog(acao) {
    if (!resultado?.sensivel) return
    try {
      await supabase.from('relatorios_log').insert({
        usuario_id: perfil?.id ?? null, usuario_nome: perfil?.nome ?? null, relatorio_id: report.id, acao,
        filtros, linhas: linhasOrdenadas.length, colunas: resultado.colunas.map(c => c.key),
      })
    } catch { /* tabela ainda não criada: ignora */ }
  }
  const exportar = async () => { await registrarLog('csv'); baixarCSV(report.id, resultado.colunas, linhasOrdenadas) }
  const imprimir = async () => { await registrarLog('impressao'); window.print() }

  // ── Render ────────────────────────────────────────────────────────────────
  if (erro) return <div className={styles.page}><p className={styles.erro}>⚠️ {erro}</p><button className={styles.btn} onClick={carregar}>Tentar de novo</button></div>
  if (!dados) return <div className={styles.page}><p className={styles.estado}>Carregando dados…</p></div>

  // Catálogo
  if (!report) {
    const q = busca.trim().toLowerCase()
    return (
      <div className={styles.page}>
        <input className={styles.busca} placeholder="🔍 Buscar relatório (ex: aniversário, desligamento, CPF)…"
          value={busca} onChange={e => setBusca(e.target.value)} />
        {CATEGORIAS.map(cat => {
          const itens = catalogo.filter(r => r.categoria === cat.id && (!q || (r.titulo + ' ' + r.desc).toLowerCase().includes(q)))
          if (!itens.length) return null
          return (
            <section key={cat.id} className={styles.categoria}>
              <h2 className={styles.catTitulo}>{cat.icon} {cat.titulo}</h2>
              <div className={styles.cards}>
                {itens.map(r => (
                  <button key={r.id} className={styles.card} onClick={() => abrir(r.id)}>
                    <span className={styles.cardIcon}>{r.icon}</span>
                    <span className={styles.cardTitulo}>{r.titulo}</span>
                    <span className={styles.cardDesc}>{r.desc}</span>
                    {r.req && <span className={styles.lock}>🔒 restrito</span>}
                  </button>
                ))}
              </div>
            </section>
          )
        })}
        {(!q || 'talentos disc fit mapa pendências'.includes(q)) && (
          <section className={styles.categoria}>
            <h2 className={styles.catTitulo}>🎯 Talentos e comportamento</h2>
            <div className={styles.cards}>
              <button className={styles.card} onClick={() => navigate('/relatorios/talentos')}>
                <span className={styles.cardIcon}>🧭</span>
                <span className={styles.cardTitulo}>Análise de talentos (DISC, fit, mapa)</span>
                <span className={styles.cardDesc}>Buscar talento, pendências de PDI/DISC/Eneagrama, fit × função e mapa DISC por departamento.</span>
              </button>
            </div>
          </section>
        )}
      </div>
    )
  }

  // Relatório aberto
  const f = filtros
  const mostra = k => report.filtros.includes(k)
  const gruposDisp = GRUPOS_CADASTRO.filter(g => !g.req || perm[g.req])

  return (
    <div className={styles.page}>
      <div className={`${styles.topo} ${styles.noPrint}`}>
        <button className={styles.voltar} onClick={() => abrir(null)}>← Todos os relatórios</button>
        <div className={styles.acoes}>
          <button className={styles.btn} onClick={imprimir} disabled={!resultado?.linhas?.length}>🖨 Imprimir</button>
          <button className={styles.btnPrim} onClick={exportar} disabled={!resultado?.linhas?.length}>⬇ Exportar CSV</button>
        </div>
      </div>

      <h1 className={styles.titulo}>{report.icon} {report.titulo}</h1>
      <p className={styles.sub}>{report.desc}</p>

      {/* Filtros */}
      <div className={`${styles.filtros} ${styles.noPrint}`}>
        {mostra('periodo') && (<>
          <Campo label="Período">
            <select value={f.preset} onChange={e => set('preset', e.target.value)}>
              {PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Campo>
          {f.preset === 'custom' && (<>
            <Campo label="De"><input type="date" value={f.de} onChange={e => set('de', e.target.value)} /></Campo>
            <Campo label="Até"><input type="date" value={f.ate} onChange={e => set('ate', e.target.value)} /></Campo>
          </>)}
        </>)}
        {mostra('mes') && (
          <Campo label="Mês">
            <select value={f.mes} onChange={e => set('mes', e.target.value)}>
              <option value="atual">Mês atual</option><option value="todos">Todos os meses</option>
              {MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
          </Campo>
        )}
        {mostra('status') && (
          <Campo label="Status">
            <select value={f.status} onChange={e => set('status', e.target.value)}>
              <option value="todos">Todos</option><option value="ativo">Ativos</option>
              <option value="afastado">Afastados</option><option value="desligado">Desligados</option>
            </select>
          </Campo>
        )}
        {mostra('departamento') && (
          <Campo label="Departamento">
            <select value={f.departamento} onChange={e => set('departamento', e.target.value)}>
              <option value="">Todos</option>{departamentos.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </Campo>
        )}
        {mostra('busca') && (
          <Campo label="Nome"><input placeholder="Buscar…" value={f.busca} onChange={e => set('busca', e.target.value)} /></Campo>
        )}
      </div>

      {mostra('grupos') && (
        <div className={`${styles.grupos} ${styles.noPrint}`}>
          <span className={styles.gruposLabel}>Colunas:</span>
          {gruposDisp.map(g => {
            const on = f.grupos?.includes(g.id)
            return (
              <button key={g.id} className={`${styles.chip} ${on ? styles.chipOn : ''}`}
                onClick={() => set('grupos', on ? f.grupos.filter(x => x !== g.id) : [...(f.grupos || []), g.id])}>
                {on ? '✓ ' : ''}{g.label}{g.req ? ' 🔒' : ''}
              </button>
            )
          })}
        </div>
      )}

      {resultado?.erro && <p className={styles.erro}>⚠️ Erro ao gerar o relatório: {resultado.erro}</p>}

      {resultado && !resultado.erro && (<>
        {resultado.sensivel && (
          <div className={`${styles.aviso} ${styles.noPrint}`}>
            🔒 Este relatório contém dados pessoais ou sensíveis (LGPD). Exportação e impressão ficam registradas com seu usuário.
          </div>
        )}

        <div className={styles.kpis}>
          {resultado.kpis.map(k => (
            <div key={k.label} className={styles.kpi}>
              <span className={styles.kpiValor}>{k.valor}</span>
              <span className={styles.kpiLabel}>{k.label}</span>
              {k.hint && <span className={styles.kpiHint}>{k.hint}</span>}
            </div>
          ))}
        </div>

        {resultado.grafico?.itens?.length > 0 && <Grafico g={resultado.grafico} />}

        <div className={styles.tabelaBox}>
          {linhasOrdenadas.length === 0 ? (
            <p className={styles.vazio}>Nenhum registro para os filtros escolhidos.</p>
          ) : (
            <div className={styles.scroll}>
              <table className={styles.tabela}>
                <thead>
                  <tr>
                    {resultado.colunas.map(c => (
                      <th key={c.key} style={c.w ? { minWidth: c.w } : undefined}
                        className={c.tipo === 'num' || c.tipo === 'moeda' || c.tipo === 'pct' ? styles.dir : ''}
                        onClick={() => setOrdem(o => ({ key: c.key, dir: o.key === c.key ? -o.dir : 1 }))}>
                        {c.label}{ordem.key === c.key ? (ordem.dir === 1 ? ' ▲' : ' ▼') : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhasOrdenadas.map((l, i) => (
                    <tr key={l.id ? l.id + '-' + i : i}>
                      {resultado.colunas.map(c => (
                        <td key={c.key} className={c.tipo === 'num' || c.tipo === 'moeda' || c.tipo === 'pct' ? styles.dir : ''}>
                          {c.key === 'status' ? <span className={`${styles.pill} ${styles['st_' + l.status]}`}>{l.status}</span> : valorCelula(c, l)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className={styles.rodape}>
            {linhasOrdenadas.length} {linhasOrdenadas.length === 1 ? 'registro' : 'registros'} · gerado em {dados.hoje.toLocaleString('pt-BR')} por {perfil?.nome || '—'}
          </p>
        </div>
        {resultado.nota && <p className={styles.nota}>ℹ️ {resultado.nota}</p>}
      </>)}
    </div>
  )
}

function Campo({ label, children }) {
  return <label className={styles.campo}><span>{label}</span>{children}</label>
}

// Gráfico sem dependência: barras horizontais (categorias) ou colunas (série cronológica)
function Grafico({ g }) {
  const max = Math.max(1, ...g.itens.map(i => i.valor))
  const fmt = v => (g.moeda ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) : v)
  if (g.ordem === 'cronologica') {
    return (
      <div className={styles.grafico}>
        <h3 className={styles.grafTitulo}>{g.titulo}</h3>
        <div className={styles.colunas}>
          {g.itens.map((i, k) => (
            <div key={k} className={styles.col} title={`${i.label}: ${i.valor}`}>
              <span className={styles.colValor}>{i.valor || ''}</span>
              <div className={styles.colBarra} style={{ height: `${(i.valor / max) * 100}%`, minHeight: i.valor ? 3 : 0 }} />
              <span className={styles.colLabel}>{i.label}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className={styles.grafico}>
      <h3 className={styles.grafTitulo}>{g.titulo}</h3>
      {g.itens.slice(0, 14).map(i => (
        <div key={i.label} className={styles.barraRow}>
          <span className={styles.barraLabel} title={i.label}>{i.label}</span>
          <div className={styles.barraTrilho}><div className={styles.barraFill} style={{ width: `${(i.valor / max) * 100}%` }} /></div>
          <span className={styles.barraValor}>{fmt(i.valor)}</span>
        </div>
      ))}
    </div>
  )
}