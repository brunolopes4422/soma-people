import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import styles from './Usuarios.module.css'
import x from './UsuariosExtra.module.css'

const PERFIS = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'gestor',      label: 'Gestor'      },
  { value: 'rh',          label: 'RH'          },
  { value: 'colaborador', label: 'Colaborador' },
  { value: 'inventario',  label: 'Inventário'  },
]

const FORM_VAZIO = { nome: '', email: '', perfil: 'rh' }

// Chamada de RPC com mensagem de erro legível (as funções do banco já devolvem texto em português)
async function rpc(nome, args) {
  const { data, error } = await supabase.rpc(nome, args)
  if (error) {
    if (error.code === 'PGRST202' || /Could not find the function/i.test(error.message)) {
      throw new Error('Função não encontrada no banco. Rode o SQL 355_usuarios_people.sql no Supabase.')
    }
    throw new Error(error.message)
  }
  return data
}

async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = texto; ta.style.position = 'fixed'; ta.style.opacity = '0'
      document.body.appendChild(ta); ta.select()
      const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok
    } catch { return false }
  }
}

function mensagemAcesso({ nome, email, senha }) {
  const primeiro = (nome || '').trim().split(/\s+/)[0] || ''
  return [
    `Olá${primeiro ? ', ' + primeiro : ''}! Seu acesso ao Soma People foi criado.`,
    '',
    `Endereço: ${window.location.origin}/login`,
    `E-mail: ${email}`,
    `Senha provisória: ${senha}`,
    '',
    'No primeiro acesso o sistema pede para você criar uma senha nova.',
  ].join('\n')
}

const fmtData = d => d
  ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
  : null

