import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import styles from './PDFColaborador.module.css'

const SKILLS_CONFIG = [
  { id: 'comunicacao',            label: 'Comunicação'               },
  { id: 'relacionamento_cliente', label: 'Relacionamento c/ cliente'  },
  { id: 'trabalho_equipe',        label: 'Trabalho em equipe'         },
  { id: 'lideranca',              label: 'Liderança'                  },
  { id: 'organizacao',            label: 'Organização'                },
  { id: 'execucao',               label: 'Execução / Entrega'         },
  { id: 'proatividade',           label: 'Proatividade'               },
  { id: 'resiliencia',            label: 'Resiliência / Pressão'      },
  { id: 'facilidade_aprendizado', label: 'Facilidade de aprendizado'  },
  { id: 'autodidata',             label: 'Autodidata'                 },
  { id: 'vendas',                 label: 'Vendas / Persuasão'         },
  { id: 'visao_estrategica',      label: 'Visão estratégica'          },
]

export default function PDFColaborador() {
  const { id } = useParams()
  const [colab, setColab]         = useState(null)
  const [avaliacoes, setAvaliacoes] = useState([])
  const [loading, setLoading]     = useState(true)

  useEffect(() => {
    carregar()
  }, [id])

  useEffect(() => {
    if (!loading && colab) {
      setTimeout(() => window.print(), 800)
    }
  }, [loading, colab])

  async function carregar() {
    const { data: c } = await supabase
      .from('colaboradores').select('*').eq('id', id).single()
    setColab(c)

    const { data: avs } = await supabase
      .from('avaliacoes')
      .select('*, autor:users_soma(nome)')
      .eq('colaborador_id', id)
      .order('created_at', { ascending: false })
    setAvaliacoes(avs ?? [])
    setLoading(false)
  }

  if (loading) return (
    <div className={styles.loading}>Preparando documento...</div>
  )
  if (!colab) return (
    <div className={styles.loading}>Colaborador não encontrado.</div>
  )

  const analise  = colab.analise_json || {}
  const skills   = colab.skills_json  || {}
  const disc     = analise.disc
  const eneagrama = analise.eneagrama
  const anotacoes = analise.anotacoes || []

  return (
    <div className={styles.doc}>

      {/* Cabeçalho */}
      <header className={styles.header}>
        <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
        <div className={styles.headerInfo}>
          <h1 className={styles.nome}>{colab.nome}</h1>
          <p className={styles.cargo}>
            {colab.cargo || '—'}
            {colab.departamento ? ` · ${colab.departamento}` : ''}
          </p>
          <div className={styles.tags}>
            <span className={styles.tag}>{colab.status}</span>
            {colab.data_admissao && (
              <span className={styles.tag}>
                Desde {new Date(colab.data_admissao + 'T00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
              </span>
            )}
            {colab.score_geral > 0 && (
              <span className={`${styles.tag} ${styles.tagScore}`}>Score {colab.score_geral}</span>
            )}
          </div>
        </div>
        <div className={styles.headerData}>
          <p>Gerado em</p>
          <p>{new Date().toLocaleDateString('pt-BR', { day:'2-digit', month:'long', year:'numeric' })}</p>
        </div>
      </header>

      <div className={styles.divisor} />

      {/* Dados pessoais */}
      <section className={styles.secao}>
        <h2 className={styles.secaoTitulo}>Dados pessoais</h2>
        <div className={styles.grid3}>
          <Campo label="Email"      valor={colab.email} />
          <Campo label="WhatsApp"   valor={colab.whatsapp} />
          <Campo label="Nascimento" valor={colab.data_nascimento ? new Date(colab.data_nascimento + 'T00:00').toLocaleDateString('pt-BR') : null} />
          <Campo label="Estado civil" valor={colab.estado_civil} />
          <Campo label="Escolaridade" valor={colab.escolaridade} />
          <Campo label="Graduação"    valor={colab.graduacao} />
        </div>
        {colab.objetivo_profissional && (
          <div className={styles.textoBox}>
            <span className={styles.textoLabel}>Objetivo profissional</span>
            <p className={styles.textoValor}>{colab.objetivo_profissional}</p>
          </div>
        )}
      </section>

      <div className={styles.divisor} />

      {/* Skills */}
      {Object.keys(skills).length > 0 && (
        <>
          <section className={styles.secao}>
            <h2 className={styles.secaoTitulo}>Skills — Score geral: {colab.score_geral}</h2>
            <div className={styles.skillsGrid}>
              {SKILLS_CONFIG.map(s => {
                const val = skills[s.id] ?? 0
                if (val === 0) return null
                return (
                  <div key={s.id} className={styles.skillRow}>
                    <span className={styles.skillLabel}>{s.label}</span>
                    <div className={styles.skillBarWrap}>
                      <div
                        className={`${styles.skillBar} ${val >= 75 ? styles.barAlto : val >= 50 ? styles.barMedio : styles.barBaixo}`}
                        style={{ width: (val * 10) + '%' }}
                      />
                    </div>
                    <span className={styles.skillVal}>{val}</span>
                  </div>
                )
              })}
            </div>
          </section>
          <div className={styles.divisor} />
        </>
      )}

      {/* Perfis de atuação */}
      {analise.perfil_ia && (
        <>
          <section className={styles.secao}>
            <h2 className={styles.secaoTitulo}>Análise de perfil</h2>
            <p className={styles.textoIA}>{analise.perfil_ia}</p>
            {analise.recomendacao_cargo && (
              <p className={styles.recCargo}>
                Cargo recomendado: <strong>{analise.recomendacao_cargo}</strong>
              </p>
            )}
            <div className={styles.perfisGrid}>
              {[
                ['perfil_campo','Campo','🏃'],
                ['perfil_atendimento','Atendimento','🎧'],
                ['perfil_execucao','Execução','⚙️'],
                ['perfil_lideranca','Liderança','👑'],
                ['perfil_prova_fogo','Prova de fogo','🔥'],
              ].map(([key, label, icon]) => analise[key] ? (
                <div key={key} className={styles.perfilCard}>
                  <span>{icon} {label}</span>
                  <span className={`${styles.perfilBadge} ${styles['badge_' + analise[key].replace(/ /g,'_')]}`}>
                    {analise[key]}
                  </span>
                </div>
              ) : null)}
            </div>
          </section>
          <div className={styles.divisor} />
        </>
      )}

      {/* DISC */}
      {disc && (
        <>
          <section className={styles.secao}>
            <h2 className={styles.secaoTitulo}>📊 Perfil DISC</h2>
            <div className={styles.testePerfil}>
              <span className={styles.testePerfilNome}>{disc.perfil_predominante}</span>
              {disc.perfil_secundario && (
                <span className={styles.testePerfilSec}>Secundário: {disc.perfil_secundario}</span>
              )}
            </div>
            {disc.descricao && <p className={styles.testeDesc}>{disc.descricao}</p>}
            <div className={styles.grid2}>
              {disc.pontos_fortes?.length > 0 && (
                <div>
                  <p className={styles.listaLabel}>Pontos fortes</p>
                  <ul className={styles.lista}>
                    {disc.pontos_fortes.map((p,i) => <li key={i}>{p}</li>)}
                  </ul>
                </div>
              )}
              {disc.pontos_atencao?.length > 0 && (
                <div>
                  <p className={styles.listaLabel}>Pontos de atenção</p>
                  <ul className={styles.lista}>
                    {disc.pontos_atencao.map((p,i) => <li key={i}>{p}</li>)}
                  </ul>
                </div>
              )}
            </div>
            {disc.recomendacao_gestao && (
              <div className={styles.recBox}>
                <span className={styles.recLabel}>Recomendação para gestão</span>
                <p>{disc.recomendacao_gestao}</p>
              </div>
            )}
          </section>
          <div className={styles.divisor} />
        </>
      )}

      {/* Eneagrama */}
      {eneagrama && (
        <>
          <section className={styles.secao}>
            <h2 className={styles.secaoTitulo}>🔮 Perfil Eneagrama</h2>
            <div className={styles.testePerfil}>
              <span className={styles.testePerfilNome}>{eneagrama.perfil_predominante}</span>
              {eneagrama.asa && (
                <span className={styles.testePerfilSec}>Asa: {eneagrama.asa}</span>
              )}
            </div>
            {eneagrama.descricao && <p className={styles.testeDesc}>{eneagrama.descricao}</p>}
            <div className={styles.grid2}>
              {eneagrama.pontos_fortes?.length > 0 && (
                <div>
                  <p className={styles.listaLabel}>Pontos fortes</p>
                  <ul className={styles.lista}>
                    {eneagrama.pontos_fortes.map((p,i) => <li key={i}>{p}</li>)}
                  </ul>
                </div>
              )}
              {eneagrama.pontos_atencao?.length > 0 && (
                <div>
                  <p className={styles.listaLabel}>Pontos de atenção</p>
                  <ul className={styles.lista}>
                    {eneagrama.pontos_atencao.map((p,i) => <li key={i}>{p}</li>)}
                  </ul>
                </div>
              )}
            </div>
            {eneagrama.motivacao_central && (
              <div className={styles.grid2}>
                <div className={styles.recBox}>
                  <span className={styles.recLabel}>Motivação central</span>
                  <p>{eneagrama.motivacao_central}</p>
                </div>
                <div className={styles.recBox}>
                  <span className={styles.recLabel}>Medo central</span>
                  <p>{eneagrama.medo_central}</p>
                </div>
              </div>
            )}
            {eneagrama.recomendacao_gestao && (
              <div className={styles.recBox}>
                <span className={styles.recLabel}>Recomendação para gestão</span>
                <p>{eneagrama.recomendacao_gestao}</p>
              </div>
            )}
          </section>
          <div className={styles.divisor} />
        </>
      )}

      {/* Anotações comportamentais */}
      {anotacoes.length > 0 && (
        <>
          <section className={styles.secao}>
            <h2 className={styles.secaoTitulo}>Observações comportamentais</h2>
            {anotacoes.map((a, i) => (
              <div key={i} className={styles.anotacao}>
                <div className={styles.anotacaoHeader}>
                  <strong>{a.autor}</strong>
                  <span>{new Date(a.data).toLocaleDateString('pt-BR')}</span>
                </div>
                <p>{a.texto}</p>
              </div>
            ))}
          </section>
          <div className={styles.divisor} />
        </>
      )}

      {/* Avaliações */}
      {avaliacoes.length > 0 && (
        <>
          <section className={styles.secao}>
            <h2 className={styles.secaoTitulo}>Avaliações e elogios</h2>
            {avaliacoes.map(a => (
              <div key={a.id} className={`${styles.avaliacao} ${styles['aval_' + a.tipo]}`}>
                <div className={styles.avaliacaoHeader}>
                  <strong>{a.autor?.nome || '—'}</strong>
                  <span className={styles.avaliacaoTipo}>{a.tipo}</span>
                  <span>{new Date(a.created_at).toLocaleDateString('pt-BR')}</span>
                </div>
                <p>{a.texto}</p>
              </div>
            ))}
          </section>
          <div className={styles.divisor} />
        </>
      )}

      {/* PDI */}
      {colab.pdi && (
        <section className={styles.secao}>
          <h2 className={styles.secaoTitulo}>PDI — Plano de desenvolvimento</h2>
          <p className={styles.pdiTexto}>{colab.pdi}</p>
        </section>
      )}

      {/* Rodapé */}
      <footer className={styles.footer}>
        <p>Soma People · Documento confidencial · {new Date().toLocaleDateString('pt-BR')}</p>
      </footer>
    </div>
  )
}

function Campo({ label, valor }) {
  if (!valor) return null
  return (
    <div className={styles.campo}>
      <span className={styles.campoLabel}>{label}</span>
      <span className={styles.campoValor}>{valor}</span>
    </div>
  )
}