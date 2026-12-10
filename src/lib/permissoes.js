export const PERFIS = {
  SUPER_ADMIN: 'super_admin',
  GESTOR:      'gestor',
  RH:          'rh',
  COLABORADOR: 'colaborador',
  INVENTARIO:  'inventario',
}

const PERMISSOES = {
  super_admin: {
    verFinanceiro:    true,
    verDadosPessoais: true,
    verAvaliacoes:    true,
    editarColaborador:true,
    deletarRegistros: true,
    verAuditoria:     true,
    gerirUsuarios:    true,
    criarFormularios: true,
    verCandidatos:    true,
    aprovarSnapshots: true,
    acessarDP:        true,
    acessarLideres:   true,
  },
  gestor: {
    verFinanceiro:    false,
    verDadosPessoais: false,
    verAvaliacoes:    true,
    editarColaborador:true,
    deletarRegistros: false,
    verAuditoria:     false,
    gerirUsuarios:    false,
    criarFormularios: false,
    verCandidatos:    true,
    aprovarSnapshots: true,
    acessarDP:        false,
    acessarLideres:   true,
  },
  rh: {
    verFinanceiro:    false,
    verDadosPessoais: true,
    verAvaliacoes:    true,
    editarColaborador:true,
    deletarRegistros: false,
    verAuditoria:     false,
    gerirUsuarios:    false,
    criarFormularios: true,
    verCandidatos:    true,
    aprovarSnapshots: true,
    acessarDP:        true,
    acessarLideres:   true,
  },
  colaborador: {
    verFinanceiro:    false,
    verDadosPessoais: false,
    verAvaliacoes:    false,
    editarColaborador:false,
    deletarRegistros: false,
    verAuditoria:     false,
    gerirUsuarios:    false,
    criarFormularios: false,
    verCandidatos:    false,
    aprovarSnapshots: false,
    acessarDP:        false,
    acessarLideres:   false,
  },
  // Perfil de outro sistema (Inventário de TI) que compartilha este banco.
  // Bloqueado de entrar no People já no login (useAuth.jsx) — esta entrada
  // existe só por completude, nunca chega a ser consultada na prática.
  inventario: {
    verFinanceiro:    false,
    verDadosPessoais: false,
    verAvaliacoes:    false,
    editarColaborador:false,
    deletarRegistros: false,
    verAuditoria:     false,
    gerirUsuarios:    false,
    criarFormularios: false,
    verCandidatos:    false,
    aprovarSnapshots: false,
    acessarDP:        false,
    acessarLideres:   false,
  },
}

export function podeVer(perfil, permissao) {
  return PERMISSOES[perfil]?.[permissao] ?? false
}

export function isAdmin(perfil) {
  return perfil === PERFIS.SUPER_ADMIN
}

export function isRH(perfil) {
  return perfil === PERFIS.RH || perfil === PERFIS.SUPER_ADMIN
}