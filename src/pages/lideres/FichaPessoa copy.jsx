// src/pages/lideres/FichaPessoa.jsx — ficha de UMA pessoa (visão da gestão ou "minha ficha")
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  abrirFicha, carregarColaborador, DEGRAUS, fx, triTxt, triAtual, dataBR, mesTxt, salvarFichaCampos,
} from '../../lib/liderancaService'
import { useAcesso } from './LideresLayout'
import { useAsync, Chip, FaixaChip, Erro, useAviso, iniciais } from './LideresUI'
import FichaTab from './tabs/FichaTab'
import IndicadorTab from './tabs/IndicadorTab'
import PdiTab from './tabs/PdiTab'
import RevisoesTab from './tabs/RevisoesTab'
import EncaminharTab from './tabs/EncaminharTab'
import styles from './Lideres.module.css'

export function LideresColaborador() {
  const { id } = useParams()
  return <FichaPessoa id={id} propria={false} />
}

export function LideresMinhaFicha() {
  const acesso = useAcesso()
  return <FichaPessoa id={acesso.colaborador_id} propria />
}

function FichaPessoa({ id, propria }) {
  const acesso = useAcesso()
  const { dados: d, carregando, erro, recarregar } = useAsync(() => carregarColaborador(id), [id])
  const [aba, setAba] = useState(propria ? 'ficha' : 'ficha')
  const [aviso, mostrar] = useAviso()
  const [degrauManual, setDegrauManual] = useState('')
  const [abrindo, setAbrindo] = useState(false)

  if (carregando && !d) return <div className={styles.estado}>Carregando…</div>
  if (erro) return <><Link className={styles.voltar} to="/lideres">← Painel</Link><Erro>{erro}</Erro></>
  if (!d?.resumo) return <><Link className={styles.voltar} to="/lideres">← Painel</Link><div className={styles.aviso}>Você não tem acesso a esta ficha.</div></>

  const r = d.resumo
  const ficha = d.ficha
  const ultimo = d.indicadores[0]
  const nomeDe = (uid) => (uid ? d.nomes[uid] || '—' : '—')
  const ctx = { d, id, propria, acesso, mostrar, recarregar }

  async function abrir() {
    setAbrindo(true)
    try { await abrirFicha(id, degrauManual ? Number(degrauManual) : null); await recarregar(); mostrar('Ficha aberta.') }
    catch (e) { mostrar(e.message, true) }
    finally { setAbrindo(false) }
  }
  async function assumir() {
    try { await salvarFichaCampos(id, { avaliador_id: acesso.user_id }); await recarregar(); mostrar('Você agora é o avaliador responsável.') }
    catch (e) { mostrar(e.message, true) }
  }

  const abas = [
    ['ficha', propria ? 'Minha ficha técnica' : 'Ficha técnica'], ['indicador', 'Indicador'], ['pdi', 'PDI'], ['revisoes', 'Revisões'],
    !propria && ['encaminhar', 'Encaminhamentos'],
  ].filter(Boolean)

  return (
    <>
      {!propria && <Link className={styles.voltar} to="/lideres">← Painel da equipe</Link>}
      {aviso}

      <div className={styles.pessoa}>
        {r.foto_url ? <img className={styles.avatar} src={r.foto_url} alt="" /> : <div className={styles.avatar}>{iniciais(r.nome)}</div>}
        <div className={styles.pessoaInfo}>
          <h1>{r.nome}</h1>
          <p>
            {r.setor || 'Sem setor'} · {r.cargo || 'Sem cargo'}{ficha && <> · degrau <b>{DEGRAUS[ficha.degrau - 1]}</b></>}
            {r.eh_lider && <> · <Chip cor="purple">líder</Chip></>}
            {!propria && <> · <Link className={styles.linkBtn} to={`/dossie/${id}`} target="_blank" rel="noopener">📄 Dossiê completo</Link></>}
          </p>
          {ficha && (
            <p>
              Avaliador responsável: <b>{nomeDe(ficha.avaliador_id)}</b>
              {!propria && ficha.avaliador_id !== acesso.user_id && <> · <button className={styles.linkBtn} onClick={assumir}>assumir como avaliador</button></>}
              {' '}· última alteração {dataBR(ficha.atualizado_em)} por {nomeDe(ficha.atualizado_por)}
            </p>
          )}
        </div>
        {ficha && (
          <div className={styles.nota}>
            <div className={styles.notaValor}>{ultimo ? fx(ultimo.nota) : '—'}</div>
            <FaixaChip nota={ultimo?.nota ?? null} />
            {ultimo && <div className={styles.mudo}>{mesTxt(ultimo.mes)}</div>}
          </div>
        )}
      </div>

      {!ficha ? (
        propria ? (
          <div className={styles.aviso}>Sua ficha técnica ainda não foi aberta. Quando o seu líder abrir, você poderá fazer a autoavaliação aqui.</div>
        ) : (
          <div className={styles.painel}>
            <div className={styles.painelHead}><h2>Ficha ainda não aberta</h2></div>
            <div className={styles.painelCorpo}>
              <p className={styles.hint} style={{ marginBottom: 12 }}>
                Ao abrir, o degrau vem do cargo e as competências do setor entram sozinhas, sem nível. Nada é lançado até você avaliar.
              </p>
              <div className={styles.filtros}>
                <select className={styles.sel} value={degrauManual} onChange={e => setDegrauManual(e.target.value)} aria-label="Degrau">
                  <option value="">Degrau pelo cargo (automático)</option>
                  {DEGRAUS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
                </select>
                <button className={`${styles.btn} ${styles.btnPrim}`} onClick={abrir} disabled={abrindo}>{abrindo ? 'Abrindo…' : 'Abrir ficha técnica'}</button>
              </div>
              <p className={styles.hint}>Se aparecer “cargo sem degrau mapeado”, escolha o degrau acima ou peça à Direção para mapear o cargo.</p>
            </div>
          </div>
        )
      ) : (
        <>
          <nav className={styles.abas}>
            {abas.map(([k, l]) => (
              <button key={k} className={`${styles.aba} ${aba === k ? styles.abaAtiva : ''}`} onClick={() => setAba(k)}>{l}</button>
            ))}
          </nav>
          {aba === 'ficha' && <FichaTab {...ctx} />}
          {aba === 'indicador' && <IndicadorTab {...ctx} />}
          {aba === 'pdi' && <PdiTab {...ctx} />}
          {aba === 'revisoes' && <RevisoesTab {...ctx} />}
          {aba === 'encaminhar' && !propria && <EncaminharTab {...ctx} />}
        </>
      )}
    </>
  )
}
