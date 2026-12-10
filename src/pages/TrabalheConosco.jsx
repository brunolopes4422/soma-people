import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { analisarCandidato, analisarRespostasFormulario } from '../lib/iaService'
import { calcularDISC } from '../lib/discService'

// Lista fixa de funções/vagas disponíveis para o candidato escolher
const FUNCOES_VAGA = [
  'Fiscal',
  'Contábil',
  'Departamento Pessoal',
  'Societário/Legalização',
  'Comercial',
  'Atendimento/Recepção',
  'Financeiro',
  'Sucesso do Cliente',
  'BPO Financeiro',
  'Tecnologia',
  'Gestão/Liderança',
  'Jovem Aprendiz',
  'Serviços Gerais',
  'Outra / Não sei ainda',
]
import styles from './TrabalheConosco.module.css'

const ETAPAS = ['Dados', 'LGPD', 'Entrevista', 'DISC', 'Eneagrama', 'Currículo']

const PERGUNTAS_ENTREVISTA = [
  {
    id: 'motivacao',
    label: 'O que despertou seu interesse em fazer parte da Soma Prime?',
    ajuda: 'Conte o que chamou sua atenção na empresa, na cultura, nos valores, na oportunidade ou no propósito da Soma Prime. Queremos entender por que você deseja fazer parte do nosso time.',
    placeholder: 'O que me atraiu na Soma Prime foi...',
    obrigatoria: true,
  },
  {
    id: 'objetivo',
    label: 'Qual é o seu maior objetivo profissional para os próximos anos?',
    ajuda: 'Compartilhe onde você deseja chegar em sua carreira, quais conquistas busca alcançar e o que está fazendo hoje para se aproximar desse objetivo. Não se preocupe em dar uma resposta perfeita; queremos entender suas aspirações e seu desejo de crescimento.',
    placeholder: 'Nos próximos anos, meu objetivo é...',
    obrigatoria: true,
  },
  {
    id: 'ambiente',
    label: 'Conte uma situação em que você superou um desafio importante no trabalho.',
    ajuda: 'Descreva brevemente o contexto, o desafio enfrentado, as ações que você tomou e o resultado alcançado. Valorize situações reais e sua participação na solução.',
    placeholder: 'Um desafio importante que enfrentei foi...',
    obrigatoria: true,
  },
  {
    id: 'pontos_fortes',
    label: 'Quais atividades você executa com mais facilidade e confiança?',
    ajuda: 'Fale sobre tarefas, responsabilidades ou competências nas quais você acredita ter mais domínio e que costuma desempenhar com bons resultados.',
    placeholder: 'Tenho mais facilidade e confiança em...',
    obrigatoria: true,
  },
  {
    id: 'dificuldades',
    label: 'O que você está buscando desenvolver profissionalmente neste momento?',
    ajuda: 'Compartilhe uma habilidade, competência ou conhecimento que deseja aprimorar e explique por que considera esse desenvolvimento importante para sua carreira.',
    placeholder: 'No momento, quero desenvolver...',
    obrigatoria: true,
  },
  {
    id: 'diferencial',
    label: 'Se conversássemos com seu último gestor ou colega de trabalho, qual seria seu maior diferencial?',
    ajuda: 'Pense em características, comportamentos ou contribuições pelas quais você costuma ser reconhecido(a) no ambiente profissional. Seja sincero(a) e utilize exemplos, se desejar.',
    placeholder: 'Meu maior diferencial seria...',
    obrigatoria: true,
  },
]

function sanitizarNomeArquivo(nome) {
  return nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_')
}

