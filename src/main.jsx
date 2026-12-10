import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import './styles/global.css'

import PDFColaborador       from './pages/PDFColaborador'
import RedefinirSenha       from './pages/RedefinirSenha'
import LideresDossie        from './pages/lideres/LideresDossie'
import PDFFormulario        from './pages/PDFFormulario'
import AppLayout            from './components/layout/AppLayout'
import Login                from './pages/Login'
import PortalColaborador    from './pages/PortalColaborador'
import ListaColaboradores   from './pages/ListaColaboradores'
import FormColaborador      from './pages/FormColaborador'
import FichaColaborador     from './pages/FichaColaborador'
import DashboardEquipe      from './pages/DashboardEquipe'
import ConfigIA             from './pages/ConfigIA'
import Uniformes            from './pages/Uniformes'
import BancoTalentos        from './pages/talent/BancoTalentos'
import TriagemCandidatos    from './pages/talent/TriagemCandidatos'
import FichaCandidato       from './pages/talent/FichaCandidato.jsx'
import Usuarios             from './pages/Usuarios'
import TrabalheConosco      from './pages/TrabalheConosco'
import ResponderFormulario  from './pages/ResponderFormulario'
import FormularioPublico    from './pages/FormularioPublico'
import ListaFormularios     from './pages/ListaFormularios'
import EditorFormulario     from './pages/EditorFormulario'
import RespostasFormulario  from './pages/RespostasFormulario'
import DefinirSenha         from './pages/DefinirSenha'
import RelatorioDISC        from './pages/RelatorioDISC'
import Relatorios           from './pages/Relatorios'
import RelatoriosRH         from './pages/RelatoriosRH'
import GerenciarCargos      from './pages/GerenciarCargos'
import AtualizarCadastro    from './pages/AtualizarCadastro'
import BoasVindas           from './pages/BoasVindas'
import PreferenciasTrato    from './pages/PreferenciasTrato'
import FeriasLayout        from './pages/dp/ferias/FeriasLayout'
import FeriasPainel        from './pages/dp/ferias/FeriasPainel'
import FeriasSolicitacoes  from './pages/dp/ferias/FeriasSolicitacoes'
import FeriasControle      from './pages/dp/ferias/FeriasControle'
import FeriasColaborador   from './pages/dp/ferias/FeriasColaborador'
import FeriasCalendario    from './pages/dp/ferias/FeriasCalendario'
import FeriasHistorico     from './pages/dp/ferias/FeriasHistorico'
import FeriasImplantacao   from './pages/dp/ferias/FeriasImplantacao'
import FeriasRegras        from './pages/dp/ferias/FeriasRegras'
import FeriasPortal        from './pages/FeriasPortal'
import Atestados            from './pages/dp/atestados/Atestados'
import LideresLayout, { LideresInicio } from './pages/lideres/LideresLayout'
import LideresPainel          from './pages/lideres/LideresPainel'
import { LideresColaborador, LideresMinhaFicha } from './pages/lideres/FichaPessoa'
import LideresEncaminhamentos from './pages/lideres/LideresEncaminhamentos'
import LideresAuditoria       from './pages/lideres/LideresAuditoria'
import LideresPapeis          from './pages/lideres/LideresPapeis'
import LideresRelatorios      from './pages/lideres/LideresRelatorios'


function EmBreve({ nome }) {
  return (
    <div style={{ padding: '2rem' }}>
      <h2 style={{ color: 'var(--text)', marginBottom: '0.5rem' }}>{nome}</h2>
      <p style={{ color: 'var(--text-3)', fontSize: '13px' }}>Em construção...</p>
    </div>
  )
}

