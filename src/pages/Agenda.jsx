import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import styles from './Agenda.module.css'

const TIPOS = {
  entrevista:  { label: 'Entrevista',  cor: '#2563EB', icone: '🗣️' },
  teste_disc:  { label: 'Teste DISC',  cor: '#7C3AED', icone: '📊' },
  conversa:    { label: 'Conversa',    cor: '#1A7A4A', icone: '💬' },
  reuniao:     { label: 'Reunião',     cor: '#B8973D', icone: '👥' },
  tarefa:      { label: 'Tarefa',      cor: '#C03030', icone: '✓' },
  outro:       { label: 'Outro',       cor: '#6B655C', icone: '📌' },
}
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const DIAS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']

export default function Agenda() {
  const navigate = useNavigate()
  const hoje = new Date()
  const [mesAtual, setMesAtual] = useState(hoje.getMonth())
  const [anoAtual, setAnoAtual] = useState(hoje.getFullYear())
  const [eventos, setEventos] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(null) // evento em edição ou {} para novo
  const [candidatos, setCandidatos] = useState([])
  const [colaboradores, setColaboradores] = useState([])

  useEffect(() => { carregar() }, [])

  async function carregar() {
    setLoading(true)
    const [{ data: evs }, { data: cands }, { data: colabs }] = await Promise.all([
      supabase.from('eventos_agenda').select('*').order('data_evento').order('hora_evento'),
      supabase.from('candidatos').select('id, nome').neq('status', 'convertido'),
      supabase.from('colaboradores').select('id, nome').eq('status', 'ativo'),
    ])
    setEventos(evs ?? [])
    setCandidatos(cands ?? [])
    setColaboradores(colabs ?? [])
    setLoading(false)
  }

  async function salvarEvento(ev) {
    const payload = {
      titulo: ev.titulo, tipo: ev.tipo || 'outro',
      data_evento: ev.data_evento, hora_evento: ev.hora_evento || null,
      duracao_min: ev.duracao_min || 30, descricao: ev.descricao || null,
      local: ev.local || null,
      candidato_id: ev.candidato_id || null,
      colaborador_id: ev.colaborador_id || null,
    }
    if (ev.id) {
      await supabase.from('eventos_agenda').update(payload).eq('id', ev.id)
    } else {
      await supabase.from('eventos_agenda').insert(payload)
    }
    setModal(null)
    await carregar()
  }

  async function excluirEvento(id) {
    if (!window.confirm('Excluir este evento?')) return
    await supabase.from('eventos_agenda').delete().eq('id', id)
    setModal(null)
    await carregar()
  }

  async function alternarConcluido(ev) {
    await supabase.from('eventos_agenda').update({ concluido: !ev.concluido }).eq('id', ev.id)
    await carregar()
  }

  // Grade do mês
  const primeiroDia = new Date(anoAtual, mesAtual, 1).getDay()
  const diasNoMes = new Date(anoAtual, mesAtual + 1, 0).getDate()
  const celulas = []
  for (let i = 0; i < primeiroDia; i++) celulas.push(null)
  for (let d = 1; d <= diasNoMes; d++) celulas.push(d)

  function eventosDoDia(dia) {
    const dataStr = `${anoAtual}-${String(mesAtual + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
    return eventos.filter(e => e.data_evento === dataStr)
  }

  // Próximos eventos (a partir de hoje, não concluídos)
  const hojeStr = new Date().toISOString().slice(0, 10)
  const proximos = eventos
    .filter(e => e.data_evento >= hojeStr && !e.concluido)
    .slice(0, 8)

  function mudarMes(delta) {
    let m = mesAtual + delta, a = anoAtual
    if (m < 0) { m = 11; a-- }
    if (m > 11) { m = 0; a++ }
    setMesAtual(m); setAnoAtual(a)
  }

  const ehHoje = (dia) =>
    dia === hoje.getDate() && mesAtual === hoje.getMonth() && anoAtual === hoje.getFullYear()

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Agenda</h1>
          <p className={styles.subtitle}>Entrevistas, testes, conversas e compromissos do RH</p>
        </div>
        <button className={styles.btnNovo} onClick={() => setModal({ data_evento: hojeStr, tipo: 'entrevista' })}>
          + Novo evento
        </button>
      </div>

      <div className={styles.layout}>
        {/* Calendário mensal */}
        <div className={styles.calendarioCard}>
          <div className={styles.calHeader}>
            <button className={styles.navMes} onClick={() => mudarMes(-1)}>‹</button>
            <span className={styles.mesLabel}>{MESES[mesAtual]} {anoAtual}</span>
            <button className={styles.navMes} onClick={() => mudarMes(1)}>›</button>
          </div>

          <div className={styles.gradeDias}>
            {DIAS.map(d => <div key={d} className={styles.diaSemana}>{d}</div>)}
            {celulas.map((dia, i) => {
              if (dia === null) return <div key={i} className={styles.celulaVazia} />
              const evs = eventosDoDia(dia)
              return (
                <div key={i} className={`${styles.celula} ${ehHoje(dia) ? styles.celulaHoje : ''}`}
                  onClick={() => setModal({ data_evento: `${anoAtual}-${String(mesAtual + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`, tipo: 'entrevista' })}>
                  <span className={styles.numDia}>{dia}</span>
                  <div className={styles.pontos}>
                    {evs.slice(0, 3).map(e => (
                      <span key={e.id} className={styles.ponto}
                        style={{ background: TIPOS[e.tipo]?.cor || '#999' }}
                        title={e.titulo} />
                    ))}
                    {evs.length > 3 && <span className={styles.maisEv}>+{evs.length - 3}</span>}
                  </div>
                </div>
              )
            })}
          </div>

          <div className={styles.legendaTipos}>
            {Object.entries(TIPOS).map(([k, t]) => (
              <span key={k} className={styles.legTipo}>
                <span className={styles.legCor} style={{ background: t.cor }} />{t.label}
              </span>
            ))}
          </div>
        </div>

        {/* Lista de próximos */}
        <div className={styles.proximosCard}>
          <h2 className={styles.proximosTitulo}>Próximos compromissos</h2>
          {loading ? <p className={styles.vazio}>Carregando...</p>
          : proximos.length === 0 ? <p className={styles.vazio}>Nenhum compromisso agendado.</p>
          : (
            <div className={styles.proximosList}>
              {proximos.map(e => (
                <div key={e.id} className={styles.eventoItem} onClick={() => setModal(e)}>
                  <div className={styles.eventoData}>
                    <span className={styles.eventoDia}>{new Date(e.data_evento + 'T00:00').getDate()}</span>
                    <span className={styles.eventoMes}>{MESES[new Date(e.data_evento + 'T00:00').getMonth()].slice(0, 3)}</span>
                  </div>
                  <div className={styles.eventoInfo}>
                    <span className={styles.eventoTitulo}>
                      {TIPOS[e.tipo]?.icone} {e.titulo}
                    </span>
                    <span className={styles.eventoMeta}>
                      {e.hora_evento ? e.hora_evento.slice(0, 5) : 'Dia todo'}
                      {e.candidato_id && ' · Candidato'}
                      {e.colaborador_id && ' · Colaborador'}
                    </span>
                  </div>
                  <span className={styles.eventoTipoBadge} style={{ background: (TIPOS[e.tipo]?.cor || '#999') + '18', color: TIPOS[e.tipo]?.cor }}>
                    {TIPOS[e.tipo]?.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {modal && (
        <ModalEvento
          evento={modal}
          candidatos={candidatos}
          colaboradores={colaboradores}
          onSalvar={salvarEvento}
          onExcluir={excluirEvento}
          onConcluir={alternarConcluido}
          onFechar={() => setModal(null)}
        />
      )}
    </div>
  )
}

function ModalEvento({ evento, candidatos, colaboradores, onSalvar, onExcluir, onConcluir, onFechar }) {
  const [form, setForm] = useState({
    id: evento.id,
    titulo: evento.titulo || '',
    tipo: evento.tipo || 'entrevista',
    data_evento: evento.data_evento || '',
    hora_evento: evento.hora_evento || '',
    duracao_min: evento.duracao_min || 30,
    descricao: evento.descricao || '',
    local: evento.local || '',
    candidato_id: evento.candidato_id || '',
    colaborador_id: evento.colaborador_id || '',
    concluido: evento.concluido || false,
  })
  const [vinculo, setVinculo] = useState(
    evento.candidato_id ? 'candidato' : evento.colaborador_id ? 'colaborador' : 'nenhum'
  )

  function set(campo, valor) { setForm(f => ({ ...f, [campo]: valor })) }

  function salvar() {
    if (!form.titulo.trim() || !form.data_evento) { alert('Preencha título e data.'); return }
    const dados = { ...form }
    if (vinculo === 'candidato') dados.colaborador_id = ''
    else if (vinculo === 'colaborador') dados.candidato_id = ''
    else { dados.candidato_id = ''; dados.colaborador_id = '' }
    onSalvar(dados)
  }

  return (
    <>
      <div className={styles.backdrop} onClick={onFechar} />
      <div className={styles.modal}>
        <div className={styles.modalHeader}>
          <h3>{form.id ? 'Editar evento' : 'Novo evento'}</h3>
          <button className={styles.fechar} onClick={onFechar}>✕</button>
        </div>

        <label className={styles.campo}>
          <span>Título *</span>
          <input value={form.titulo} onChange={e => set('titulo', e.target.value)}
            placeholder="Ex: Entrevista com Maria" />
        </label>

        <label className={styles.campo}>
          <span>Tipo</span>
          <select value={form.tipo} onChange={e => set('tipo', e.target.value)}>
            {Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t.icone} {t.label}</option>)}
          </select>
        </label>

        <div className={styles.linha2}>
          <label className={styles.campo}>
            <span>Data *</span>
            <input type="date" value={form.data_evento} onChange={e => set('data_evento', e.target.value)} />
          </label>
          <label className={styles.campo}>
            <span>Hora</span>
            <input type="time" value={form.hora_evento} onChange={e => set('hora_evento', e.target.value)} />
          </label>
        </div>

        <label className={styles.campo}>
          <span>Vincular a</span>
          <select value={vinculo} onChange={e => setVinculo(e.target.value)}>
            <option value="nenhum">Nenhum (evento livre)</option>
            <option value="candidato">Candidato</option>
            <option value="colaborador">Colaborador</option>
          </select>
        </label>

        {vinculo === 'candidato' && (
          <label className={styles.campo}>
            <span>Candidato</span>
            <select value={form.candidato_id} onChange={e => set('candidato_id', e.target.value)}>
              <option value="">Selecione...</option>
              {candidatos.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
        )}
        {vinculo === 'colaborador' && (
          <label className={styles.campo}>
            <span>Colaborador</span>
            <select value={form.colaborador_id} onChange={e => set('colaborador_id', e.target.value)}>
              <option value="">Selecione...</option>
              {colaboradores.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
        )}

        <label className={styles.campo}>
          <span>Local</span>
          <input value={form.local} onChange={e => set('local', e.target.value)}
            placeholder="Ex: Sala de reunião / Google Meet" />
        </label>

        <label className={styles.campo}>
          <span>Descrição</span>
          <textarea rows={3} value={form.descricao} onChange={e => set('descricao', e.target.value)}
            placeholder="Notas sobre o compromisso..." />
        </label>

        <div className={styles.modalAcoes}>
          <button className={styles.btnSalvar} onClick={salvar}>Salvar</button>
          {form.id && (
            <>
              <button className={styles.btnConcluir} onClick={() => onConcluir(form)}>
                {form.concluido ? '↺ Reabrir' : '✓ Concluir'}
              </button>
              <button className={styles.btnExcluir} onClick={() => onExcluir(form.id)}>🗑 Excluir</button>
            </>
          )}
        </div>
      </div>
    </>
  )
}