export default function TrabalheConosco() {
  const [etapa, setEtapa] = useState(0)
  const [pergAtual, setPergAtual] = useState(0)
  const [dados, setDados] = useState({ nome: '', email: '', telefone: '', linkedin: '', area_pretendida: '' })
  const [lgpdAceito, setLgpdAceito] = useState(false)
  const [respostas, setRespostas] = useState({})
  const [respostasDisc, setRespostasDisc] = useState({})
  const [respostasEnea, setRespostasEnea] = useState({})
  const [arquivo, setArquivo] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState('')
  const [perguntasDisc, setPerguntasDisc] = useState([])
  const [perguntasEnea, setPerguntasEnea] = useState([])
  const [formularioDisc, setFormularioDisc] = useState(null)
  const [formularioEnea, setFormularioEnea] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [introDisc, setIntroDisc] = useState(true)
  const [introEnea, setIntroEnea] = useState(true)

  useEffect(() => { carregarFormularios() }, [])

  async function carregarFormularios() {
    setCarregando(true)
    const { data: forms } = await supabase
      .from('formularios').select('id, titulo, tipo').eq('ativo', true)
    const disc = forms?.find(f => f.titulo.toLowerCase().includes('disc'))
    const enea = forms?.find(f => f.titulo.toLowerCase().includes('eneagrama'))
    if (disc) {
      setFormularioDisc(disc)
      const { data: p } = await supabase.from('formulario_perguntas')
        .select('*').eq('formulario_id', disc.id).order('ordem')
      setPerguntasDisc(p ?? [])
    }
    if (enea) {
      setFormularioEnea(enea)
      const { data: p } = await supabase.from('formulario_perguntas')
        .select('*').eq('formulario_id', enea.id).order('ordem')
      setPerguntasEnea(p ?? [])
    }
    setCarregando(false)
  }

  function atualizarDado(campo, valor) { setDados(d => ({ ...d, [campo]: valor })) }

  function avancar() {
    setErro('')

    // Etapa 0 — Dados pessoais
    if (etapa === 0) {
      if (!dados.nome.trim() || !dados.email.trim() || !dados.telefone.trim() || !dados.area_pretendida) {
        setErro('Nome, email e telefone são obrigatórios.'); return
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) {
        setErro('Email inválido.'); return
      }
      setEtapa(1); setPergAtual(0); return
    }

    // Etapa 1 — LGPD
    if (etapa === 1) {
      if (!lgpdAceito) { setErro('Você precisa aceitar os termos para continuar.'); return }
      setEtapa(2); setPergAtual(0); return
    }

    // Etapa 2 — Entrevista
    if (etapa === 2) {
      const p = PERGUNTAS_ENTREVISTA[pergAtual]
      if (p.obrigatoria && !respostas[p.id]?.trim()) {
        setErro('Esta pergunta é obrigatória.'); return
      }
      if (pergAtual < PERGUNTAS_ENTREVISTA.length - 1) {
        setPergAtual(i => i + 1); return
      }
      setEtapa(3); setPergAtual(0); setIntroDisc(true); return
    }

    // Etapa 3 — DISC
    if (etapa === 3) {
      if (introDisc) { setIntroDisc(false); return }
      const p = perguntasDisc[pergAtual]
      if (p?.obrigatoria && !respostasDisc[p.id]) {
        setErro('Por favor selecione uma opção.'); return
      }
      if (pergAtual < perguntasDisc.length - 1) {
        setPergAtual(i => i + 1); return
      }
      setEtapa(4); setPergAtual(0); setIntroEnea(true); return
    }

    // Etapa 4 — Eneagrama
    if (etapa === 4) {
      if (introEnea) { setIntroEnea(false); return }
      const p = perguntasEnea[pergAtual]
      if (p?.obrigatoria && !respostasEnea[p.id]) {
        setErro('Por favor selecione uma opção.'); return
      }
      if (pergAtual < perguntasEnea.length - 1) {
        setPergAtual(i => i + 1); return
      }
      setEtapa(5); setPergAtual(0); return
    }
  }

  function voltar() {
    setErro('')
    if (etapa === 2 && pergAtual > 0) { setPergAtual(i => i - 1); return }
    if (etapa === 3 && !introDisc && pergAtual > 0) { setPergAtual(i => i - 1); return }
    if (etapa === 3 && !introDisc && pergAtual === 0) { setIntroDisc(true); return }
    if (etapa === 4 && !introEnea && pergAtual > 0) { setPergAtual(i => i - 1); return }
    if (etapa === 4 && !introEnea && pergAtual === 0) { setIntroEnea(true); return }
    if (etapa > 0) { setEtapa(e => e - 1); setPergAtual(0) }
  }

  async function enviar() {
    setEnviando(true); setErro('')
    try {
      let curriculo_url = null
      if (arquivo) {
        const nomeSanitizado = `${Date.now()}_${sanitizarNomeArquivo(arquivo.name)}`
        const { error: uploadError } = await supabase.storage.from('curriculos').upload(nomeSanitizado, arquivo)
        if (uploadError) throw uploadError
        curriculo_url = nomeSanitizado
      }

      let analise = {}
      try {
        let pdfBase64 = null
        if (arquivo) {
          pdfBase64 = await new Promise(resolve => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result.split(',')[1])
            reader.readAsDataURL(arquivo)
          })
        }
        const resultado = await analisarCandidato({ curriculo: '', pdfBase64, respostas })
        analise = resultado
      } catch { }

      let discResultado = null
      if (formularioDisc && perguntasDisc.length > 0) {
        try {
          const respostasFormatadas = perguntasDisc.map(p => ({
            id: p.id, pergunta_id: p.id,
            resposta_opcao: respostasDisc[p.id] || null,
            resposta_texto: respostasDisc[p.id] || null,
          }))
          discResultado = await analisarRespostasFormulario(
            formularioDisc, perguntasDisc, respostasFormatadas, { nome: dados.nome, cargo: '' }
          )
        } catch { }
      }

      let eneaResultado = null
      if (formularioEnea && perguntasEnea.length > 0) {
        try {
          const respostasFormatadas = perguntasEnea.map(p => ({
            id: p.id, pergunta_id: p.id,
            resposta_opcao: respostasEnea[p.id] || null,
            resposta_texto: respostasEnea[p.id] || null,
          }))
          eneaResultado = await analisarRespostasFormulario(
            formularioEnea, perguntasEnea, respostasFormatadas, { nome: dados.nome, cargo: '' }
          )
        } catch { }
      }

      // Cálculo objetivo do DISC a partir das respostas (D/I/S/C em %)
      const disc_pct = calcularDISC(respostasDisc)

      // Monta as respostas cruas dos testes (pergunta + opção marcada) para o RH consultar depois
      const respostasTestes = []
      if (formularioDisc && perguntasDisc.length > 0) {
        respostasTestes.push({
          titulo: formularioDisc.titulo || 'Teste DISC',
          itens: perguntasDisc.map(p => ({
            texto: p.texto, ordem: p.ordem ?? 0,
            resposta: respostasDisc[p.id] || '—',
          })),
        })
      }
      if (formularioEnea && perguntasEnea.length > 0) {
        respostasTestes.push({
          titulo: formularioEnea.titulo || 'Teste de Eneagrama',
          itens: perguntasEnea.map(p => ({
            texto: p.texto, ordem: p.ordem ?? 0,
            resposta: respostasEnea[p.id] || '—',
          })),
        })
      }

      await supabase.from('candidatos').insert({
        nome: dados.nome, email: dados.email, telefone: dados.telefone,
        linkedin: dados.linkedin || null, curriculo_url,
        respostas_json: respostas,
        analise_json: {
          ...analise,
          disc: discResultado,
          disc_pct,
          eneagrama: eneaResultado,
          setor_pretendido: dados.area_pretendida || null,
          respostas_testes: respostasTestes,
        },
        nivel: analise.nivel || null,
        area_indicada: analise.area_indicada || null,
        status: 'novo',
      })
      setEnviado(true)
    } catch (e) {
      if (e.message?.includes('fetch') || e.message?.includes('network')) {
        setErro('Erro de conexão. Verifique sua internet e tente novamente.')
      } else {
        setErro('Erro ao enviar: ' + e.message)
      }
    }
    setEnviando(false)
  }

  if (carregando) return (
    <div className={styles.page}>
      <div className={styles.container}>
        <p style={{ textAlign: 'center', color: '#8C8680', paddingTop: '4rem' }}>Carregando...</p>
      </div>
    </div>
  )

  if (enviado) return <Sucesso nome={dados.nome} />

  const pergEntrevista = PERGUNTAS_ENTREVISTA[pergAtual]
  const pergDisc = perguntasDisc[pergAtual]
  const pergEnea = perguntasEnea[pergAtual]
  const totalPergs = etapa === 2 ? PERGUNTAS_ENTREVISTA.length
    : etapa === 3 ? perguntasDisc.length
      : etapa === 4 ? perguntasEnea.length : 0

  const textoBtnAvancar = () => {
    if (etapa === 3 && introDisc) return 'Começar DISC →'
    if (etapa === 4 && introEnea) return 'Começar Eneagrama →'
    if ([2, 3, 4].includes(etapa) && pergAtual < totalPergs - 1) return 'Próxima →'
    if (etapa < 5) return 'Continuar →'
    return null
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.header}>
          <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
          <h1 className={styles.titulo}>Faça Parte do Time Soma Prime</h1>
          <p className={styles.subtitulo}>
            Mais do que preencher uma vaga, buscamos pessoas que desejam crescer, evoluir e fazer a diferença.
          </p>
          {etapa === 0 && (
            <div className={styles.headerMensagem}>
              <p>Antes de começar, reserve alguns minutos para preencher seu cadastro e responder às avaliações com atenção e sinceridade.</p>
              <p>Não existem respostas certas ou erradas — queremos conhecer quem você realmente é, sua história, seus talentos e seu potencial.</p>
              <p className={styles.headerCta}>Vamos nessa? 🚀</p>
            </div>
          )}
        </div>

        <div className={styles.stepsSimples}>
          {ETAPAS.map((_, i) => (
            <div key={i} className={`${styles.stepSimples} ${i === etapa ? styles.stepSimplesAtivo : ''} ${i < etapa ? styles.stepSimplesConcluido : ''}`}>
              <div className={styles.stepSimplesPonto}>{i < etapa ? '✓' : i + 1}</div>
            </div>
          ))}
          <div className={styles.stepProgresso} style={{ width: `${(etapa / (ETAPAS.length - 1)) * 100}%` }} />
        </div>
        <p className={styles.stepNome}>{ETAPAS[etapa]}</p>

        {etapa === 3 && !introDisc && (
          <div className={styles.progressoWrap}>
            <span className={styles.progressoTexto}>DISC — Pergunta {pergAtual + 1} de {perguntasDisc.length}</span>
            <div className={styles.progressoBar}>
              <div className={styles.progressoFill} style={{ width: `${((pergAtual + 1) / perguntasDisc.length) * 100}%` }} />
            </div>
          </div>
        )}
        {etapa === 4 && !introEnea && (
          <div className={styles.progressoWrap}>
            <span className={styles.progressoTexto}>Eneagrama — Pergunta {pergAtual + 1} de {perguntasEnea.length}</span>
            <div className={styles.progressoBar}>
              <div className={styles.progressoFill} style={{ width: `${((pergAtual + 1) / perguntasEnea.length) * 100}%` }} />
            </div>
          </div>
        )}
        {etapa === 2 && (
          <div className={styles.progressoWrap}>
            <span className={styles.progressoTexto}>Entrevista — Pergunta {pergAtual + 1} de {PERGUNTAS_ENTREVISTA.length}</span>
            <div className={styles.progressoBar}>
              <div className={styles.progressoFill} style={{ width: `${((pergAtual + 1) / PERGUNTAS_ENTREVISTA.length) * 100}%` }} />
            </div>
          </div>
        )}

        <div className={styles.card}>

          {/* ETAPA 0 */}
          {etapa === 0 && (
            <div className={styles.etapaConteudo}>
              <h2 className={styles.etapaTitulo}>Seus dados</h2>
              <p className={styles.etapaDesc}>Precisamos de algumas informações básicas.</p>
              <div className={styles.campos}>
                <Campo label="Nome completo *" valor={dados.nome} onChange={v => atualizarDado('nome', v)} placeholder="Seu nome completo" inputMode="text" autoComplete="name" autoFocus />
                <Campo label="Email *" type="email" valor={dados.email} onChange={v => atualizarDado('email', v)} placeholder="seu@email.com" inputMode="email" autoComplete="email" />
                <Campo label="Telefone / WhatsApp *" valor={dados.telefone}
                  onChange={v => {
                    const n = v.replace(/\D/g, '').slice(0, 11)
                    const m = n.length <= 10
                      ? n.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
                      : n.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3')
                    atualizarDado('telefone', m)
                  }}
                  placeholder="(00) 99999-9999" inputMode="tel" autoComplete="tel" maxLength={15} />
                <Campo label="LinkedIn (opcional)" valor={dados.linkedin} onChange={v => atualizarDado('linkedin', v)} placeholder="linkedin.com/in/seuperfil" inputMode="url" />
                <div className={styles.campo}>
                  <label>Para qual área você quer trabalhar? *</label>
                  <select value={dados.area_pretendida} onChange={e => atualizarDado('area_pretendida', e.target.value)}>
                    <option value="">Selecione a área desejada...</option>
                    {FUNCOES_VAGA.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* ETAPA 1 — LGPD */}
          {etapa === 1 && (
            <div className={styles.etapaConteudo}>
              <h2 className={styles.etapaTitulo}>🔒 Termo de consentimento</h2>
              <div className={styles.lgpdBox}>
                <p className={styles.lgpdTexto}>Em conformidade com a <strong>Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018)</strong>, a <strong>Soma Prime Contabilidade</strong> solicita seu consentimento para coletar e tratar os dados fornecidos neste formulário.</p>
                <p className={styles.lgpdTexto}><strong>Quais dados coletamos:</strong> Nome, email, telefone, LinkedIn, respostas da entrevista, perfil comportamental (DISC e Eneagrama) e currículo.</p>
                <p className={styles.lgpdTexto}><strong>Para qual finalidade:</strong> Exclusivamente para avaliação de perfil profissional e processo seletivo interno da Soma Prime Contabilidade.</p>
                <p className={styles.lgpdTexto}><strong>Por quanto tempo:</strong> Seus dados serão armazenados por até 2 anos ou até que você solicite a exclusão.</p>
                <p className={styles.lgpdTexto}><strong>Seus direitos:</strong> Você pode solicitar acesso, correção ou exclusão dos seus dados a qualquer momento pelo email <strong>rh@contasoma.com.br</strong>.</p>
                <p className={styles.lgpdTexto}>Seus dados não serão compartilhados com terceiros sem seu consentimento.</p>
              </div>
              <label className={styles.lgpdCheck}>
                <input type="checkbox" checked={lgpdAceito} onChange={e => setLgpdAceito(e.target.checked)} />
                <span>Li e concordo com o termo de consentimento para uso dos meus dados pessoais.</span>
              </label>
            </div>
          )}

          {/* ETAPA 2 — Entrevista */}
          {etapa === 2 && pergEntrevista && (
            <div className={styles.etapaConteudo}>
              {pergAtual === 0 && (
                <div className={styles.entrevistaIntro}>
                  <p>Antes de responder, reserve alguns minutos para refletir sobre sua trajetória profissional. Seja autêntico(a) e utilize exemplos reais sempre que possível.</p>
                </div>
              )}
              <p className={styles.perguntaNum}>
                Entrevista · Pergunta {pergAtual + 1}
                {pergEntrevista.obrigatoria && <span className={styles.obrigatorio}> *</span>}
              </p>
              <h2 className={styles.perguntaTexto}>{pergEntrevista.label}</h2>
              {pergEntrevista.ajuda && (
                <div className={styles.perguntaAjuda}>
                  <span className={styles.perguntaAjudaLabel}>Como responder</span>
                  <p className={styles.perguntaAjudaTexto}>{pergEntrevista.ajuda}</p>
                </div>
              )}
              <textarea className={styles.perguntaInput} rows={5}
                value={respostas[pergEntrevista.id] || ''}
                onChange={e => setRespostas(r => ({ ...r, [pergEntrevista.id]: e.target.value }))}
                placeholder={pergEntrevista.placeholder} autoFocus />
              <Bolinhas total={PERGUNTAS_ENTREVISTA.length} atual={pergAtual}
                respondidas={PERGUNTAS_ENTREVISTA.map(p => respostas[p.id] ? p.id : null).filter(Boolean)}
                perguntas={PERGUNTAS_ENTREVISTA.map(p => p.id)} />
            </div>
          )}

          {/* ETAPA 3 — Intro DISC ou Perguntas DISC */}
          {etapa === 3 && (
            introDisc ? (
              <div className={styles.etapaConteudo}>
                <h2 className={styles.etapaTitulo}>📊 Perfil DISC</h2>
                <p className={styles.introTexto}>
                  O teste de <strong>Perfil DISC</strong> é uma ferramenta de análise comportamental que ajuda a identificar como você tende a agir, se comunicar e responder aos desafios do dia a dia. Não existem respostas certas ou erradas; o objetivo é compreender melhor suas características naturais e seu estilo de trabalho.
                </p>
                <div className={styles.introDica}>
                  <p>💡 <strong>Importante:</strong> Responda com sinceridade, considerando como você realmente é no dia a dia, e não como gostaria de ser. Isso garantirá resultados mais precisos e úteis para o processo. 😊</p>
                </div>
              </div>
            ) : pergDisc ? (
              <div className={styles.etapaConteudo}>
                <p className={styles.perguntaNum}>DISC · Pergunta {pergAtual + 1}</p>
                <h2 className={styles.perguntaTexto}>{pergDisc.texto}</h2>
                <div className={styles.opcoes}>
                  {(Array.isArray(pergDisc.opcoes) ? pergDisc.opcoes : []).map((op, i) => (
                    <button key={op}
                      className={`${styles.opcao} ${respostasDisc[pergDisc.id] === op ? styles.opcaoSelecionada : ''}`}
                      onClick={() => { setRespostasDisc(r => ({ ...r, [pergDisc.id]: op })); setErro('') }}>
                      <span className={styles.opcaoLetra}>{String.fromCharCode(65 + i)}</span>
                      <span className={styles.opcaoTexto}>{op}</span>
                    </button>
                  ))}
                </div>
                <Bolinhas total={perguntasDisc.length} atual={pergAtual}
                  respondidas={perguntasDisc.map(p => respostasDisc[p.id] ? p.id : null).filter(Boolean)}
                  perguntas={perguntasDisc.map(p => p.id)} />
              </div>
            ) : null
          )}

          {/* ETAPA 4 — Intro Eneagrama ou Perguntas Eneagrama */}
          {etapa === 4 && (
            introEnea ? (
              <div className={styles.etapaConteudo}>
                <h2 className={styles.etapaTitulo}>🔮 Perfil Eneagrama</h2>
                <p className={styles.introTexto}>
                  O teste de <strong>Perfil Eneagrama</strong> é uma ferramenta de autoconhecimento que identifica padrões de comportamento, motivações e formas de perceber o mundo. Seu objetivo é proporcionar uma compreensão mais profunda sobre seus pontos fortes, oportunidades de desenvolvimento e a maneira como você se relaciona com as pessoas e situações.
                </p>
                <div className={styles.introDica}>
                  <p>💡 <strong>Importante:</strong> Responda com sinceridade, considerando como você realmente é no dia a dia, e não como gostaria de ser. Isso garantirá resultados mais precisos e úteis para o processo. 😊</p>
                </div>
              </div>
            ) : pergEnea ? (
              <div className={styles.etapaConteudo}>
                <p className={styles.perguntaNum}>Eneagrama · Pergunta {pergAtual + 1}</p>
                <h2 className={styles.perguntaTexto}>{pergEnea.texto}</h2>
                <div className={styles.opcoes}>
                  {(Array.isArray(pergEnea.opcoes) ? pergEnea.opcoes : []).map((op, i) => (
                    <button key={op}
                      className={`${styles.opcao} ${respostasEnea[pergEnea.id] === op ? styles.opcaoSelecionada : ''}`}
                      onClick={() => { setRespostasEnea(r => ({ ...r, [pergEnea.id]: op })); setErro('') }}>
                      <span className={styles.opcaoLetra}>{String.fromCharCode(65 + i)}</span>
                      <span className={styles.opcaoTexto}>{op}</span>
                    </button>
                  ))}
                </div>
                <Bolinhas total={perguntasEnea.length} atual={pergAtual}
                  respondidas={perguntasEnea.map(p => respostasEnea[p.id] ? p.id : null).filter(Boolean)}
                  perguntas={perguntasEnea.map(p => p.id)} />
              </div>
            ) : null
          )}

          {/* ETAPA 5 — Currículo */}
          {etapa === 5 && (
            <div className={styles.etapaConteudo}>
              <h2 className={styles.etapaTitulo}>Seu currículo</h2>
              <p className={styles.etapaDesc}>Envie em PDF. Não é obrigatório, mas aumenta suas chances!</p>
              <div className={styles.uploadArea}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type === 'application/pdf') setArquivo(f) }}>
                {arquivo ? (
                  <div className={styles.arquivoSelecionado}>
                    <span className={styles.arquivoIcon}>📄</span>
                    <span className={styles.arquivoNome}>{arquivo.name}</span>
                    <button className={styles.arquivoRemover} onClick={() => setArquivo(null)}>✕</button>
                  </div>
                ) : (
                  <>
                    <span className={styles.uploadIcon}>📎</span>
                    <p className={styles.uploadTexto}>Toque para selecionar o PDF</p>
                    <label className={styles.btnUpload}>
                      Selecionar PDF
                      <input type="file" accept=".pdf,application/pdf" hidden onChange={e => setArquivo(e.target.files[0])} />
                    </label>
                  </>
                )}
              </div>
              <div className={styles.resumo}>
                <p className={styles.resumoTitulo}>Resumo da candidatura</p>
                <div className={styles.resumoItens}>
                  {[
                    ['Nome', dados.nome], ['Email', dados.email], ['Telefone', dados.telefone],
                    ['Entrevista', `${Object.keys(respostas).length} de ${PERGUNTAS_ENTREVISTA.length}`],
                    ['DISC', `${Object.keys(respostasDisc).length} de ${perguntasDisc.length}`],
                    ['Eneagrama', `${Object.keys(respostasEnea).length} de ${perguntasEnea.length}`],
                    ['Currículo', arquivo ? '✓ Anexado' : 'Não enviado'],
                  ].map(([l, v]) => (
                    <div key={l} className={styles.resumoItem}>
                      <span className={styles.resumoLabel}>{l}</span>
                      <span className={styles.resumoValor}>{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {erro && <p className={styles.erro}>{erro}</p>}

          <div className={styles.navegacao}>
            {etapa > 0 ? (
              <button className={styles.btnVoltar} onClick={voltar}>← Voltar</button>
            ) : <div />}
            {etapa < 5 ? (
              <button className={styles.btnAvancar} onClick={avancar}>{textoBtnAvancar()}</button>
            ) : (
              <button className={styles.btnEnviar} onClick={enviar} disabled={enviando}>
                {enviando ? '⏳ Enviando...' : '✓ Enviar candidatura'}
              </button>
            )}
          </div>
        </div>

        <p className={styles.rodape}>Seus dados são tratados com sigilo conforme a LGPD.</p>
      </div>
    </div>
  )
}

function Bolinhas({ total, atual, respondidas, perguntas }) {
  return (
    <div className={styles.bolinhas}>
      {Array.from({ length: total }).map((_, i) => (
        <div key={i} className={`${styles.bolinha}
          ${i === atual ? styles.bolinhaAtual : ''}
          ${respondidas.includes(perguntas[i]) ? styles.bolinhaRespondida : ''}
        `} />
      ))}
    </div>
  )
}

function Sucesso({ nome }) {
  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.sucessoCard}>
          <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logoSucesso} />
          <div className={styles.sucessoIcon}>✓</div>
          <h2 className={styles.sucessoTitulo}>Candidatura enviada com sucesso!</h2>
          <p className={styles.sucessoTexto}>Recebemos sua candidatura com sucesso!</p>
          <p className={styles.sucessoTexto}>
            Nossa equipe realizará uma análise cuidadosa do seu perfil e, caso suas qualificações estejam alinhadas às oportunidades disponíveis, entraremos em contato por meio do telefone ou e-mail informado em seu cadastro.
          </p>
          <p className={styles.sucessoTexto}>Agradecemos seu interesse em fazer parte da equipe da Soma Prime Contabilidade.</p>
          <p className={styles.sucessoAssinatura}>RH | Soma Prime Contabilidade</p>
        </div>
      </div>
    </div>
  )
}

function Campo({ label, valor, onChange, type = 'text', placeholder, inputMode, autoComplete, maxLength, autoFocus }) {
  return (
    <div className={styles.campo}>
      <label className={styles.campoLabel}>{label}</label>
      <input type={type} value={valor} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} className={styles.campoInput}
        inputMode={inputMode} autoComplete={autoComplete}
        maxLength={maxLength} autoFocus={autoFocus} />
    </div>
  )
}