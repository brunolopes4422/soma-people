import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { calcularFit, sugerirFuncoes, DISC_INFO, PERFIS_FUNCAO, FUNCOES_DISPONIVEIS } from '../lib/discService'
import { indicarTalentos } from '../lib/iaService'
import styles from './Relatorios.module.css'

const ABAS = [
  { id: 'buscar',     label: '🔍 Buscar talento' },
  { id: 'pendencias', label: '⚠️ Pendências' },
  { id: 'fit',        label: '🎯 Fit x Função' },
  { id: 'mapa',       label: '🧭 Mapa DISC' },
]

export default function Relatorios() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [aba, setAba] = useState(params.get('aba') || 'buscar')
  const [colaboradores, setColaboradores] = useState([])
  const [metas, setMetas] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => { carregar() }, [])
  useEffect(() => {
    const a = params.get('aba'); if (a) setAba(a)
  }, [params])

  async function carregar() {
    setLoading(true)
    const { data } = await supabase.from('colaboradores')
      .select('id,nome,cargo,departamento,foto_url,status,score_geral,analise_json,pdi')
      .eq('status', 'ativo').order('nome')
    setColaboradores(data ?? [])
    try {
      const { data: m } = await supabase.from('metas').select('*')
      setMetas(m ?? [])
    } catch { setMetas([]) }
    setLoading(false)
  }

  if (loading) return <p className={styles.estado}>Carregando...</p>

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Relatórios</h1>
          <p className={styles.subtitle}>Análises e indicadores da equipe — {colaboradores.length} colaboradores ativos</p>
        </div>
        <button className={styles.btnImprimir} onClick={() => window.print()}>🖨 Imprimir</button>
      </div>

      <div className={styles.abas}>
        {ABAS.map(a => (
          <button key={a.id}
            className={`${styles.aba} ${aba === a.id ? styles.abaAtiva : ''}`}
            onClick={() => setAba(a.id)}>{a.label}</button>
        ))}
      </div>

      <div className={styles.conteudo}>
        {aba === 'buscar'     && <AbaBuscar colaboradores={colaboradores} navigate={navigate} />}
        {aba === 'pendencias' && <AbaPendencias colaboradores={colaboradores} metas={metas} navigate={navigate} foco={params.get('foco')} />}
        {aba === 'fit'        && <AbaFit colaboradores={colaboradores} navigate={navigate} />}
        {aba === 'mapa'       && <AbaMapa colaboradores={colaboradores} navigate={navigate} />}
      </div>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════
