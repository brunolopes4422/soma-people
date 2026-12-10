import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import styles from './ConfigIA.module.css'

// Modelos econômicos e estáveis recomendados (custo por milhão de tokens)
const MODELOS = [
  { id: 'openai/gpt-4o-mini',            nome: 'GPT-4o Mini',        provedor: 'OpenAI',    custoIn: 0.15, custoOut: 0.60, nota: 'Melhor custo-benefício geral. Ótimo para português.' },
  { id: 'google/gemini-flash-1.5',       nome: 'Gemini Flash 1.5',   provedor: 'Google',    custoIn: 0.075, custoOut: 0.30, nota: 'Muito barato e rápido. Bom para volume alto.' },
  { id: 'google/gemini-2.0-flash-001',   nome: 'Gemini 2.0 Flash',   provedor: 'Google',    custoIn: 0.10, custoOut: 0.40, nota: 'Versão mais nova do Flash, equilíbrio ótimo.' },
  { id: 'deepseek/deepseek-chat',        nome: 'DeepSeek V3',        provedor: 'DeepSeek',  custoIn: 0.014, custoOut: 0.28, nota: 'O mais econômico. Bom para tarefas em escala.' },
  { id: 'anthropic/claude-3.5-haiku',    nome: 'Claude 3.5 Haiku',   provedor: 'Anthropic', custoIn: 0.80, custoOut: 4.00, nota: 'Mais caro, porém muito bom em análises sutis.' },
  { id: 'meta-llama/llama-3.3-70b-instruct', nome: 'Llama 3.3 70B',  provedor: 'Meta',      custoIn: 0.13, custoOut: 0.40, nota: 'Similar ao que usávamos no Groq.' },
]

export default function ConfigIA() {
  const { perfil } = useAuth()
  const [modeloAtual, setModeloAtual] = useState('')
  const [selecionado, setSelecionado] = useState('')
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState('')
  const [testando, setTestando] = useState(false)
  const [resultadoTeste, setResultadoTeste] = useState(null)

  const ehSuperAdmin = perfil?.perfil === 'super_admin'

  useEffect(() => { carregar() }, [])

  async function carregar() {
    setLoading(true)
    const { data } = await supabase.from('config_sistema').select('valor').eq('chave', 'ia_modelo').single()
    const m = data?.valor || 'openai/gpt-4o-mini'
    setModeloAtual(m); setSelecionado(m)
    setLoading(false)
  }

  async function salvar() {
    setSalvando(true); setMsg('')
    const { error } = await supabase.from('config_sistema')
      .update({ valor: selecionado, atualizado_em: new Date().toISOString() })
      .eq('chave', 'ia_modelo')
    if (error) setMsg('Erro ao salvar: ' + error.message)
    else { setModeloAtual(selecionado); setMsg('✓ Modelo salvo! A mudança vale para novas análises (pode levar até 5 min pelo cache).') }
    setSalvando(false)
  }

  async function testarConexao() {
    setTestando(true); setResultadoTeste(null)
    try {
      const { data, error } = await supabase.functions.invoke('ia-proxy', {
        body: { system: '', user: 'Responda apenas: OK', max_tokens: 20, modelo: selecionado, origem: 'teste' },
      })
      if (error) {
        let msg = error.message
        try { const j = await error.context.json(); if (j?.erro) msg = j.erro } catch { /* padrão */ }
        throw new Error(msg)
      }
      setResultadoTeste({ ok: true, texto: String(data.texto).trim() })
    } catch (e) {
      setResultadoTeste({ ok: false, texto: e.message })
    }
    setTestando(false)
  }

  if (!ehSuperAdmin) {
    return <div className={styles.page}><p className={styles.semAcesso}>🔒 Apenas super administradores podem configurar a IA.</p></div>
  }
  if (loading) return <div className={styles.page}><p>Carregando...</p></div>

  const modeloSel = MODELOS.find(m => m.id === selecionado)

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Configuração da IA</h1>
        <p className={styles.subtitle}>Escolha o modelo usado nas análises, dossiês e busca inteligente. A chave da API fica protegida no servidor.</p>
      </div>

      <div className={styles.card}>
        <p className={styles.label}>Modelo ativo atualmente</p>
        <p className={styles.modeloAtivo}>{MODELOS.find(m => m.id === modeloAtual)?.nome || modeloAtual}</p>
      </div>

      <div className={styles.lista}>
        {MODELOS.map(m => (
          <div key={m.id}
            className={`${styles.modeloCard} ${selecionado === m.id ? styles.modeloAtivo_sel : ''}`}
            onClick={() => setSelecionado(m.id)}>
            <div className={styles.modeloTopo}>
              <div>
                <span className={styles.modeloNome}>{m.nome}</span>
                <span className={styles.modeloProvedor}>{m.provedor}</span>
              </div>
              {selecionado === m.id && <span className={styles.check}>✓</span>}
            </div>
            <p className={styles.modeloNota}>{m.nota}</p>
            <div className={styles.custos}>
              <span className={styles.custo}>Entrada: <strong>${m.custoIn}</strong>/M tokens</span>
              <span className={styles.custo}>Saída: <strong>${m.custoOut}</strong>/M tokens</span>
            </div>
          </div>
        ))}
      </div>

      {modeloSel && (
        <div className={styles.estimativa}>
          <p className={styles.estimativaTitulo}>💡 Estimativa de custo</p>
          <p className={styles.estimativaTexto}>
            Um dossiê usa ~2.000 tokens no total. Com o <strong>{modeloSel.nome}</strong>,
            cada dossiê custa aproximadamente <strong>${((modeloSel.custoIn * 1500 + modeloSel.custoOut * 500) / 1_000_000).toFixed(5)}</strong>.
            Ou seja, ~<strong>{Math.round(1 / ((modeloSel.custoIn * 1500 + modeloSel.custoOut * 500) / 1_000_000))}</strong> dossiês por US$ 1.
          </p>
        </div>
      )}

      <div className={styles.acoes}>
        <button className={styles.btnTestar} onClick={testarConexao} disabled={testando}>
          {testando ? 'Testando...' : '🔌 Testar conexão'}
        </button>
        <button className={styles.btnSalvar} onClick={salvar} disabled={salvando || selecionado === modeloAtual}>
          {salvando ? 'Salvando...' : 'Salvar modelo'}
        </button>
      </div>

      {resultadoTeste && (
        <div className={`${styles.teste} ${resultadoTeste.ok ? styles.testeOk : styles.testeErro}`}>
          {resultadoTeste.ok ? `✓ Conexão OK! Resposta: "${resultadoTeste.texto}"` : `✕ Falhou: ${resultadoTeste.texto}`}
        </div>
      )}
      {msg && <div className={styles.msg}>{msg}</div>}
    </div>
  )
}
