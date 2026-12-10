// src/pages/dp/ferias/useFerias.js — carrega tudo uma vez e compartilha entre as abas via Outlet context.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { carregarTudo, resumoColaboradores, calcularKPIs } from '../../../lib/feriasService'

export function useFerias() {
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(true)

  const recarregar = useCallback(async () => {
    try { setDados(await carregarTudo()); setErro('') }
    catch (e) { setErro(e.message) }
    finally { setCarregando(false) }
  }, [])
  useEffect(() => { recarregar() }, [recarregar])

  const resumo = useMemo(() => dados ? resumoColaboradores(dados) : [], [dados])
  const kpis = useMemo(() => dados ? calcularKPIs(resumo, dados.solicitacoes, dados.folgas) : null, [dados, resumo])
  return { dados, resumo, kpis, erro, carregando, recarregar }
}