export default function Usuarios() {
  const { perfil: eu } = useAuth()
  const [usuarios, setUsuarios] = useState([])
  const [loading, setLoading]   = useState(true)
  const [erroLista, setErroLista] = useState('')
  const [modal, setModal]       = useState(false)
  const [form, setForm]         = useState(FORM_VAZIO)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro]         = useState('')
  const [aviso, setAviso]       = useState({ tipo: '', texto: '' })
  const [ocupado, setOcupado]   = useState(null)      // id do usuário com ação em andamento
  const [cred, setCred]         = useState(null)      // { nome, email, senha, modo } — exibido UMA vez
  const [copiado, setCopiado]   = useState('')

  const carregar = useCallback(async () => {
    setLoading(true); setErroLista('')
    try { setUsuarios((await rpc('usuarios_listar')) ?? []) }
    catch (e) { setErroLista(e.message) }
    setLoading(false)
  }, [])
  useEffect(() => { carregar() }, [carregar])

  function mostrarAviso(texto, tipo = 'ok') {
    setAviso({ tipo, texto })
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 5000)
  }

  async function criar() {
    if (form.nome.trim().length < 3 || !form.email.trim()) { setErro('Nome e e-mail são obrigatórios.'); return }
    setSalvando(true); setErro('')
    try {
      const r = await rpc('usuario_criar', { p_nome: form.nome, p_email: form.email, p_perfil: form.perfil })
      setModal(false)
      setCred({ userId: r.user_id, nome: form.nome.trim(), email: r.email, senha: r.senha_provisoria, modo: r.modo })
      setForm(FORM_VAZIO)
      await carregar()
    } catch (e) { setErro(e.message) }
    setSalvando(false)
  }

  async function acao(u, fn) {
    setOcupado(u.id)
    try { await fn() ; await carregar() }
    catch (e) { mostrarAviso(e.message, 'erro') }
    setOcupado(null)
  }

  const alterarPerfil = (u, perfil) => acao(u, async () => {
    await rpc('usuario_alterar_perfil', { p_user: u.id, p_perfil: perfil })
    mostrarAviso(`Perfil de ${u.nome} alterado.`)
  })

  const alternarAtivo = u => {
    if (u.ativo && !confirm(`Desativar ${u.nome}? Ele perde o acesso na hora.`)) return
    return acao(u, async () => {
      await rpc('usuario_definir_ativo', { p_user: u.id, p_ativo: !u.ativo })
      mostrarAviso(`${u.nome} ${u.ativo ? 'desativado' : 'reativado'}.`)
    })
  }

  const resetar = u => {
    if (!confirm(`Gerar uma nova senha provisória para ${u.nome}? A senha atual deixa de funcionar e as sessões abertas são encerradas.`)) return
    return acao(u, async () => {
      const r = await rpc('usuario_resetar_senha', { p_user: u.id })
      setCred({ userId: u.id, nome: u.nome, email: r.email, senha: r.senha_provisoria, modo: 'reset' })
    })
  }

  const criarLogin = u => acao(u, async () => {
    const r = await rpc('usuario_criar_login', { p_user: u.id })
    setCred({ userId: u.id, nome: u.nome, email: r.email, senha: r.senha_provisoria, modo: r.senha_provisoria ? 'login_criado' : 'login_existente' })
  })

  const excluir = u => {
    if (!confirm(`Excluir ${u.nome} definitivamente? Se ele tiver histórico no sistema, use "Desativar".`)) return
    return acao(u, async () => {
      await rpc('usuario_excluir', { p_user: u.id })
      mostrarAviso(`${u.nome} excluído.`)
    })
  }

  async function copiarTexto(chave, texto) {
    if (await copiar(texto)) { setCopiado(chave); setTimeout(() => setCopiado(''), 1800) }
  }

  const resumo = useMemo(() => ({
    ativos:   usuarios.filter(u => u.ativo).length,
    inativos: usuarios.filter(u => !u.ativo).length,
    semLogin: usuarios.filter(u => !u.tem_login),
  }), [usuarios])

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Usuários do sistema</h1>
          <p className={styles.subtitle}>
            {usuarios.length} cadastrados · {resumo.ativos} ativos · {resumo.inativos} inativos
          </p>
        </div>
        <button className={styles.btnNovo} onClick={() => { setModal(true); setErro('') }}>
          + Novo usuário
        </button>
      </div>

      {aviso.texto && (
        <div className={aviso.tipo === 'erro' ? styles.erro : styles.sucessoBox} style={{ marginBottom: '1rem' }}>
          {aviso.tipo === 'erro' ? '' : '✓ '}{aviso.texto}
        </div>
      )}

      {resumo.semLogin.length > 0 && (
        <div className={x.alertaOrfao}>
          <strong>{resumo.semLogin.length} cadastro(s) sem login</strong> (sobras de convites antigos que falharam):{' '}
          {resumo.semLogin.map(u => u.nome).join(', ')}. Use <em>Criar login</em> na linha de cada um.
        </div>
      )}

      {erroLista && <p className={styles.erro}>{erroLista}</p>}

      {loading ? <p className={styles.estado}>Carregando...</p> : (
        <div className={styles.tabela}>
          <div className={x.gradeCab}>
            <span>Usuário</span><span>Perfil</span><span>Situação</span><span />
          </div>
          {usuarios.map(u => {
            const sou = u.auth_id && u.auth_id === eu?.auth_id
            const trab = ocupado === u.id
            return (
              <div key={u.id} className={`${x.gradeLinha} ${!u.ativo ? styles.inativo : ''}`}>
                <div className={styles.usuarioInfo}>
                  <div className={styles.avatar}>{iniciais(u.nome)}</div>
                  <div style={{ minWidth: 0 }}>
                    <span className={styles.nome}>{u.nome}{sou ? ' (você)' : ''}</span>
                    <span className={styles.email}>{u.email}</span>
                  </div>
                </div>

                <select className={styles.selectPerfil} value={u.perfil} disabled={trab || sou}
                  onChange={e => alterarPerfil(u, e.target.value)}>
                  {PERFIS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>

                <div className={x.badges}>
                  <span className={`${styles.statusBadge} ${u.ativo ? styles.statusAtivo : styles.statusInativo}`}>
                    {u.ativo ? 'Ativo' : 'Inativo'}
                  </span>
                  {!u.tem_login && <span className={`${x.badge} ${x.bAmbar}`}>Sem login</span>}
                  {u.tem_login && !u.ultimo_acesso && <span className={`${x.badge} ${x.bCinza}`}>Nunca entrou</span>}
                  {u.tem_login && u.ultimo_acesso && !u.trocou_senha && <span className={`${x.badge} ${x.bAmbar}`}>Senha provisória</span>}
                  {u.ultimo_acesso && <span className={x.ultimo}>Último acesso {fmtData(u.ultimo_acesso)}</span>}
                </div>

                <div className={x.acoesLinha}>
                  {!u.tem_login
                    ? <button className={x.btnIcone} disabled={trab} onClick={() => criarLogin(u)}>Criar login</button>
                    : <button className={x.btnIcone} disabled={trab || sou} onClick={() => resetar(u)} title="Gera uma nova senha provisória">🔑 Nova senha</button>}
                  <button className={x.btnIcone} disabled={trab || sou} onClick={() => alternarAtivo(u)}>
                    {u.ativo ? 'Desativar' : 'Ativar'}
                  </button>
                  <button className={`${x.btnIcone} ${x.btnPerigo}`} disabled={trab || sou} onClick={() => excluir(u)} title="Excluir">🗑</button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className={styles.infoBox}>
        <p className={styles.infoTitulo}>Níveis de acesso</p>
        <div className={styles.infoGrid}>
          <Info t="Super Admin" d="Acesso total — financeiro, usuários, auditoria" />
          <Info t="Gestor" d="Avaliações, candidatos, edição de colaboradores" />
          <Info t="RH" d="Formulários, candidatos, avaliações, DP" />
          <Info t="Colaborador" d="Somente visualização do próprio perfil" />
          <Info t="Inventário" d="Sem acesso ao People — usa só o sistema de Inventário de TI" />
        </div>
      </div>

      {/* Novo usuário */}
      {modal && (
        <div className={styles.overlay} onClick={e => e.target === e.currentTarget && setModal(false)}>
          <div className={styles.modal}>
            <h3 className={styles.modalTitulo}>Novo usuário</h3>
            <p className={styles.modalDesc}>
              O acesso é criado na hora, com uma senha provisória que aparece na próxima tela para você repassar.
              Ninguém depende de e-mail; no primeiro acesso a pessoa define a própria senha.
            </p>
            <div className={styles.campo}>
              <label>Nome completo *</label>
              <input value={form.nome} autoFocus placeholder="Nome do usuário"
                onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} />
            </div>
            <div className={styles.campo}>
              <label>E-mail *</label>
              <input type="email" value={form.email} placeholder="email@contasoma.com.br"
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
            <div className={styles.campo}>
              <label>Perfil de acesso</label>
              <select value={form.perfil} onChange={e => setForm(f => ({ ...f, perfil: e.target.value }))}>
                {PERFIS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            {erro && <p className={styles.erro}>{erro}</p>}
            <div className={styles.modalAcoes}>
              <button className={styles.btnSalvar} onClick={criar} disabled={salvando}>
                {salvando ? 'Criando...' : 'Criar acesso'}
              </button>
              <button className={styles.btnCancelar} onClick={() => setModal(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* Credenciais: mostradas uma única vez; nada disso é guardado no navegador */}
      {cred && (
        <div className={styles.overlay}>
          <div className={`${styles.modal} ${x.modalLargo}`}>
            <h3 className={styles.modalTitulo}>
              {cred.modo === 'reset' ? 'Nova senha gerada' : cred.senha ? 'Acesso criado' : 'Usuário vinculado'}
            </h3>

            {cred.senha ? (
              <>
                <div className={x.cred}>
                  <div className={x.credLinha}>
                    <div><div className={x.credRotulo}>E-mail</div><div className={x.credValor}>{cred.email}</div></div>
                    <button className={x.btnIcone} onClick={() => copiarTexto('email', cred.email)}>{copiado === 'email' ? 'Copiado ✓' : 'Copiar'}</button>
                  </div>
                  <div className={x.credLinha}>
                    <div><div className={x.credRotulo}>Senha provisória</div><div className={x.credValor}>{cred.senha}</div></div>
                    <button className={x.btnIcone} onClick={() => copiarTexto('senha', cred.senha)}>{copiado === 'senha' ? 'Copiado ✓' : 'Copiar'}</button>
                  </div>
                </div>
                <p className={x.aviso1x}>
                  Esta senha <strong>só aparece agora</strong>. Se perder, gere outra em “Nova senha”.
                  No primeiro acesso o sistema obriga {cred.nome.split(' ')[0]} a criar uma senha própria.
                </p>
                <div className={styles.modalAcoes}>
                  <button className={styles.btnSalvar} onClick={() => copiarTexto('msg', mensagemAcesso(cred))}>
                    {copiado === 'msg' ? 'Mensagem copiada ✓' : 'Copiar mensagem pronta (WhatsApp)'}
                  </button>
                  <button className={styles.btnCancelar} onClick={() => setCred(null)}>Fechar</button>
                </div>
              </>
            ) : (
              <>
                <p className={styles.modalDesc}>
                  <strong>{cred.email}</strong> já tinha login (por exemplo, o acesso à Central de colaborador).
                  O perfil foi ligado a ele e a <strong>senha não foi alterada</strong>: a pessoa entra com a senha que já usa.
                  Se ela não souber a senha, gere uma provisória agora.
                </p>
                <div className={styles.modalAcoes}>
                  <button className={styles.btnSalvar} onClick={() => {
                    const u = usuarios.find(v => v.id === cred.userId); setCred(null); if (u) resetar(u)
                  }}>Gerar senha provisória</button>
                  <button className={styles.btnCancelar} onClick={() => setCred(null)}>Manter a senha atual</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Info({ t, d }) {
  return (
    <div className={styles.infoItem}>
      <span className={styles.infoPerfil}>{t}</span>
      <span className={styles.infoDesc}>{d}</span>
    </div>
  )
}

function iniciais(nome) {
  return (nome || '?').split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase()
}