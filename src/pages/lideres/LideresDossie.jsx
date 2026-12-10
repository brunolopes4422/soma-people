// src/pages/lideres/LideresDossie.jsx — Dossiê do colaborador (tela + A4 para PDF).
// Rota FORA do AppLayout (/dossie/:id). A segurança é do banco: lid_dossie() só responde
// para a gestão do setor/direção e RH, e grava cada abertura na auditoria.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { carregarDossie, refinarDossieIA, obterRefinamento, salvarRefinamento, assinaturaDossie } from '../../lib/dossieService'
import {
  AVISO_PERFIL, GUIA_DISC, GUIA_ENEA, NUANCE_SECUNDARIA,
  perfilDisc, tipoEneagrama, setasEneagrama, perguntasUmaUm,
} from '../../lib/guiaGestao'
import s from './LideresDossie.module.css'

const DEGRAUS = ['Auxiliar', 'Assistente', 'Analista', 'Analista sênior', 'Líder do setor']
const NIVEIS = { 1: 'Não sabe', 2: 'Com ajuda', 3: 'Sozinho', 4: 'Ensina' }
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const mesTxt = (iso) => { if (!iso) return '—'; const [y, m] = String(iso).slice(0, 7).split('-'); return `${MESES[+m - 1]}/${y}` }
const dataBR = (iso) => { if (!iso) return '—'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${y}` }
const triTxt = (t) => { if (!t) return '—'; const [y, q] = t.split('-T'); return `${q}º tri/${y}` }
const faixa = (n) => n == null ? 'sem' : n >= 7 ? 'otimo' : n >= 5 ? 'medio' : 'fraco'
const PDI_ST = { nao_iniciado: 'Não iniciado', em_andamento: 'Em andamento', concluido: 'Concluído' }

function Secao({ titulo, children, quebra }) {
  return <section className={`${s.secao} ${quebra ? s.quebra : ''}`}><h2 className={s.h2}>{titulo}</h2>{children}</section>
}
const Lista = ({ itens }) => itens?.length ? <ul className={s.lista}>{itens.map((t, i) => <li key={i}>{t}</li>)}</ul> : <p className={s.vazio}>Não informado.</p>

export default function LideresDossie() {
  const { id } = useParams()
  const nav = useNavigate()
  const [d, setD] = useState(null)
  const [erro, setErro] = useState('')
  const [salvo, setSalvo] = useState(null)   // refinamento guardado no banco
  const [iaCarregando, setIaCarregando] = useState(false)
  const [iaErro, setIaErro] = useState('')

  useEffect(() => {
    let vivo = true
    carregarDossie(id).then(r => vivo && setD(r)).catch(e => vivo && setErro(e.message || 'Falha ao carregar.'))
    return () => { vivo = false }
  }, [id])

  // Refinamento já salvo: abre junto com o dossiê, sem gastar créditos de IA
  useEffect(() => {
    if (!d) return
    let vivo = true
    obterRefinamento(id).then(r => vivo && setSalvo(r)).catch(() => {})
    return () => { vivo = false }
  }, [d, id])

  const disc = useMemo(() => d && perfilDisc(d.comportamento), [d])
  const tipo = useMemo(() => d && tipoEneagrama(d.comportamento?.eneagrama?.perfil_predominante), [d])
  const perguntas = useMemo(() => d ? perguntasUmaUm(d) : [], [d])
  const ia = salvo?.conteudo || null
  const desatualizado = useMemo(() => !!(d && salvo && salvo.assinatura !== assinaturaDossie(d)), [d, salvo])

  async function refinar() {
    if (salvo && !window.confirm(`Já existe um refinamento salvo (${dataBR(salvo.gerado_em)}). Refazer consome créditos de IA e substitui o atual. Continuar?`)) return
    setIaCarregando(true); setIaErro('')
    try {
      const r = await refinarDossieIA(d, perguntas)
      const novo = { conteudo: r.conteudo, assinatura: r.assinatura, modelo: r.modelo, gerado_em: new Date().toISOString(), gerado_por: 'você' }
      setSalvo(novo)
      try { await salvarRefinamento(id, r.conteudo, r.assinatura, r.modelo) }
      catch (e) { setIaErro('Refinamento gerado, mas não foi possível salvar: ' + (e.message || '')) }
    } catch (e) { setIaErro(e.message || 'Falha ao consultar a IA.') }
    setIaCarregando(false)
  }

  if (erro) return <div className={s.msg}><h2>Não foi possível abrir o dossiê</h2><p>{erro}</p><button className={s.btn} onClick={() => nav(-1)}>Voltar</button></div>
  if (!d) return <div className={s.msg}>Montando dossiê…</div>

  const c = d.colaborador, rh = d.papel_acesso === 'rh'
  const comp = d.comportamento || {}
  const pt = comp.preferencias_trato
  const guia = disc ? GUIA_DISC[disc.principal] : null
  const enea = tipo ? GUIA_ENEA[tipo] : null
  const setas = tipo ? setasEneagrama(tipo) : null
  const lacunas = d.competencias.filter(x => x.lacuna)
  const ensina = d.competencias.filter(x => x.atual === 4)
  const naoAval = d.competencias.filter(x => x.atual == null).length
  const pdiAberto = d.pdi.filter(p => p.status !== 'concluido')
  const pdiFeito = d.pdi.filter(p => p.status === 'concluido').slice(0, 3)

  return (
    <div className={s.pagina}>
      <div className={`${s.toolbar} ${s.noPrint}`}>
        <button className={s.btn} onClick={() => nav(-1)}>← Voltar</button>
        <span className={s.espaco} />
        <button className={s.btn} onClick={refinar} disabled={iaCarregando} title="Gera um resumo e um plano de 30 dias com IA (sem enviar nome nem textos livres)">{iaCarregando ? 'Gerando…' : salvo ? '✨ Refazer com IA' : '✨ Refinar com IA'}</button>
        <button className={`${s.btn} ${s.btnPrim}`} onClick={() => window.print()}>🖨 Imprimir / salvar PDF</button>
      </div>

      <article className={s.doc}>
        <header className={s.capa}>
          <img src="/SOMA_PRIME.png" alt="Soma Prime" className={s.logo} />
          <div className={s.capaInfo}>
            <p className={s.kicker}>Dossiê do colaborador</p>
            <h1 className={s.nome}>{c.nome}</h1>
            <p className={s.sub}>
              {[c.setor, c.cargo].filter(Boolean).join(' · ') || 'Sem setor/cargo'}
              {d.ficha && <> · degrau <b>{DEGRAUS[d.ficha.degrau - 1]}</b></>}
              {c.eh_lider && ' · líder'}
            </p>
            <p className={s.sub}>Admissão: {dataBR(c.data_admissao)} · Gerado em {dataBR(d.gerado_em)}{d.ficha?.avaliador && <> · Avaliador: {d.ficha.avaliador}</>}</p>
          </div>
          {c.foto_url && <img src={c.foto_url} alt="" className={s.foto} />}
        </header>

        <div className={s.aviso}>🔒 <b>Confidencial</b> — uso exclusivo da gestão e do RH, para apoiar conversas de desenvolvimento. {AVISO_PERFIL}</div>

        <Secao titulo="1. Perfil comportamental">
          {!disc && !enea ? <p className={s.vazio}>Perfil ainda não preenchido para esta pessoa.</p> : (
            <div className={s.grid2}>
              {disc && (
                <div className={s.card}>
                  <h3 className={s.h3}>DISC — {GUIA_DISC[disc.principal].nome}{disc.secundaria && ` / ${GUIA_DISC[disc.secundaria].nome}`}</h3>
                  {disc.pct && ['D', 'I', 'S', 'C'].map(l => (
                    <div className={s.barra} key={l}>
                      <span className={s.barraL}>{l}</span>
                      <div className={s.barraT}><div className={s.barraF} style={{ width: `${Math.min(100, Number(disc.pct[l] || 0))}%` }} /></div>
                      <span className={s.barraV}>{Math.round(Number(disc.pct[l] || 0))}%</span>
                    </div>
                  ))}
                  <p className={s.txt}>{guia.resumo}</p>
                  {disc.secundaria && NUANCE_SECUNDARIA[disc.secundaria] && <p className={s.txtMuted}>{NUANCE_SECUNDARIA[disc.secundaria]}</p>}
                </div>
              )}
              {enea && (
                <div className={s.card}>
                  <h3 className={s.h3}>Eneagrama — Tipo {tipo} · {enea.nome}{comp.eneagrama?.asa ? ` (asa ${comp.eneagrama.asa})` : ''}</h3>
                  <p className={s.txt}><b>Motivação:</b> {comp.eneagrama?.motivacao_central || enea.motivacao}</p>
                  <p className={s.txt}><b>Medo central:</b> {comp.eneagrama?.medo_central || enea.medo}</p>
                  {setas && <p className={s.txtMuted}>Sob estresse tende ao Tipo {setas.estresse.tipo} ({setas.estresse.nome}); em crescimento, ao Tipo {setas.crescimento.tipo} ({setas.crescimento.nome}).</p>}
                </div>
              )}
            </div>
          )}
        </Secao>

        <Secao titulo="2. Como me tratar (preenchido pelo próprio colaborador)">
          {pt && (pt.gosta?.length || pt.nao_gosta?.length || pt.observacao) ? (
            <>
              <div className={s.grid2}>
                <div className={s.card}><h3 className={s.h3}>👍 Gosto de</h3><Lista itens={pt.gosta} /></div>
                <div className={s.card}><h3 className={s.h3}>👎 Não gosto de</h3><Lista itens={pt.nao_gosta} /></div>
              </div>
              {pt.observacao && <p className={s.txt}><b>Observação:</b> {pt.observacao}</p>}
              {pt.preenchido_em && <p className={s.txtMuted}>Preenchido em {dataBR(pt.preenchido_em)}.</p>}
            </>
          ) : <p className={s.vazio}>O colaborador ainda não preencheu o formulário "Como me tratar".</p>}
        </Secao>

        <Secao titulo="3. Como lidar e liderar" quebra>
          {!guia && !enea ? <p className={s.vazio}>Sem perfil para gerar orientações.</p> : (
            <div className={s.grid2}>
              {guia && (
                <div className={s.card}>
                  <h3 className={s.h3}>Pelo DISC ({GUIA_DISC[disc.principal].nome})</h3>
                  <dl className={s.dl}>
                    <dt>Comunicar</dt><dd>{guia.comunicar}</dd>
                    <dt>Dar feedback</dt><dd>{guia.feedback}</dd>
                    <dt>Motivar</dt><dd>{guia.motivar}</dd>
                    <dt>Sob pressão</dt><dd>{guia.pressao}</dd>
                    <dt>Evitar</dt><dd>{guia.evitar}</dd>
                    <dt>Delegar</dt><dd>{guia.delegar}</dd>
                    <dt>Desenvolver</dt><dd>{guia.desenvolver}</dd>
                  </dl>
                </div>
              )}
              {enea && (
                <div className={s.card}>
                  <h3 className={s.h3}>Pelo Eneagrama (Tipo {tipo})</h3>
                  <dl className={s.dl}>
                    <dt>Como liderar</dt><dd>{enea.liderar}</dd>
                    <dt>Feedback</dt><dd>{enea.feedback}</dd>
                    {comp.eneagrama?.recomendacao_gestao && <><dt>Recomendação</dt><dd>{comp.eneagrama.recomendacao_gestao}</dd></>}
                  </dl>
                </div>
              )}
            </div>
          )}
        </Secao>

        <Secao titulo="4. Ficha técnica">
          {d.competencias.length === 0 ? <p className={s.vazio}>Ficha técnica ainda não aberta.</p> : (
            <>
              <p className={s.txtMuted}>{d.competencias.length} competências · {lacunas.length} com lacuna · {ensina.length} em nível "ensina" · {naoAval} sem avaliação.</p>
              <table className={s.tab}>
                <thead><tr><th>Competência</th><th>Exigido</th><th>Atual</th><th>Auto</th>{!rh && <th>Obs.</th>}</tr></thead>
                <tbody>
                  {d.competencias.map((x, i) => (
                    <tr key={i} className={x.lacuna ? s.rowLacuna : x.atual === 4 ? s.rowEnsina : ''}>
                      <td>{x.atividade}{x.extra && <span className={s.tag}>extra</span>}</td>
                      <td>{x.exigido ?? '—'}</td>
                      <td>{x.atual != null ? `${x.atual} · ${NIVEIS[x.atual]}` : 'não avaliado'}</td>
                      <td>{x.auto ?? '—'}</td>
                      {!rh && <td>{x.obs || ''}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </Secao>

        <Secao titulo="5. Indicador de performance (últimos 6 meses)">
          {d.indicadores.length === 0 ? <p className={s.vazio}>Sem lançamentos.</p> : (
            <table className={s.tab}>
              <thead><tr><th>Mês</th><th>Prazo</th><th>Retrabalho</th><th>Postura</th><th>Nota</th>{!rh && <th>Evidência</th>}</tr></thead>
              <tbody>
                {d.indicadores.map((i, k) => (
                  <tr key={k}>
                    <td>{mesTxt(i.mes)}</td>
                    <td>{i.no_prazo}/{i.previstas}</td>
                    <td>{i.retrabalho}</td>
                    <td>{i.postura ?? '—'}</td>
                    <td><span className={`${s.nota} ${s['n_' + faixa(i.nota)]}`}>{i.nota != null ? Number(i.nota).toFixed(1) : '—'}</span></td>
                    {!rh && <td>{i.evidencia || ''}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Secao>

        <Secao titulo="6. PDI — plano de desenvolvimento" quebra>
          {pdiAberto.length === 0 && pdiFeito.length === 0 ? <p className={s.vazio}>Nenhuma ação de PDI registrada.</p> : (
            <table className={s.tab}>
              <thead><tr><th>Ação</th><th>Competência</th><th>Prazo</th><th>Status</th></tr></thead>
              <tbody>
                {[...pdiAberto, ...pdiFeito].map((p, i) => (
                  <tr key={i} className={p.atrasado ? s.rowLacuna : ''}>
                    <td>{p.acao}</td><td>{p.competencia || '—'}</td><td>{dataBR(p.prazo)}</td>
                    <td>{PDI_ST[p.status]}{p.atrasado ? ' · atrasado' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Secao>

        <Secao titulo="7. Revisões trimestrais">
          {d.revisoes.length === 0 ? <p className={s.vazio}>Nenhuma revisão fechada.</p> : (
            <table className={s.tab}>
              <thead><tr><th>Trimestre</th><th>Degrau</th><th>Nota média</th><th>Lacunas</th><th>PDI abertos</th></tr></thead>
              <tbody>
                {d.revisoes.map((r, i) => (
                  <tr key={i}><td>{triTxt(r.tri)}</td><td>{DEGRAUS[r.degrau - 1] || '—'}</td>
                    <td>{r.nota_media != null ? Number(r.nota_media).toFixed(1) : '—'}</td><td>{r.lacunas ?? '—'}</td><td>{r.pdi_abertos ?? '—'}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Secao>

        <Secao titulo="8. Perguntas sugeridas para o 1:1">
          <ol className={s.lista}>{perguntas.map((p, i) => <li key={i}>{p}</li>)}</ol>
        </Secao>

        {iaErro && <div className={`${s.aviso} ${s.noPrint}`}>⚠ {iaErro}</div>}
        {ia && (
          <Secao titulo="✨ Refinamento por IA (rascunho para o líder revisar)">
            <p className={s.txt}>{ia.resumo}</p>
            <div className={s.grid2}>
              <div className={s.card}><h3 className={s.h3}>Como abordar</h3><Lista itens={ia.como_abordar} /></div>
              <div className={s.card}><h3 className={s.h3}>Atenção</h3><Lista itens={ia.atencao} /></div>
            </div>
            <div className={s.card} style={{ marginTop: 10 }}><h3 className={s.h3}>Plano para os próximos 30 dias</h3><Lista itens={ia.plano_30_dias} /></div>
            {ia.perguntas_extras?.length > 0 && <div className={s.card} style={{ marginTop: 10 }}><h3 className={s.h3}>Perguntas extras para o 1:1</h3><Lista itens={ia.perguntas_extras} /></div>}
            <p className={s.txtMuted}>
              Gerado em {dataBR(salvo.gerado_em)}{salvo.gerado_por ? ` por ${salvo.gerado_por}` : ''}{salvo.modelo ? ` · ${salvo.modelo}` : ''}. Texto de IA a partir de dados anonimizados (sem nome nem observações livres). Revise antes de usar; não substitui o julgamento do líder.
            </p>
            {desatualizado && <p className={`${s.txtMuted} ${s.noPrint}`}>⚠ Os dados do dossiê mudaram desde esta geração (ficha, indicador ou PDI). Use "Refazer com IA" se quiser atualizar.</p>}
          </Secao>
        )}

        {!rh && d.ficha?.observacao && (
          <Secao titulo="9. Observação do líder"><p className={s.txt}>{d.ficha.observacao}</p></Secao>
        )}

        <footer className={s.rodape}>
          Soma Prime Contabilidade · Dossiê confidencial · {rh ? 'versão RH (sem textos livres do líder)' : 'versão gestão'} · não inclui salário, documentos ou dados de saúde.
        </footer>
      </article>
    </div>
  )
}