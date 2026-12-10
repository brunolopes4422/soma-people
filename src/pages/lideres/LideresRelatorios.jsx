// src/pages/lideres/LideresRelatorios.jsx — hub de relatórios da Liderança
//  • Dossiê do colaborador (gestão e RH)      • Mapa de lacunas do setor (gestão)
//  • Evolução do indicador (gestão)
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAcesso, ehGestao } from './LideresLayout'
import { useAsync, Chip, Erro } from './LideresUI'
import { FAIXAS, faixaDe, fx, mesTxt, DEGRAUS } from '../../lib/liderancaService'
import {
  equipeVisivel, listaParaDossie, itensDaEquipe, indicadoresDaEquipe, ultimosMeses,
  montarMapa, montarEvolucao, baixarCSV,
} from '../../lib/relatoriosService'
import base from './Lideres.module.css'
import s from './LideresRelatorios.module.css'

const SETAS = { sobe: '▲', cai: '▼', estavel: '▬' }

export default function LideresRelatorios() {
  const acesso = useAcesso()
  const gestao = ehGestao(acesso)
  const abas = [
    ['dossie', '📄 Dossiê do colaborador'],
    gestao && ['mapa', '🗺 Mapa de lacunas'],
    gestao && ['evolucao', '📈 Evolução do indicador'],
  ].filter(Boolean)
  const [aba, setAba] = useState('dossie')

  return (
    <>
      <div className={s.sub}>
        {abas.map(([id, l]) => (
          <button key={id} className={`${s.subBtn} ${aba === id ? s.subOn : ''}`} onClick={() => setAba(id)}>{l}</button>
        ))}
      </div>
      {aba === 'dossie' && <SeletorDossie gestao={gestao} />}
      {aba === 'mapa' && gestao && <MapaLacunas />}
      {aba === 'evolucao' && gestao && <Evolucao />}
    </>
  )
}

