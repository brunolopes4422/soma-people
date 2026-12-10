import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import styles from './FormColaborador.module.css'

const VAZIO = {
  nome: '', email: '', telefone: '', whatsapp: '',
  data_nascimento: '', status: 'ativo',
  estado_civil: '', filhos: '',
  // vínculo
  setor_id: '', cargo_disc_id: '', cargo: '', departamento: '',
  data_admissao: '', data_desligamento: '', modalidade: '', cargo_anterior: '', historico_promocoes: '',
  email_corporativo: '', usuario_gclick: '', usuario_sistema_unico: '',
  // documentos
  cpf: '', rg: '', ctps: '', pis: '',
  // endereço
  cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '',
  // emergência
  emergencia_nome: '', emergencia_telefone: '', emergencia_parentesco: '',
  // bancário
  banco: '', agencia: '', conta: '', tipo_conta: '', pix: '',
  // formação
  escolaridade: '', graduacao: '', cursos: '', idiomas: '', interesses_carteira: '',
  // perfil
  hobbies: '', maior_sonho: '', objetivo_profissional: '',
  fuma: 'Não', bebe: 'Não', atividade_fisica: '', religiao: '', pdi: '',
}

export default function FormColaborador() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { perfil: userPerfil } = useAuth()
  const isEdicao = Boolean(id)

  const [form, setForm]       = useState(VAZIO)
  const [loading, setLoading] = useState(isEdicao)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro]       = useState('')
  const [setores, setSetores] = useState([])
  const [cargos, setCargos]   = useState([])

  useEffect(() => { carregarSetoresCargos() }, [])
  useEffect(() => { if (isEdicao) carregarColaborador() }, [id])

  async function carregarSetoresCargos() {
    const { data: s } = await supabase.from('setores').select('*').eq('ativo', true).order('ordem')
    const { data: c } = await supabase.from('cargos_disc').select('*').eq('ativo', true).order('nome')
    setSetores(s ?? [])
    setCargos(c ?? [])
  }

  async function carregarColaborador() {
    const { data } = await supabase.from('colaboradores').select('*').eq('id', id).single()
    if (data) {
      const novo = { ...VAZIO }
      Object.keys(VAZIO).forEach(k => { novo[k] = data[k] ?? VAZIO[k] })
      setForm(novo)
    }
    setLoading(false)
  }

  function atualizar(campo, valor) {
    setForm(f => ({ ...f, [campo]: valor }))
  }

  // Ao trocar de setor, limpa o cargo selecionado
  function atualizarSetor(setorId) {
    setForm(f => ({ ...f, setor_id: setorId, cargo_disc_id: '' }))
  }

  // Ao escolher o cargo, preenche o texto "cargo" e "departamento" automaticamente (compatibilidade)
  function atualizarCargo(cargoId) {
    const cargo = cargos.find(c => c.id === cargoId)
    const setor = setores.find(s => s.id === form.setor_id)
    setForm(f => ({
      ...f,
      cargo_disc_id: cargoId,
      cargo: cargo ? cargo.nome : f.cargo,
      departamento: setor ? setor.nome : f.departamento,
    }))
  }

  const cargosDoSetor = cargos.filter(c => c.setor_id === form.setor_id)

  async function salvar() {
    if (!form.nome || !form.email) {
      setErro('Nome e email são obrigatórios.')
      return
    }
    if (form.status === 'desligado' && !form.data_desligamento) {
      setErro('Informe a data de desligamento para colaboradores desligados.')
      return
    }
    setSalvando(true); setErro('')

    const payload = { ...form }
    // remove datas vazias (senão o Postgres reclama)
    if (!payload.data_nascimento) delete payload.data_nascimento
    if (!payload.data_admissao)   delete payload.data_admissao
    if (!payload.data_desligamento) delete payload.data_desligamento
    // remove FKs vazias (uuid não aceita string vazia)
    if (!payload.setor_id)        delete payload.setor_id
    if (!payload.cargo_disc_id)   delete payload.cargo_disc_id

    const { error } = isEdicao
      ? await supabase.from('colaboradores').update(payload).eq('id', id)
      : await supabase.from('colaboradores').insert(payload)

    if (error) {
      setErro('Erro ao salvar: ' + error.message)
      setSalvando(false)
      return
    }
    navigate('/colaboradores')
  }

  if (loading) return <p className={styles.estado}>Carregando...</p>

  return (
    <div className={styles.page}>
      <button className={styles.voltar} onClick={() => navigate('/colaboradores')}>← Voltar</button>
      <h1 className={styles.title}>{isEdicao ? 'Editar colaborador' : 'Novo colaborador'}</h1>

      <div className={styles.secoes}>

        <Secao titulo="Dados básicos">
          <div className={styles.grid2}>
            <Campo label="Nome completo *" valor={form.nome} onChange={v => atualizar('nome', v)} />
            <Campo label="Email *" type="email" valor={form.email} onChange={v => atualizar('email', v)} />
            <Campo label="Telefone" valor={form.telefone} onChange={v => atualizar('telefone', v)} />
            <Campo label="WhatsApp" valor={form.whatsapp} onChange={v => atualizar('whatsapp', v)} />
            <Campo label="Data de nascimento" type="date" valor={form.data_nascimento} onChange={v => atualizar('data_nascimento', v)} />
            <CampoSelect label="Estado civil" valor={form.estado_civil} onChange={v => atualizar('estado_civil', v)}
              opcoes={['Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)', 'União estável']} />
            <Campo label="Filhos" valor={form.filhos} onChange={v => atualizar('filhos', v)} placeholder="Ex: 2 filhos (3 e 7 anos)" />
          </div>
        </Secao>

        <Secao titulo="Vínculo & cargo">
          <div className={styles.grid2}>
            <CampoSelectRaw label="Setor" valor={form.setor_id} onChange={atualizarSetor}
              opcoes={setores.map(s => ({ value: s.id, label: s.nome }))} placeholder="Selecione o setor..." />
            <CampoSelectRaw label="Cargo" valor={form.cargo_disc_id} onChange={atualizarCargo}
              opcoes={cargosDoSetor.map(c => ({ value: c.id, label: c.nome }))}
              placeholder={form.setor_id ? 'Selecione o cargo...' : 'Escolha o setor primeiro'}
              disabled={!form.setor_id} />
            <Campo label="Data de admissão" type="date" valor={form.data_admissao} onChange={v => atualizar('data_admissao', v)} />
            <CampoSelect label="Modalidade" valor={form.modalidade} onChange={v => atualizar('modalidade', v)}
              opcoes={['Presencial', 'Remoto', 'Híbrido']} />
            <CampoSelect label="Status" valor={form.status} onChange={v => atualizar('status', v)}
              opcoes={['ativo', 'afastado', 'desligado']} />
            {form.status === 'desligado' && (
              <Campo label="Data de desligamento *" type="date" valor={form.data_desligamento} onChange={v => atualizar('data_desligamento', v)} />
            )}
            <Campo label="Cargo anterior" valor={form.cargo_anterior} onChange={v => atualizar('cargo_anterior', v)} placeholder="Cargo anterior na empresa" />
            <CampoTexto label="Histórico de promoções" valor={form.historico_promocoes} onChange={v => atualizar('historico_promocoes', v)} fullWidth
              placeholder="Ex: Auxiliar (2022) → Analista (2024)" />
          </div>
          {form.cargo_disc_id && <PreviewDisc cargo={cargos.find(c => c.id === form.cargo_disc_id)} />}
        </Secao>

        <Secao titulo="Acessos corporativos">
          <div className={styles.grid2}>
            <Campo label="E-mail corporativo" type="email" valor={form.email_corporativo}
              onChange={v => atualizar('email_corporativo', v)} placeholder="nome+somacont@gmail.com" />
            <Campo label="Usuário GClick" valor={form.usuario_gclick}
              onChange={v => atualizar('usuario_gclick', v)} placeholder="Usuário gerado no GClick" />
            <Campo label="Usuário Sistema Único (SCI)" valor={form.usuario_sistema_unico}
              onChange={v => atualizar('usuario_sistema_unico', v)} placeholder="Usuário de acesso ao Sistema Único" />
          </div>
        </Secao>

        <Secao titulo="Documentos">
          <div className={styles.grid2}>
            <Campo label="CPF" valor={form.cpf} onChange={v => atualizar('cpf', v)} placeholder="000.000.000-00" />
            <Campo label="RG" valor={form.rg} onChange={v => atualizar('rg', v)} />
            <Campo label="CTPS" valor={form.ctps} onChange={v => atualizar('ctps', v)} placeholder="Carteira de trabalho" />
            <Campo label="PIS/PASEP" valor={form.pis} onChange={v => atualizar('pis', v)} />
          </div>
        </Secao>

        <Secao titulo="Endereço">
          <div className={styles.grid2}>
            <Campo label="CEP" valor={form.cep} onChange={v => atualizar('cep', v)} placeholder="00000-000" />
            <Campo label="Logradouro" valor={form.logradouro} onChange={v => atualizar('logradouro', v)} placeholder="Rua, avenida..." />
            <Campo label="Número" valor={form.numero} onChange={v => atualizar('numero', v)} />
            <Campo label="Complemento" valor={form.complemento} onChange={v => atualizar('complemento', v)} placeholder="Apto, bloco..." />
            <Campo label="Bairro" valor={form.bairro} onChange={v => atualizar('bairro', v)} />
            <Campo label="Cidade" valor={form.cidade} onChange={v => atualizar('cidade', v)} />
            <Campo label="UF" valor={form.uf} onChange={v => atualizar('uf', v)} placeholder="MG" />
          </div>
        </Secao>

        <Secao titulo="Contato de emergência">
          <div className={styles.grid2}>
            <Campo label="Nome" valor={form.emergencia_nome} onChange={v => atualizar('emergencia_nome', v)} />
            <Campo label="Telefone" valor={form.emergencia_telefone} onChange={v => atualizar('emergencia_telefone', v)} />
            <Campo label="Parentesco" valor={form.emergencia_parentesco} onChange={v => atualizar('emergencia_parentesco', v)} placeholder="Ex: Cônjuge, mãe" />
          </div>
        </Secao>

        <Secao titulo="Dados bancários">
          <div className={styles.grid2}>
            <Campo label="Banco" valor={form.banco} onChange={v => atualizar('banco', v)} />
            <Campo label="Agência" valor={form.agencia} onChange={v => atualizar('agencia', v)} />
            <Campo label="Conta" valor={form.conta} onChange={v => atualizar('conta', v)} />
            <CampoSelect label="Tipo de conta" valor={form.tipo_conta} onChange={v => atualizar('tipo_conta', v)}
              opcoes={['Corrente', 'Poupança', 'Salário']} />
            <Campo label="Chave PIX" valor={form.pix} onChange={v => atualizar('pix', v)} fullWidth />
          </div>
        </Secao>

        <Secao titulo="Formação">
          <div className={styles.grid2}>
            <CampoSelect label="Escolaridade" valor={form.escolaridade} onChange={v => atualizar('escolaridade', v)}
              opcoes={['Ensino médio', 'Superior incompleto', 'Superior completo', 'Pós-graduação', 'Mestrado', 'Doutorado']} />
            <Campo label="Graduação / Curso" valor={form.graduacao} onChange={v => atualizar('graduacao', v)} placeholder="Ex: Ciências Contábeis — USP (2018)" />
            <CampoTexto label="Outros cursos / certificações" valor={form.cursos} onChange={v => atualizar('cursos', v)} fullWidth />
            <Campo label="Idiomas" valor={form.idiomas} onChange={v => atualizar('idiomas', v)} placeholder="Ex: Inglês (intermediário)" />
            <Campo label="Interesses na carteira" valor={form.interesses_carteira} onChange={v => atualizar('interesses_carteira', v)} fullWidth />
          </div>
        </Secao>

        <Secao titulo="Perfil & interesses">
          <div className={styles.grid2}>
            <CampoSelect label="Fuma" valor={form.fuma} onChange={v => atualizar('fuma', v)} opcoes={['Não', 'Sim', 'Socialmente']} />
            <CampoSelect label="Bebe" valor={form.bebe} onChange={v => atualizar('bebe', v)} opcoes={['Não', 'Sim', 'Socialmente']} />
            <Campo label="Atividade física" valor={form.atividade_fisica} onChange={v => atualizar('atividade_fisica', v)} />
            <Campo label="Religião" valor={form.religiao} onChange={v => atualizar('religiao', v)} />
            <CampoTexto label="Hobbies" valor={form.hobbies} onChange={v => atualizar('hobbies', v)} fullWidth />
            <CampoTexto label="Objetivo profissional" valor={form.objetivo_profissional} onChange={v => atualizar('objetivo_profissional', v)} fullWidth />
            <CampoTexto label="Maior sonho" valor={form.maior_sonho} onChange={v => atualizar('maior_sonho', v)} fullWidth />
          </div>
        </Secao>

        <Secao titulo="PDI — Plano de Desenvolvimento">
          <CampoTexto label="Metas e plano de desenvolvimento" valor={form.pdi} onChange={v => atualizar('pdi', v)} rows={5} fullWidth />
        </Secao>

      </div>

      {erro && <p className={styles.erro}>{erro}</p>}

      <div className={styles.acoes}>
        <button className={styles.btnSalvar} onClick={salvar} disabled={salvando}>
          {salvando ? 'Salvando...' : isEdicao ? 'Salvar alterações' : 'Cadastrar colaborador'}
        </button>
        <button className={styles.btnCancelar} onClick={() => navigate('/colaboradores')}>Cancelar</button>
      </div>
    </div>
  )
}