function RotaProtegida({ children }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100vh', color:'var(--text-3)', fontSize:'13px' }}>
      Carregando...
    </div>
  )
  if (!user) return <Navigate to="/login" replace />
  return children
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>

          {/* ── Públicas e sem sidebar ──────────────────── */}
          <Route path="/login"            element={<Login />} />
          <Route path="/central"          element={<PortalColaborador />} />
          <Route path="/trabalhe-conosco" element={<TrabalheConosco />} />
          <Route path="/f/:token"         element={<ResponderFormulario />} />
          <Route path="/form/:slug"       element={<FormularioPublico />} />
          <Route path="/definir-senha"    element={<DefinirSenha />} />
          <Route path="/redefinir-senha"  element={<RedefinirSenha />} />
          <Route path="/atualizar-cadastro/:token" element={<AtualizarCadastro />} />
          <Route path="/bem-vindo/:token" element={<BoasVindas />} />
          <Route path="/b/:token" element={<BoasVindas />} />
          <Route path="/preferencias/:token" element={<PreferenciasTrato />} />
          <Route path="/p/:token" element={<PreferenciasTrato />} />
          <Route path="/ferias/:token" element={<FeriasPortal />} />

          {/* PDFs e relatórios — abrem sem sidebar (para impressão limpa) */}
          <Route path="/pdf/colaborador/:id"       element={<PDFColaborador />} />
          <Route path="/dossie/:id"                element={<LideresDossie />} />
          <Route path="/pdf/formulario/:conviteId" element={<PDFFormulario />} />
          <Route path="/relatorio-disc/:tipo/:id"  element={<RelatorioDISC />} />

          {/* ── Protegidas com sidebar ──────────────────── */}
          <Route path="/" element={
            <RotaProtegida>
              <AppLayout />
            </RotaProtegida>
          }>
            <Route index element={<Navigate to="/equipe" replace />} />
            <Route path="colaboradores"             element={<ListaColaboradores />} />
            <Route path="colaboradores/novo"        element={<FormColaborador />} />
            <Route path="colaboradores/:id"         element={<FichaColaborador />} />
            <Route path="colaboradores/:id/editar"  element={<FormColaborador />} />
            <Route path="equipe"                    element={<DashboardEquipe />} />
            <Route path="config-ia"                 element={<ConfigIA />} />
            <Route path="uniformes"                 element={<Uniformes />} />
            <Route path="dp/atestados" element={<Atestados />} />
            <Route path="lideres" element={<LideresLayout />}>
              <Route index                   element={<LideresInicio><LideresPainel /></LideresInicio>} />
              <Route path="colaborador/:id"  element={<LideresColaborador />} />
              <Route path="minha-ficha"      element={<LideresMinhaFicha />} />
              <Route path="encaminhamentos"  element={<LideresEncaminhamentos />} />
              <Route path="relatorios"      element={<LideresRelatorios />} />
              <Route path="auditoria"        element={<LideresAuditoria />} />
              <Route path="papeis"           element={<LideresPapeis />} />
            </Route>
            <Route path="dp/ferias" element={<FeriasLayout />}>
              <Route index                  element={<FeriasPainel />} />
              <Route path="solicitacoes"    element={<FeriasSolicitacoes />} />
              <Route path="controle"        element={<FeriasControle />} />
              <Route path="colaborador/:id" element={<FeriasColaborador />} />
              <Route path="calendario"      element={<FeriasCalendario />} />
              <Route path="historico"       element={<FeriasHistorico />} />
              <Route path="implantacao"     element={<FeriasImplantacao />} />
              <Route path="regras"          element={<FeriasRegras />} />
            </Route>
            <Route path="relatorios"                element={<RelatoriosRH />} />
            <Route path="relatorios/talentos"       element={<Relatorios />} />
            <Route path="formularios"               element={<ListaFormularios />} />
            <Route path="formularios/novo"          element={<EditorFormulario />} />
            <Route path="formularios/:id"           element={<EditorFormulario />} />
            <Route path="formularios/:id/respostas" element={<RespostasFormulario />} />
            <Route path="talentos"                  element={<BancoTalentos />} />
            <Route path="talentos/triagem"          element={<TriagemCandidatos />} />
            <Route path="talentos/:id"              element={<FichaCandidato />} />
            <Route path="usuarios"                  element={<Usuarios />} />
            <Route path="cargos"                    element={<GerenciarCargos />} />
            <Route path="auditoria"                 element={<EmBreve nome="Auditoria" />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />

        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode><App /></StrictMode>
)
