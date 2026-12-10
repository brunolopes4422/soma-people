import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { calcularDISC, montarRelatorioBase, DISC_INFO, calcularFit } from '../lib/discService'
import { refinarRelatorioDISC } from '../lib/iaService'
import styles from './RelatorioDISC.module.css'

// Rota sugerida: /relatorio-disc/:tipo/:id   (tipo = 'candidato' | 'colaborador')
export default function RelatorioDISC() {
  const { tipo, id } = useParams()
  const [params] = useSearchParams()
  const [pessoa, setPessoa] = useState(null)
  const [discPct, setDiscPct] = useState(null)
  const [base, setBase] = useState(null)
  const [refino, setRefino] = useState(null)
  const [loading, setLoading] = useState(true)
  const [gerandoIA, setGerandoIA] = useState(false)

  useEffect(() => { carregar() }, [tipo, id])

  async function carregar() {
    setLoading(true)
    const tabela = tipo === 'colaborador' ? 'colaboradores' : 'candidatos'
    const { data } = await supabase.from(tabela).select('*').eq('id', id).single()
    setPessoa(data)

    const analise = data?.analise_json || {}
    let disc = analise.disc_pct
    // se não houver disc_pct salvo, tenta recalcular das respostas do teste
    if ((!disc || disc.total === 0) && analise.disc_respostas) {
      disc = calcularDISC(analise.disc_respostas)
    }
    setDiscPct(disc || null)
    if (disc && disc.total > 0) {
      setBase(montarRelatorioBase(disc))
      // se já houver refino salvo, usa
      if (analise.disc_relatorio_ia) setRefino(analise.disc_relatorio_ia)
    }
    setLoading(false)
  }

  async function gerarRefino() {
    if (!discPct || !base) return
    setGerandoIA(true)
    try {
      const funcao = pessoa.cargo || pessoa.analise_json?.area_indicada || ''
      const resultado = await refinarRelatorioDISC(discPct, base, {
        nome: pessoa.nome, funcao, tipoPessoa: tipo,
      })
      setRefino(resultado)
      // salva no banco
      const tabela = tipo === 'colaborador' ? 'colaboradores' : 'candidatos'
      await supabase.from(tabela).update({
        analise_json: { ...(pessoa.analise_json || {}), disc_relatorio_ia: resultado }
      }).eq('id', id)
    } catch (e) { alert('Erro ao refinar: ' + e.message) }
    setGerandoIA(false)
  }

  if (loading) return <div className={styles.loading}>Carregando relatório...</div>
  if (!pessoa) return <div className={styles.loading}>Pessoa não encontrada.</div>
  if (!discPct || discPct.total === 0) return (
    <div className={styles.loading}>
      <p>Este perfil ainda não tem teste DISC respondido.</p>
    </div>
  )

  // Conteúdo: usa refino da IA se houver, senão o texto fixo do arquétipo
  const conteudo = refino || {
    headline: base.headline,
    descricao: base.descricao + '\n\n' + base.detalhe,
    drivers: { medo: base.medo, motivacao: base.motivacao, valoriza: base.valoriza },
    valor_organizacao: base.valor_org,
    diagnostico_desenvolvimento: base.desenvolver,
    fit_funcao: null,
  }

  const dataHoje = new Date().toLocaleDateString('pt-BR')

  return (
    <div className={styles.page}>
      {/* Barra de ações (não imprime) */}
      <div className={styles.toolbar}>
        <button className={styles.btnVoltar} onClick={() => window.close()}>✕ Fechar</button>
        <div className={styles.toolbarAcoes}>
          <button className={styles.btnRefino} onClick={gerarRefino} disabled={gerandoIA}>
            {gerandoIA ? '⏳ Refinando...' : refino ? '🔄 Reanalisar com IA' : '🤖 Refinar com IA (contábil)'}
          </button>
          <button className={styles.btnImprimir} onClick={() => window.print()}>🖨 Imprimir / PDF</button>
        </div>
      </div>

      <div className={styles.relatorio}>
        {/* Cabeçalho */}
        <div className={styles.header}>
          <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
          <h1 className={styles.tituloRel}>Relatório DISC</h1>
          <p className={styles.subtitulo}>
            <strong>{pessoa.nome}</strong>, este é o relatório do seu perfil comportamental,
            com base no teste respondido. Gerado em {dataHoje}.
          </p>
        </div>

        {/* Barras verticais grandes */}
        <div className={styles.barrasGrid}>
          {['D', 'I', 'S', 'C'].map(letra => (
            <div key={letra} className={styles.barraColuna}>
              <div className={styles.barraTrilho} style={{ background: hexToBg(DISC_INFO[letra].cor) }}>
                <div className={styles.barraPct}>{discPct[letra]}%</div>
                <div className={styles.barraFill} style={{ height: discPct[letra] + '%', background: DISC_INFO[letra].cor }} />
              </div>
              <span className={styles.barraLetra} style={{ color: DISC_INFO[letra].cor }}>{letra}</span>
            </div>
          ))}
        </div>

        {/* Classificação */}
        <h2 className={styles.classificacao}>{base.classificacao}</h2>
        <div className={styles.divisor} />

        {/* Headline + descrição */}
        <h3 className={styles.headline}>{conteudo.headline}</h3>
        {conteudo.descricao.split('\n\n').filter(Boolean).map((p, i) => (
          <p key={i} className={styles.paragrafo}>{p}</p>
        ))}

        {/* Drivers comportamentais */}
        <div className={styles.bloco}>
          <h4 className={styles.blocoTitulo}>DRIVERS COMPORTAMENTAIS</h4>
          <p className={styles.paragrafo}><strong>Maior medo:</strong> {conteudo.drivers.medo}</p>
          <p className={styles.paragrafo}><strong>Motivação principal:</strong> {conteudo.drivers.motivacao}</p>
          <p className={styles.paragrafo}><strong>O que valoriza:</strong> {conteudo.drivers.valoriza}</p>
        </div>

        {/* Valor para a organização */}
        <div className={styles.bloco}>
          <h4 className={styles.blocoTitulo}>VALOR PARA A ORGANIZAÇÃO</h4>
          <p className={styles.paragrafo}>{conteudo.valor_organizacao}</p>
        </div>

        {/* Fit com a função (se IA gerou) */}
        {conteudo.fit_funcao && (
          <div className={styles.bloco}>
            <h4 className={styles.blocoTitulo}>ADERÊNCIA À FUNÇÃO</h4>
            <p className={styles.paragrafo}>{conteudo.fit_funcao}</p>
          </div>
        )}

        {/* Diagnóstico de desenvolvimento */}
        <div className={styles.bloco}>
          <h4 className={styles.blocoTitulo}>DIAGNÓSTICO DE DESENVOLVIMENTO</h4>
          <p className={styles.paragrafo}>Para equilibrar seus pontos fortes com as demandas do dia a dia, vale desenvolver:</p>
          <ul className={styles.lista}>
            {conteudo.diagnostico_desenvolvimento.map((item, i) => (
              <li key={i} className={styles.listaItem}>{item}</li>
            ))}
          </ul>
        </div>

        <div className={styles.rodape}>
          <p>Soma Prime Contabilidade · Relatório comportamental confidencial</p>
          {!refino && <p className={styles.rodapeNota}>💡 Use "Refinar com IA" para uma análise personalizada ao contexto contábil.</p>}
        </div>
      </div>
    </div>
  )
}

function hexToBg(hex) {
  // versão clara da cor para o trilho da barra
  const map = {
    '#C03030': '#F7E4E4',
    '#B07D20': '#F5ECD9',
    '#1A7A4A': '#DEF0E6',
    '#2563EB': '#E2EBFC',
  }
  return map[hex] || '#F0F0F0'
}