function PreviewDisc({ cargo }) {
  if (!cargo) return null
  const cores = { D: '#C03030', I: '#B07D20', S: '#1A7A4A', C: '#2563EB' }
  return (
    <div className={styles.previewDisc}>
      <span className={styles.previewLabel}>Perfil DISC ideal deste cargo:</span>
      <div className={styles.previewBarras}>
        {['d','i','s','c'].map(l => {
          const L = l.toUpperCase()
          return (
            <span key={l} className={styles.previewItem}>
              <strong style={{ color: cores[L] }}>{L}</strong> {cargo['disc_' + l]}%
            </span>
          )
        })}
      </div>
    </div>
  )
}

function Secao({ titulo, children }) {
  return (
    <div className={styles.secao}>
      <p className={styles.secaoTitulo}>{titulo}</p>
      {children}
    </div>
  )
}

function Campo({ label, valor, onChange, type = 'text', placeholder, fullWidth }) {
  return (
    <div className={fullWidth ? `${styles.campo} ${styles.campoFull}` : styles.campo}>
      <label>{label}</label>
      <input type={type} value={valor} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  )
}

function CampoTexto({ label, valor, onChange, rows = 3, fullWidth, placeholder }) {
  return (
    <div className={fullWidth ? `${styles.campo} ${styles.campoFull}` : styles.campo}>
      <label>{label}</label>
      <textarea rows={rows} value={valor} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  )
}

function CampoSelect({ label, valor, onChange, opcoes }) {
  return (
    <div className={styles.campo}>
      <label>{label}</label>
      <select value={valor} onChange={e => onChange(e.target.value)}>
        <option value="">Selecione...</option>
        {opcoes.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
}

// Select que usa value/label distintos (pra setor/cargo com id)
function CampoSelectRaw({ label, valor, onChange, opcoes, placeholder, disabled }) {
  return (
    <div className={styles.campo}>
      <label>{label}</label>
      <select value={valor} onChange={e => onChange(e.target.value)} disabled={disabled}>
        <option value="">{placeholder || 'Selecione...'}</option>
        {opcoes.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}