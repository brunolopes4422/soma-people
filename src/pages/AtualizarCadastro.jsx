import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import styles from './AtualizarCadastro.module.css'

export default function AtualizarCadastro() {
  const { token } = useParams()
  const [estado, setEstado] = useState('carregando') // carregando | valido | invalido | enviado
  const [colabNome, setColabNome] = useState('')
  const [lgpd, setLgpd] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [form, setForm] = useState({
    cpf: '', rg: '', ctps: '', pis: '',
    telefone: '', whatsapp: '', data_nascimento: '', estado_civil: '',
    cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '',
    emergencia_nome: '', emergencia_telefone: '', emergencia_parentesco: '',
    banco: '', agencia: '', conta: '', tipo_conta: '', pix: '',
    filhos: '',
    escolaridade: '', graduacao: '', cursos: '', idiomas: '',
    hobbies: '', objetivo_profissional: '', maior_sonho: '',
    fuma: '', bebe: '', atividade_fisica: '', religiao: '',
  })

  useEffect(() => { validar() }, [token])

  async function validar() {
    const { data } = await supabase
      .from('convites_cadastro')
      .select('id, usado, colaborador:colaboradores(nome)')
      .eq('token', token).eq('usado', false).single()
    if (data) {
      setColabNome(data.colaborador?.nome || '')
      setEstado('valido')
    } else {
      setEstado('invalido')
    }
  }

  function set(k, v) { setForm(f => ({ ...f, [k]: v })) }

  async function enviar() {
    if (!lgpd) { setErro('Você precisa aceitar o termo de consentimento.'); return }
    if (!form.cpf.trim()) { setErro('CPF é obrigatório.'); return }
    setEnviando(true); setErro('')
    try {
      const { data, error } = await supabase.rpc('aplicar_cadastro_colaborador', {
        p_token: token, p_dados: form,
      })
      if (error) throw error
      if (!data?.ok) throw new Error(data?.erro || 'Não foi possível enviar.')
      setEstado('enviado')
    } catch (e) {
      setErro('Erro ao enviar: ' + e.message)
    }
    setEnviando(false)
  }

  if (estado === 'carregando') return <Tela><p className={styles.info}>Carregando...</p></Tela>

  if (estado === 'invalido') return (
    <Tela>
      <div className={styles.aviso}>
        <span className={styles.avisoIcon}>🔒</span>
        <h2 className={styles.avisoTitulo}>Link inválido ou já utilizado</h2>
        <p className={styles.avisoTexto}>
          Este link de cadastro não é válido ou já foi usado. Cada link funciona apenas uma vez.
          Solicite um novo link ao setor de RH.
        </p>
      </div>
    </Tela>
  )

  if (estado === 'enviado') return (
    <Tela>
      <div className={styles.aviso}>
        <span className={styles.sucessoIcon}>✓</span>
        <h2 className={styles.avisoTitulo}>Cadastro enviado com sucesso!</h2>
        <p className={styles.avisoTexto}>
          Obrigado, {colabNome.split(' ')[0]}! Seus dados foram registrados com segurança.
          Você já pode fechar esta página.
        </p>
      </div>
    </Tela>
  )

  return (
    <Tela>
      <h1 className={styles.titulo}>Atualização de cadastro</h1>
      <p className={styles.subtitulo}>
        Olá, <strong>{colabNome}</strong>! Preencha seus dados abaixo. Eles serão tratados com total confidencialidade.
      </p>

      <div className={styles.card}>
        <p className={styles.secaoTitulo}>Documentos</p>
        <div className={styles.grid2}>
          <C label="CPF *" v={form.cpf} on={v => set('cpf', v)} ph="000.000.000-00" />
          <C label="RG" v={form.rg} on={v => set('rg', v)} />
          <C label="CTPS" v={form.ctps} on={v => set('ctps', v)} />
          <C label="PIS/PASEP" v={form.pis} on={v => set('pis', v)} />
        </div>

        <p className={styles.secaoTitulo}>Contato</p>
        <div className={styles.grid2}>
          <C label="Telefone" v={form.telefone} on={v => set('telefone', v)} />
          <C label="WhatsApp" v={form.whatsapp} on={v => set('whatsapp', v)} />
          <C label="Data de nascimento" type="date" v={form.data_nascimento} on={v => set('data_nascimento', v)} />
          <Sel label="Estado civil" v={form.estado_civil} on={v => set('estado_civil', v)}
            opts={['Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)', 'União estável']} />
          <C label="Filhos" v={form.filhos} on={v => set('filhos', v)} ph="Ex: 2 filhos (3 e 7 anos)" />
        </div>

        <p className={styles.secaoTitulo}>Endereço</p>
        <div className={styles.grid2}>
          <C label="CEP" v={form.cep} on={v => set('cep', v)} ph="00000-000" />
          <C label="Logradouro" v={form.logradouro} on={v => set('logradouro', v)} ph="Rua, avenida..." />
          <C label="Número" v={form.numero} on={v => set('numero', v)} />
          <C label="Complemento" v={form.complemento} on={v => set('complemento', v)} />
          <C label="Bairro" v={form.bairro} on={v => set('bairro', v)} />
          <C label="Cidade" v={form.cidade} on={v => set('cidade', v)} />
          <C label="UF" v={form.uf} on={v => set('uf', v)} ph="MG" />
        </div>

        <p className={styles.secaoTitulo}>Contato de emergência</p>
        <div className={styles.grid2}>
          <C label="Nome" v={form.emergencia_nome} on={v => set('emergencia_nome', v)} />
          <C label="Telefone" v={form.emergencia_telefone} on={v => set('emergencia_telefone', v)} />
          <C label="Parentesco" v={form.emergencia_parentesco} on={v => set('emergencia_parentesco', v)} ph="Ex: Cônjuge" />
        </div>

        <p className={styles.secaoTitulo}>Dados bancários</p>
        <div className={styles.grid2}>
          <C label="Banco" v={form.banco} on={v => set('banco', v)} />
          <C label="Agência" v={form.agencia} on={v => set('agencia', v)} />
          <C label="Conta" v={form.conta} on={v => set('conta', v)} />
          <Sel label="Tipo de conta" v={form.tipo_conta} on={v => set('tipo_conta', v)} opts={['Corrente', 'Poupança', 'Salário']} />
          <C label="Chave PIX" v={form.pix} on={v => set('pix', v)} full />
        </div>

        <p className={styles.secaoTitulo}>Formação</p>
        <div className={styles.grid2}>
          <Sel label="Escolaridade" v={form.escolaridade} on={v => set('escolaridade', v)}
            opts={['Ensino médio', 'Superior incompleto', 'Superior completo', 'Pós-graduação', 'Mestrado', 'Doutorado']} />
          <C label="Graduação / Curso" v={form.graduacao} on={v => set('graduacao', v)} ph="Ex: Ciências Contábeis" />
          <C label="Idiomas" v={form.idiomas} on={v => set('idiomas', v)} ph="Ex: Inglês (intermediário)" />
          <Txt label="Outros cursos / certificações" v={form.cursos} on={v => set('cursos', v)} full />
        </div>

        <p className={styles.secaoTitulo}>Perfil & interesses</p>
        <div className={styles.grid2}>
          <Sel label="Fuma" v={form.fuma} on={v => set('fuma', v)} opts={['Não', 'Sim', 'Socialmente']} />
          <Sel label="Bebe" v={form.bebe} on={v => set('bebe', v)} opts={['Não', 'Sim', 'Socialmente']} />
          <C label="Atividade física" v={form.atividade_fisica} on={v => set('atividade_fisica', v)} />
          <C label="Religião" v={form.religiao} on={v => set('religiao', v)} />
          <Txt label="Hobbies" v={form.hobbies} on={v => set('hobbies', v)} full />
          <Txt label="Objetivo profissional" v={form.objetivo_profissional} on={v => set('objetivo_profissional', v)} full />
          <Txt label="Maior sonho" v={form.maior_sonho} on={v => set('maior_sonho', v)} full />
        </div>

        {/* LGPD */}
        <div className={styles.lgpdBox}>
          <p className={styles.lgpdTexto}>
            Em conformidade com a <strong>LGPD (Lei nº 13.709/2018)</strong>, autorizo a Soma Prime Contabilidade
            a coletar e tratar os dados pessoais informados (documentos, endereço, contato e dados bancários)
            exclusivamente para fins de gestão de pessoal e folha de pagamento. Os dados serão tratados com
            confidencialidade e não compartilhados com terceiros sem consentimento.
          </p>
          <label className={styles.lgpdCheck}>
            <input type="checkbox" checked={lgpd} onChange={e => setLgpd(e.target.checked)} />
            <span>Li e concordo com o tratamento dos meus dados pessoais.</span>
          </label>
        </div>

        {erro && <p className={styles.erro}>{erro}</p>}

        <button className={styles.btnEnviar} onClick={enviar} disabled={enviando}>
          {enviando ? 'Enviando...' : '✓ Enviar meus dados'}
        </button>
      </div>
    </Tela>
  )
}

function Tela({ children }) {
  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <img src="/SOMA_PRIME.png" alt="Soma Prime" className={styles.logo} />
        {children}
        <p className={styles.rodape}>Soma Prime Contabilidade · Seus dados são tratados conforme a LGPD.</p>
      </div>
    </div>
  )
}

function C({ label, v, on, type = 'text', ph, full }) {
  return (
    <div className={full ? `${styles.campo} ${styles.campoFull}` : styles.campo}>
      <label>{label}</label>
      <input type={type} value={v} onChange={e => on(e.target.value)} placeholder={ph} />
    </div>
  )
}
function Txt({ label, v, on, full }) {
  return (
    <div className={full ? `${styles.campo} ${styles.campoFull}` : styles.campo}>
      <label>{label}</label>
      <textarea rows={2} value={v} onChange={e => on(e.target.value)} />
    </div>
  )
}
function Sel({ label, v, on, opts }) {
  return (
    <div className={styles.campo}>
      <label>{label}</label>
      <select value={v} onChange={e => on(e.target.value)}>
        <option value="">Selecione...</option>
        {opts.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
}