/* ───────── Dossiê: escolher a pessoa ───────── */
function SeletorDossie({ gestao }) {
  const { dados, carregando, erro } = useAsync(async () => {
    if (gestao) return (await equipeVisivel()).map(p => ({ colaborador_id: p.colaborador_id, nome: p.nome, cargo: p.cargo, setor: p.setor || 'Sem setor' }))
    return listaParaDossie()
  }, [gestao])
  const [busca, setBusca] = useState('')
  const [setor, setSetor] = useState('')
  const setores = useMemo(() => [...new Set((dados || []).map(p => p.setor))].sort(), [dados])
  const lista = (dados || []).filter(p =>
    (!setor || p.setor === setor) && p.nome.toLowerCase().includes(busca.trim().toLowerCase()))

  if (carregando) return <div className={base.estado}>Carregando…</div>
  return (
    <>
      <Erro>{erro}</Erro>
      <p className={s.nota}>O dossiê reúne perfil comportamental, "como me tratar", ficha técnica, indicador, PDI e perguntas para o 1:1. {gestao ? 'Cada abertura fica registrada na Auditoria.' : 'Na versão do RH, observações e evidências escritas pelo líder não aparecem.'}</p>
      <div className={base.filtros}>
        <input className={base.inp} placeholder="Buscar pessoa…" value={busca} onChange={e => setBusca(e.target.value)} />
        <select className={base.inp} value={setor} onChange={e => setSetor(e.target.value)}>
          <option value="">Todos os setores</option>
          {setores.map(x => <option key={x} value={x}>{x}</option>)}
        </select>
      </div>
      <div className={base.painel}>
        {lista.length === 0 ? <div className={base.vazio}>Ninguém encontrado.</div> : (
          <div className={base.scroll}>
            <table className={base.tab}>
              <thead><tr><th>Colaborador</th><th>Setor</th><th>Cargo</th><th /></tr></thead>
              <tbody>
                {lista.map(p => (
                  <tr key={p.colaborador_id}>
                    <td className={base.nome}>{p.nome}</td><td>{p.setor}</td><td>{p.cargo || '—'}</td>
                    <td><Link className={base.btn} to={`/dossie/${p.colaborador_id}`} target="_blank" rel="noopener">Abrir dossiê</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

/* ───────── Mapa de lacunas ───────── */
function MapaLacunas() {
  const { dados, carregando, erro } = useAsync(async () => {
    const eq = (await equipeVisivel()).filter(p => p.tem_ficha)
    const itens = await itensDaEquipe(eq.map(p => p.colaborador_id))
    return { eq, itens }
  }, [])
  const [setor, setSetor] = useState('')

  const setores = useMemo(() => [...new Set((dados?.eq || []).map(p => p.setor || 'Sem setor'))].sort(), [dados])
  const setorAtivo = setor || setores[0] || ''
  const pessoas = useMemo(() => (dados?.eq || []).filter(p => (p.setor || 'Sem setor') === setorAtivo), [dados, setorAtivo])
  const mapa = useMemo(() => dados ? montarMapa(pessoas, dados.itens) : null, [dados, pessoas])

  if (carregando) return <div className={base.estado}>Montando mapa…</div>
  if (erro) return <Erro>{erro}</Erro>
  if (!dados.eq.length) return <div className={base.painel}><div className={base.vazio}>Nenhuma ficha técnica aberta ainda. Abra a ficha das pessoas para o mapa aparecer.</div></div>

  const prioridades = [...mapa.linhas].filter(l => l.lacunas > 0).sort((a, b) => b.lacunas - a.lacunas).slice(0, 5)

  function exportar() {
    const cab = ['Competência', 'Grupo', ...pessoas.map(p => p.nome), 'Com lacuna', 'Quem ensina']
    const nivel = c => !c ? '' : c.atual == null ? 'não avaliado' : `${c.atual}/${c.exigido ?? '-'}`
    baixarCSV(`mapa-lacunas-${setorAtivo}.csv`, [cab, ...mapa.linhas.map(l => [l.atividade, l.grupo, ...l.celulas.map(nivel), l.lacunas, l.ensinam.join(', ')])])
  }

  return (
    <>
      <div className={base.filtros}>
        <select className={base.inp} value={setorAtivo} onChange={e => setSetor(e.target.value)}>
          {setores.map(x => <option key={x} value={x}>{x}</option>)}
        </select>
        <span className={s.legenda}>
          <i className={`${s.dot} ${s.ok}`} /> atinge <i className={`${s.dot} ${s.lac}`} /> lacuna <i className={`${s.dot} ${s.ens}`} /> ensina <i className={`${s.dot} ${s.nao}`} /> não avaliado
        </span>
        <button className={base.btn} onClick={exportar}>⬇ Baixar CSV</button>
      </div>

      {prioridades.length > 0 && (
        <div className={base.painel}>
          <div className={base.painelHead}><h2>Onde o setor mais precisa de desenvolvimento</h2></div>
          <div className={base.painelCorpo}>
            {prioridades.map(l => (
              <p key={l.id} className={s.prio}>
                <b>{l.atividade}</b> — {l.lacunas} de {l.total} com lacuna
                {l.ensinam.length > 0 ? <> · <span className={s.verde}>pode ensinar: {l.ensinam.join(', ')}</span></> : <> · <span className={s.vermelho}>ninguém no setor está no nível "ensina"</span></>}
              </p>
            ))}
          </div>
        </div>
      )}

      <div className={base.painel}>
        <div className={base.scroll}>
          <table className={`${base.tab} ${s.mapa}`}>
            <thead>
              <tr>
                <th>Competência</th>
                {pessoas.map((p, i) => (
                  <th key={p.colaborador_id} className={s.col} title={`${p.nome} · ${DEGRAUS[(p.degrau || 1) - 1] || ''}`}>
                    <Link to={`/lideres/colaborador/${p.colaborador_id}`}>{p.nome.split(' ')[0]}</Link>
                    <small>{mapa.totais[i]} lac.</small>
                  </th>
                ))}
                <th className={s.col}>Lacunas</th>
              </tr>
            </thead>
            <tbody>
              {mapa.linhas.map(l => (
                <tr key={l.id}>
                  <td>{l.atividade}{l.extra && <span className={s.tag}>extra</span>}</td>
                  {l.celulas.map((c, i) => (
                    <td key={i} className={`${s.cel} ${!c ? s.na : c.atual == null ? s.nao : c.lacuna ? s.lac : c.atual === 4 ? s.ens : s.ok}`}
                        title={c ? `${pessoas[i].nome}: ${c.atual ?? 'não avaliado'} / exigido ${c.exigido ?? '—'}` : 'não se aplica'}>
                      {c ? (c.atual ?? '·') : ''}
                    </td>
                  ))}
                  <td className={s.cel}><b>{l.lacunas}</b>/{l.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className={s.nota}>Número na célula = nível atual (1 Não sabe · 2 Com ajuda · 3 Sozinho · 4 Ensina). Passe o mouse para ver o nível exigido. Células em branco = competência que não se aplica à pessoa.</p>
    </>
  )
}

/* ───────── Evolução do indicador ───────── */
function Evolucao() {
  const meses = useMemo(() => ultimosMeses(6), [])
  const { dados, carregando, erro } = useAsync(async () => {
    const eq = await equipeVisivel()
    const ind = await indicadoresDaEquipe(eq.map(p => p.colaborador_id), 6)
    return { eq, ind }
  }, [])
  const [setor, setSetor] = useState('')
  const setores = useMemo(() => [...new Set((dados?.eq || []).map(p => p.setor || 'Sem setor'))].sort(), [dados])
  const pessoas = useMemo(() => (dados?.eq || []).filter(p => !setor || (p.setor || 'Sem setor') === setor), [dados, setor])
  const ev = useMemo(() => dados ? montarEvolucao(pessoas, dados.ind, meses) : null, [dados, pessoas, meses])

  if (carregando) return <div className={base.estado}>Carregando…</div>
  if (erro) return <Erro>{erro}</Erro>

  const chip = n => n == null ? <span className={base.mudo}>—</span> : <Chip cor={FAIXAS[faixaDe(n)].cor}>{fx(n)}</Chip>
  const alerta = ev.linhas.filter(l => l.queda_forte || (l.notas.filter(n => n != null).slice(-1)[0] ?? 10) < 5)

  function exportar() {
    baixarCSV('evolucao-indicador.csv', [
      ['Colaborador', 'Setor', ...meses.map(mesTxt), 'Tendência'],
      ...ev.linhas.map(l => [l.nome, l.setor, ...l.notas.map(n => n == null ? '' : fx(n)), l.tendencia || '']),
      ['Média', setor || 'Todos', ...ev.media.map(n => n == null ? '' : fx(n)), ''],
    ])
  }

  return (
    <>
      <div className={base.filtros}>
        <select className={base.inp} value={setor} onChange={e => setSetor(e.target.value)}>
          <option value="">Todos os setores</option>
          {setores.map(x => <option key={x} value={x}>{x}</option>)}
        </select>
        <span className={s.legenda}>Faixas: Fraco &lt; 5 · Médio 5 a 6,9 · Ótimo ≥ 7</span>
        <button className={base.btn} onClick={exportar}>⬇ Baixar CSV</button>
      </div>

      {alerta.length > 0 && (
        <div className={base.aviso}>
          <b>Atenção:</b> {alerta.map(l => l.nome.split(' ')[0]).join(', ')} {alerta.length > 1 ? 'estão' : 'está'} com nota fraca no último mês ou queda forte (≥ 1,5 ponto). Vale abrir o dossiê e conversar.
        </div>
      )}

      <div className={base.painel}>
        <div className={base.scroll}>
          <table className={base.tab}>
            <thead><tr><th>Colaborador</th>{meses.map(m => <th key={m}>{mesTxt(m)}</th>)}<th>Tendência</th></tr></thead>
            <tbody>
              {ev.linhas.length === 0 && <tr><td colSpan={meses.length + 2} className={base.vazio}>Ninguém neste filtro.</td></tr>}
              {ev.linhas.map(l => (
                <tr key={l.colaborador_id}>
                  <td className={base.nome}><Link to={`/lideres/colaborador/${l.colaborador_id}`}>{l.nome}</Link><div className={base.mudo}>{l.setor}</div></td>
                  {l.notas.map((n, k) => <td key={k}>{chip(n)}</td>)}
                  <td className={l.tendencia === 'cai' ? s.vermelho : l.tendencia === 'sobe' ? s.verde : ''}>{l.tendencia ? SETAS[l.tendencia] : '—'}</td>
                </tr>
              ))}
              <tr className={s.mediaRow}>
                <td><b>Média {setor || 'geral'}</b></td>{ev.media.map((n, k) => <td key={k}>{chip(n)}</td>)}<td />
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