// ABA 1 — BUSCAR TALENTO (filtro manual + IA)
// ════════════════════════════════════════════════════════════════
function AbaBuscar({ colaboradores, navigate }) {
  const [modo, setModo] = useState('funcao') // 'funcao' | 'ia'
  const [funcaoAlvo, setFuncaoAlvo] = useState('Gestão/Liderança')
  const [buscaIA, setBuscaIA] = useState('')
  const [resultadoIA, setResultadoIA] = useState(null)
  const [carregandoIA, setCarregandoIA] = useState(false)

  // Filtro manual: ordena colaboradores pelo fit com a função escolhida
  const comDisc = colaboradores.filter(c => c.analise_json?.disc_pct?.total > 0)
  const ranking = comDisc
    .map(c => ({ ...c, fitInfo: calcularFit(c.analise_json.disc_pct, funcaoAlvo) }))
    .sort((a, b) => b.fitInfo.fit - a.fitInfo.fit)

  async function buscarIA() {
    if (!buscaIA.trim()) return
    setCarregandoIA(true); setResultadoIA(null)
    try {
      const res = await indicarTalentos(buscaIA, comDisc)
      setResultadoIA(res)
    } catch (e) { alert('Erro: ' + e.message) }
    setCarregandoIA(false)
  }

  return (
    <div className={styles.secao}>
      <div className={styles.modoToggle}>
        <button className={`${styles.modoBtn} ${modo === 'funcao' ? styles.modoOn : ''}`} onClick={() => setModo('funcao')}>Por função</button>
        <button className={`${styles.modoBtn} ${modo === 'ia' ? styles.modoOn : ''}`} onClick={() => setModo('ia')}>🤖 Pedir à IA</button>
      </div>

      {modo === 'funcao' ? (
        <>
          <div className={styles.buscaFuncao}>
            <label className={styles.buscaLabel}>Quem é ideal para a função:</label>
            <select className={styles.funcaoSelect} value={funcaoAlvo} onChange={e => setFuncaoAlvo(e.target.value)}>
              {FUNCOES_DISPONIVEIS.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <p className={styles.funcaoDesc}>{PERFIS_FUNCAO[funcaoAlvo]?.descricao}</p>

          {ranking.length === 0 ? (
            <p className={styles.vazio}>Nenhum colaborador com DISC para ranquear.</p>
          ) : (
            <div className={styles.rankingLista}>
              {ranking.map((c, i) => (
                <div key={c.id} className={styles.rankingItem} onClick={() => navigate(`/colaboradores/${c.id}`)}>
                  <span className={styles.rankingPos}>{i + 1}º</span>
                  <div className={styles.rankingAvatar}>
                    {c.foto_url ? <img src={c.foto_url} alt={c.nome} /> : iniciais(c.nome)}
                  </div>
                  <div className={styles.rankingInfo}>
                    <span className={styles.rankingNome}>{c.nome}</span>
                    <span className={styles.rankingCargo}>{c.cargo || 'sem cargo'}</span>
                  </div>
                  <span className={`${styles.fitBadge} ${styles[corFit(c.fitInfo.fit)]}`}>{c.fitInfo.fit}% · {c.fitInfo.nivel}</span>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className={styles.buscaIABox}>
            <textarea className={styles.buscaIAInput} rows={2}
              placeholder='Descreva o que procura. Ex: "Preciso de alguém comunicativo para assumir o comercial" ou "quem tem perfil para liderar o setor fiscal?"'
              value={buscaIA} onChange={e => setBuscaIA(e.target.value)} />
            <button className={styles.btnBuscarIA} onClick={buscarIA} disabled={carregandoIA}>
              {carregandoIA ? '⏳ Analisando...' : '🤖 Indicar talentos'}
            </button>
          </div>

          {resultadoIA && (
            <div className={styles.resultadoIA}>
              <p className={styles.iaInterpretacao}>🔍 {resultadoIA.interpretacao}</p>
              <div className={styles.rankingLista}>
                {resultadoIA.indicados?.map((ind, i) => {
                  const c = colaboradores.find(x => x.id === ind.id)
                  return (
                    <div key={ind.id} className={styles.indicadoItem} onClick={() => c && navigate(`/colaboradores/${c.id}`)}>
                      <div className={styles.indicadoTopo}>
                        <span className={styles.rankingPos}>{i + 1}º</span>
                        <span className={styles.indicadoNome}>{ind.nome}</span>
                        <span className={`${styles.fitBadge} ${ind.adequacao === 'Alta' ? styles.fitAlto : ind.adequacao === 'Média' ? styles.fitMedio : styles.fitBaixo}`}>{ind.adequacao}</span>
                      </div>
                      <p className={styles.indicadoJust}>{ind.justificativa}</p>
                    </div>
                  )
                })}
              </div>
              {resultadoIA.observacao && <p className={styles.iaObs}>💡 {resultadoIA.observacao}</p>}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ════════════════════════════════════════════════════════════════
// ABA 2 — PENDÊNCIAS
// ════════════════════════════════════════════════════════════════
function AbaPendencias({ colaboradores, metas, navigate, foco }) {
  const semPDI = colaboradores.filter(c => !c.pdi || !c.pdi.trim())
  const semDisc = colaboradores.filter(c => !(c.analise_json?.disc_pct?.total > 0))
  const semEnea = colaboradores.filter(c => !c.analise_json?.eneagrama)
  const hoje = new Date()
  const metasVencidas = metas.filter(m => m.status === 'em_andamento' && m.prazo && new Date(m.prazo) < hoje)

  const grupos = [
    { id: 'pdi',  titulo: 'Sem PDI cadastrado', cor: 'red',   lista: semPDI,  campo: c => c.cargo },
    { id: 'disc', titulo: 'Sem teste DISC',      cor: 'amber', lista: semDisc, campo: c => c.cargo },
    { id: 'enea', titulo: 'Sem teste Eneagrama', cor: 'amber', lista: semEnea, campo: c => c.cargo },
  ]

  return (
    <div className={styles.secao}>
      {grupos.map(g => (
        <div key={g.id} className={styles.pendBloco}>
          <div className={styles.pendHeader}>
            <span className={styles.pendTitulo}>{g.titulo}</span>
            <span className={`${styles.pendContador} ${styles['cont_' + g.cor]}`}>{g.lista.length}</span>
          </div>
          {g.lista.length === 0 ? (
            <p className={styles.tudoOk}>✓ Todos em dia!</p>
          ) : (
            <div className={styles.pendGrid}>
              {g.lista.map(c => (
                <div key={c.id} className={styles.pendItem} onClick={() => navigate(`/colaboradores/${c.id}`)}>
                  <div className={styles.pendAvatar}>{c.foto_url ? <img src={c.foto_url} alt={c.nome} /> : iniciais(c.nome)}</div>
                  <div>
                    <span className={styles.pendNome}>{c.nome}</span>
                    <span className={styles.pendCargo}>{g.campo(c) || '—'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* Metas vencidas */}
      <div className={styles.pendBloco}>
        <div className={styles.pendHeader}>
          <span className={styles.pendTitulo}>Metas vencidas (em andamento após o prazo)</span>
          <span className={`${styles.pendContador} ${styles.cont_red}`}>{metasVencidas.length}</span>
        </div>
        {metasVencidas.length === 0 ? (
          <p className={styles.tudoOk}>✓ Nenhuma meta vencida!</p>
        ) : (
          <div className={styles.metasVencidasLista}>
            {metasVencidas.map(m => {
              const c = colaboradores.find(x => x.id === m.colaborador_id)
              return (
                <div key={m.id} className={styles.metaVencidaItem} onClick={() => c && navigate(`/colaboradores/${c.id}`)}>
                  <span className={styles.metaVencidaTitulo}>{m.titulo}</span>
                  <span className={styles.metaVencidaPessoa}>{c?.nome || '—'}</span>
                  <span className={styles.metaVencidaPrazo}>venceu {new Date(m.prazo).toLocaleDateString('pt-BR')}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════
// ABA 3 — FIT x FUNÇÃO (quem está bem/mal alocado)
// ════════════════════════════════════════════════════════════════
function AbaFit({ colaboradores, navigate }) {
  const comDisc = colaboradores.filter(c => c.analise_json?.disc_pct?.total > 0 && c.cargo)
  const analisados = comDisc.map(c => {
    // tenta casar o cargo do colaborador com uma função conhecida
    const funcaoMatch = FUNCOES_DISPONIVEIS.find(f =>
      c.cargo.toLowerCase().includes(f.toLowerCase().split('/')[0].toLowerCase())
    )
    const funcao = funcaoMatch || null
    const fitInfo = funcao ? calcularFit(c.analise_json.disc_pct, funcao) : null
    const sugestoes = sugerirFuncoes(c.analise_json.disc_pct, 2)
    return { ...c, funcao, fitInfo, sugestoes }
  })

  const bemAlocados = analisados.filter(c => c.fitInfo && c.fitInfo.fit >= 60)
  const malAlocados = analisados.filter(c => c.fitInfo && c.fitInfo.fit < 60)
  const semMatch = analisados.filter(c => !c.fitInfo)

  return (
    <div className={styles.secao}>
      <p className={styles.fitIntro}>
        Comparação entre o perfil DISC de cada colaborador e o perfil ideal da sua função atual.
        Quem está com fit baixo pode render mais em outra função.
      </p>

      {/* Mal alocados — destaque */}
      <div className={styles.pendBloco}>
        <div className={styles.pendHeader}>
          <span className={styles.pendTitulo}>⚠️ Possível desalinhamento (fit baixo na função atual)</span>
          <span className={`${styles.pendContador} ${styles.cont_red}`}>{malAlocados.length}</span>
        </div>
        {malAlocados.length === 0 ? (
          <p className={styles.tudoOk}>✓ Ninguém com desalinhamento crítico!</p>
        ) : malAlocados.map(c => (
          <div key={c.id} className={styles.fitItem} onClick={() => navigate(`/colaboradores/${c.id}`)}>
            <div className={styles.fitItemTopo}>
              <span className={styles.fitItemNome}>{c.nome}</span>
              <span className={styles.fitItemCargo}>{c.cargo}</span>
              <span className={`${styles.fitBadge} ${styles.fitBaixo}`}>{c.fitInfo.fit}%</span>
            </div>
            {c.sugestoes.length > 0 && (
              <p className={styles.fitSugestao}>
                Melhor encaixe: {c.sugestoes.map(s => `${s.funcao} (${s.fit}%)`).join(', ')}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Bem alocados */}
      <div className={styles.pendBloco}>
        <div className={styles.pendHeader}>
          <span className={styles.pendTitulo}>✓ Bem alocados (fit bom na função atual)</span>
          <span className={`${styles.pendContador} ${styles.cont_green}`}>{bemAlocados.length}</span>
        </div>
        <div className={styles.pendGrid}>
          {bemAlocados.map(c => (
            <div key={c.id} className={styles.pendItem} onClick={() => navigate(`/colaboradores/${c.id}`)}>
              <div className={styles.pendAvatar}>{c.foto_url ? <img src={c.foto_url} alt={c.nome} /> : iniciais(c.nome)}</div>
              <div>
                <span className={styles.pendNome}>{c.nome}</span>
                <span className={styles.pendCargo}>{c.cargo} · {c.fitInfo.fit}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {semMatch.length > 0 && (
        <p className={styles.fitNota}>
          {semMatch.length} colaborador(es) com cargo que não casa com as funções padrão — não foi possível calcular o fit automático.
        </p>
      )}
    </div>
  )
}

// ════════════════════════════════════════════════════════════════
// ABA 4 — MAPA DISC POR DEPARTAMENTO
// ════════════════════════════════════════════════════════════════
function AbaMapa({ colaboradores, navigate }) {
  const comDisc = colaboradores.filter(c => c.analise_json?.disc_pct?.total > 0)
  const departamentos = [...new Set(comDisc.map(c => c.departamento || 'Sem departamento'))]

  return (
    <div className={styles.secao}>
      <p className={styles.fitIntro}>
        Perfil DISC predominante de cada departamento. Útil para identificar setores desequilibrados
        (ex: um setor fiscal sem ninguém com perfil analítico C).
      </p>
      {departamentos.map(dept => {
        const pessoas = comDisc.filter(c => (c.departamento || 'Sem departamento') === dept)
        const media = { D: 0, I: 0, S: 0, C: 0 }
        pessoas.forEach(c => {
          const d = c.analise_json.disc_pct
          media.D += d.D; media.I += d.I; media.S += d.S; media.C += d.C
        })
        const n = pessoas.length
        Object.keys(media).forEach(k => media[k] = Math.round(media[k] / n))
        const total = media.D + media.I + media.S + media.C || 1
        const pred = Object.entries(media).sort((a, b) => b[1] - a[1])[0][0]

        return (
          <div key={dept} className={styles.mapaDept}>
            <div className={styles.mapaDeptHeader}>
              <span className={styles.mapaDeptNome}>{dept}</span>
              <span className={styles.mapaDeptInfo}>
                {n} {n === 1 ? 'pessoa' : 'pessoas'} · predominante <strong style={{ color: DISC_INFO[pred].cor }}>{DISC_INFO[pred].nome}</strong>
              </span>
            </div>
            <div className={styles.mapaBarras}>
              {['D','I','S','C'].map(l => (
                <div key={l} className={styles.mapaBarraRow}>
                  <span className={styles.mapaBarraLetra} style={{ color: DISC_INFO[l].cor }}>{l}</span>
                  <div className={styles.mapaBarraTrilho}>
                    <div className={styles.mapaBarraFill} style={{ width: ((media[l]/total)*100)+'%', background: DISC_INFO[l].cor }} />
                  </div>
                  <span className={styles.mapaBarraPct}>{media[l]}%</span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Helpers ──────────────────────────────────────────────────────
function iniciais(nome) { return (nome || '?').split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() }
function corFit(fit) { return fit >= 80 ? 'fitAlto' : fit >= 60 ? 'fitMedio' : 'fitBaixo' }