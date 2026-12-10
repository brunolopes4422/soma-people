import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import styles from './RespostasTestes.module.css'

/**
 * Mostra, de forma expansível, as respostas dos testes (DISC / Eneagrama)
 * que um candidato respondeu — pergunta + resposta marcada + resultado.
 *
 * Props:
 *  - candidatoId: id do candidato
 *  - analiseJson: analise_json (para exibir o resultado de cada teste)
 */
export default function RespostasTestes({ candidatoId, analiseJson }) {
  const [aberto, setAberto]     = useState(false)
  const [carregando, setCarreg] = useState(false)
  const [testes, setTestes]     = useState(null) // [{ titulo, resultado, itens:[{texto, resposta}] }]

  async function toggle() {
    if (aberto) { setAberto(false); return }
    setAberto(true)
    if (testes) return // já carregou antes

    // Fonte 1: respostas salvas direto no analise_json (Trabalhe Conosco, formato novo)
    if (Array.isArray(analiseJson?.respostas_testes) && analiseJson.respostas_testes.length > 0) {
      const montado = analiseJson.respostas_testes.map(t => ({
        titulo: t.titulo || 'Teste',
        resultado: resultadoDoTeste(t.titulo, analiseJson),
        itens: (t.itens || [])
          .map(it => ({ ordem: it.ordem ?? 999, texto: it.texto || 'Pergunta', resposta: it.resposta || '—' }))
          .sort((a, b) => a.ordem - b.ordem),
      })).filter(t => t.itens.length > 0)
      setTestes(montado)
      return
    }

    // Fonte 2: respostas em formulario_respostas (link individual / colaborador)
    setCarreg(true)
    try {
      // 1) convites do candidato
      const { data: convites } = await supabase
        .from('formulario_convites').select('id, formulario_id')
        .eq('candidato_id', candidatoId)
      if (!convites?.length) { setTestes([]); setCarreg(false); return }

      const conviteIds = convites.map(c => c.id)
      const formIds = [...new Set(convites.map(c => c.formulario_id))]

      // 2) respostas, perguntas e títulos dos formulários (em paralelo)
      const [{ data: respostas }, { data: perguntas }, { data: forms }] = await Promise.all([
        supabase.from('formulario_respostas')
          .select('formulario_id, pergunta_id, resposta_opcao, resposta_texto, created_at')
          .in('convite_id', conviteIds),
        supabase.from('formulario_perguntas')
          .select('id, formulario_id, texto, ordem')
          .in('formulario_id', formIds),
        supabase.from('formularios')
          .select('id, titulo')
          .in('id', formIds),
      ])

      // 3) mapa de perguntas por id
      const mapaPergunta = {}
      ;(perguntas || []).forEach(p => { mapaPergunta[p.id] = p })

      // 4) agrupa respostas por formulário
      const porForm = {}
      ;(respostas || []).forEach(r => {
        if (!porForm[r.formulario_id]) porForm[r.formulario_id] = []
        porForm[r.formulario_id].push(r)
      })

      // 5) monta a estrutura final
      const montado = formIds.map(fid => {
        const form = (forms || []).find(f => f.id === fid)
        const titulo = form?.titulo || 'Teste'
        const itens = (porForm[fid] || [])
          .map(r => ({
            ordem: mapaPergunta[r.pergunta_id]?.ordem ?? 999,
            texto: mapaPergunta[r.pergunta_id]?.texto || 'Pergunta',
            resposta: r.resposta_opcao || r.resposta_texto || '—',
          }))
          .sort((a, b) => a.ordem - b.ordem)
        return { titulo, resultado: resultadoDoTeste(titulo, analiseJson), itens }
      }).filter(t => t.itens.length > 0)

      setTestes(montado)
    } catch (e) {
      setTestes([])
    }
    setCarreg(false)
  }

  return (
    <div className={styles.wrap}>
      <button className={styles.botao} onClick={toggle}>
        {aberto ? '▲ Ocultar respostas dos testes' : '▼ Ver respostas dos testes'}
      </button>

      {aberto && (
        <div className={styles.conteudo}>
          {carregando && <p className={styles.estado}>Carregando respostas...</p>}
          {!carregando && testes?.length === 0 && <p className={styles.estado}>Nenhuma resposta de teste encontrada.</p>}
          {!carregando && testes?.map((t, i) => (
            <div key={i} className={styles.teste}>
              <div className={styles.testeHeader}>
                <span className={styles.testeTitulo}>{t.titulo}</span>
                {t.resultado && <span className={styles.testeResultado}>{t.resultado}</span>}
              </div>
              <ol className={styles.lista}>
                {t.itens.map((item, j) => (
                  <li key={j} className={styles.item}>
                    <span className={styles.pergunta}>{item.texto}</span>
                    <span className={styles.resposta}>{item.resposta}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Extrai o resultado (perfil) de cada teste a partir do analise_json
function resultadoDoTeste(titulo, analise) {
  if (!analise) return null
  const t = (titulo || '').toLowerCase()
  if (t.includes('disc')) {
    const pct = analise.disc_pct
    if (pct?.predominante) {
      return `Resultado: ${pct.predominante}${pct.secundario ? '/' + pct.secundario : ''}` +
             ` (D${pct.D} I${pct.I} S${pct.S} C${pct.C})`
    }
    if (analise.disc?.perfil_predominante) return `Resultado: ${analise.disc.perfil_predominante}`
  }
  if (t.includes('eneagrama') || t.includes('eneagram')) {
    if (analise.eneagrama?.perfil_predominante) return `Resultado: ${analise.eneagrama.perfil_predominante}`
  }
  return null
}
