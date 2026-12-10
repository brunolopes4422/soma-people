import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import styles from './PDFColaborador.module.css'

export default function PDFFormulario() {
  const { conviteId } = useParams()
  const [dados, setDados]   = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => { carregar() }, [conviteId])

  useEffect(() => {
    if (!loading && dados) setTimeout(() => window.print(), 800)
  }, [loading, dados])

  async function carregar() {
    const { data: conv } = await supabase
      .from('formulario_convites')
      .select('*, formulario:formularios(*), colaborador:colaboradores(nome, cargo, departamento)')
      .eq('id', conviteId).single()

    const { data: respostas } = await supabase
      .from('formulario_respostas')
      .select('*, pergunta:formulario_perguntas(texto, ordem)')
      .eq('convite_id', conviteId)
      .order('pergunta(ordem)')

    setDados({ conv, respostas: respostas ?? [] })
    setLoading(false)
  }

  if (loading) return <div className={styles.loading}>Preparando documento...</div>
  if (!dados?.conv) return <div className={styles.loading}>Resultado não encontrado.</div>

  const { conv, respostas } = dados
  const analise = conv.resultado_ia
  const isDisc  = conv.formulario?.titulo?.toLowerCase().includes('disc')
  const pessoa  = conv.colaborador?.nome || conv.nome_destinatario

  return (
    <div className={styles.doc}>

      {/* Header */}
      <header className={styles.header}>
        <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
        <div className={styles.headerInfo}>
          <h1 className={styles.nome}>{conv.formulario?.titulo}</h1>
          <p className={styles.cargo}>{pessoa}</p>
          {conv.colaborador && (
            <p className={styles.cargo}>
              {conv.colaborador.cargo} {conv.colaborador.departamento && `· ${conv.colaborador.departamento}`}
            </p>
          )}
          <div className={styles.tags}>
            <span className={styles.tag}>
              Respondido em {new Date(conv.respondido_em).toLocaleDateString('pt-BR', { day:'2-digit', month:'long', year:'numeric' })}
            </span>
          </div>
        </div>
        <div className={styles.headerData}>
          <p>Gerado em</p>
          <p>{new Date().toLocaleDateString('pt-BR', { day:'2-digit', month:'long', year:'numeric' })}</p>
        </div>
      </header>

      <div className={styles.divisor} />

      {/* Resultado IA */}
      {analise && (
        <>
          <section className={styles.secao}>
            <h2 className={styles.secaoTitulo}>
              {isDisc ? '📊 Perfil DISC' : '🔮 Perfil Eneagrama'}
            </h2>

            <div className={styles.testePerfil}>
              <span className={styles.testePerfilNome}>{analise.perfil_predominante}</span>
              {analise.perfil_secundario && (
                <span className={styles.testePerfilSec}>Secundário: {analise.perfil_secundario}</span>
              )}
              {analise.asa && (
                <span className={styles.testePerfilSec}>Asa: {analise.asa}</span>
              )}
            </div>

            {analise.descricao && (
              <p className={styles.testeDesc}>{analise.descricao}</p>
            )}

            <div className={styles.grid2}>
              {analise.pontos_fortes?.length > 0 && (
                <div>
                  <p className={styles.listaLabel}>Pontos fortes</p>
                  <ul className={styles.lista}>
                    {analise.pontos_fortes.map((p,i) => <li key={i}>{p}</li>)}
                  </ul>
                </div>
              )}
              {analise.pontos_atencao?.length > 0 && (
                <div>
                  <p className={styles.listaLabel}>Pontos de atenção</p>
                  <ul className={styles.lista}>
                    {analise.pontos_atencao.map((p,i) => <li key={i}>{p}</li>)}
                  </ul>
                </div>
              )}
            </div>

            {isDisc && (
              <div className={styles.grid2}>
                {analise.estilo_comunicacao && (
                  <div className={styles.recBox}>
                    <span className={styles.recLabel}>Estilo de comunicação</span>
                    <p>{analise.estilo_comunicacao}</p>
                  </div>
                )}
                {analise.estilo_lideranca && (
                  <div className={styles.recBox}>
                    <span className={styles.recLabel}>Estilo de liderança</span>
                    <p>{analise.estilo_lideranca}</p>
                  </div>
                )}
              </div>
            )}

            {!isDisc && (
              <div className={styles.grid2}>
                {analise.motivacao_central && (
                  <div className={styles.recBox}>
                    <span className={styles.recLabel}>Motivação central</span>
                    <p>{analise.motivacao_central}</p>
                  </div>
                )}
                {analise.medo_central && (
                  <div className={styles.recBox}>
                    <span className={styles.recLabel}>Medo central</span>
                    <p>{analise.medo_central}</p>
                  </div>
                )}
              </div>
            )}

            {analise.recomendacao_gestao && (
              <div className={styles.recBox}>
                <span className={styles.recLabel}>Recomendação para gestão</span>
                <p>{analise.recomendacao_gestao}</p>
              </div>
            )}

            {analise.compatibilidade_cargo && (
              <div className={styles.recBox}>
                <span className={styles.recLabel}>Compatibilidade com cargo</span>
                <p>{analise.compatibilidade_cargo}</p>
              </div>
            )}
          </section>

          <div className={styles.divisor} />
        </>
      )}

      {/* Respostas */}
      <section className={styles.secao}>
        <h2 className={styles.secaoTitulo}>Respostas ({respostas.length})</h2>
        <div className={styles.respostasList}>
          {respostas.map((r, i) => (
            <div key={r.id} className={styles.respostaItem}>
              <p className={styles.respostaPergunta}>
                <span className={styles.respostaNum}>{i + 1}</span>
                {r.pergunta?.texto}
              </p>
              <p className={styles.respostaResposta}>
                {r.resposta_opcao || r.resposta_texto || r.resposta_numero || '—'}
              </p>
            </div>
          ))}
        </div>
      </section>

      <footer className={styles.footer}>
        <p>Soma People · Documento confidencial · {new Date().toLocaleDateString('pt-BR')}</p>
      </footer>
    </div>
  )
}