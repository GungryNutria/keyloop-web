import { hashKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi, noSeGuardo } from '../../api/errores'
import type { Cabeceras } from '../../api/sondeo'
import type { components } from '../../api/tipos'
import { enDuda, useAccionDirecta } from '../../lib/accionDirecta'
import { exigir } from '../../sesion/sesion'
import { claveReportePeriodo } from '../reportes/periodo/datos'
import type { CierreDia, CuerpoCierre } from './cierre'
import { gastoQueSeGuardo, type Gasto } from './gastos'

export type CuerpoGasto = components['schemas']['CrearGastoDto']

export const claveGastos = ['gastos'] as const
export const claveCierre = ['cierre'] as const

/** Lo que cambia los gastos también cambia las cifras en vivo del cierre (spec 011). */
const refrescarCorte = (clientes: ReturnType<typeof useQueryClient>) => {
  void clientes.invalidateQueries({ queryKey: claveGastos })
  void clientes.invalidateQueries({ queryKey: claveCierre })
}

/** Gastos de un día local de la privada (R-8). El cajero solo recibe los suyos (Q4, lo fuerza la API). */
export const useGastos = (dia: string | undefined, privadaId: string | undefined) =>
  useQuery({
    queryKey: [...claveGastos, dia, privadaId],
    enabled: !!dia,
    queryFn: () => exigir(api.GET('/api/v1/gastos', { params: { query: { dia } } })),
  })

/** El envío de un gasto: su llave, atada al cuerpo, y lo que hace falta para saber si se guardó cuando se pierde la respuesta. */
interface EnvioDeGasto {
  cuerpo: string
  clave: string
  /** Los gastos que ya estaban en la lista de ese día al mandarlo; nulo si no se había leído. */
  antes: { dia: string; privadaId: string | undefined; ids: ReadonlySet<string> } | null
  /** No hubo respuesta: pudo guardarse. */
  enDuda: boolean
}

/**
 * `POST /gastos` con `Idempotency-Key` (D-5). La API devuelve el gasto de una llave ya usada sin comparar el cuerpo, así que la
 * llave va atada al cuerpo (patrón de Cobro): reenviar lo mismo reusa la llave (una red caída no duplica) y editar el gasto
 * estrena otra (el corregido sí se registra). Se descarta después de un alta, o cuando la lista releída muestra que el envío sin respuesta
 * sí se guardó (`alSaberse`, con el gasto y lo que se había mandado): si no, un segundo gasto idéntico, de verdad, se perdería con la llave del primero.
 */
export function useRegistrarGasto({ dia, privadaId, usuarioId, alSaberse }: { dia: string; privadaId: string | undefined; usuarioId: string; alSaberse: (g: Gasto, cuerpo: string) => void }) {
  const clientes = useQueryClient()
  const envio = useRef<EnvioDeGasto | null>(null)
  /** Los que la API ya devolvió: con la lista sin releer, `antes` no los trae, y uno idéntico que no llegó se confundiría con ellos. */
  const devueltos = useRef(new Set<string>())
  const registrar = useMutation({
    // Sin red se intenta y falla: en pausa, TanStack lo mandaría solo al volver la conexión, sin nadie enfrente.
    networkMode: 'always',
    mutationFn: (cuerpo: CuerpoGasto) => {
      const texto = JSON.stringify(cuerpo)
      if (envio.current?.cuerpo !== texto) {
        const lista = clientes.getQueryData<{ items: Gasto[] }>([...claveGastos, dia, privadaId])
        envio.current = { cuerpo: texto, clave: crypto.randomUUID(), antes: lista ? { dia, privadaId, ids: new Set(lista.items.map((g) => g.id)) } : null, enDuda: false }
      }
      return exigir(api.POST('/api/v1/gastos', { body: cuerpo, headers: { 'Idempotency-Key': envio.current.clave } }))
    },
    onSuccess: (g) => { devueltos.current.add(g.id); envio.current = null },
    onError: (e) => {
      if (!envio.current || !(e instanceof ErrorDeApi)) return
      if (enDuda(e)) envio.current.enDuda = true
      else if (noSeGuardo(e)) envio.current.enDuda = false
    },
    // También si falla: con la respuesta perdida, el gasto pudo quedar registrado.
    onSettled: () => refrescarCorte(clientes),
  })
  const comprobar = useEffectEvent((items: readonly Gasto[]) => {
    const x = envio.current
    // Con otro intento en camino, lo dice su respuesta.
    if (!x?.enDuda || registrar.isPending || !x.antes || x.antes.dia !== dia || x.antes.privadaId !== privadaId) return
    const gasto = gastoQueSeGuardo(items, new Set([...x.antes.ids, ...devueltos.current]), JSON.parse(x.cuerpo) as CuerpoGasto, usuarioId)
    if (!gasto) return
    devueltos.current.add(gasto.id)
    envio.current = null
    alSaberse(gasto, x.cuerpo)
  })
  useEffect(() => {
    const clave = hashKey([...claveGastos, dia, privadaId])
    return clientes.getQueryCache().subscribe((e) => {
      if (e.type === 'updated' && e.action.type === 'success' && e.query.queryHash === clave) comprobar((e.query.state.data as { items: Gasto[] }).items)
    })
  }, [clientes, dia, privadaId])
  return { enviando: registrar.isPending, mandar: registrar.mutate }
}

/** Cancelar es siempre una solicitud (D-1, UX-D4), para cualquier rol. */
export function useSolicitarCancelacion() {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: ({ id, motivo }: { id: string; motivo: string }) =>
      exigir(api.POST('/api/v1/gastos/{id}/solicitar-cancelacion', { params: { path: { id } }, body: { motivo } })),
    // También si falla: un 409 (ya hay una pendiente o ya se canceló) deja la lista vieja.
    onSettled: () => {
      refrescarCorte(clientes)
      void clientes.invalidateQueries({ queryKey: ['solicitudes'] })
    },
  })
}

// --- Spec 011: cierre de caja ---

export type CuerpoAjuste = components['schemas']['AjusteCierreDto']
export type CuerpoCorreccion = components['schemas']['CorreccionDto']
export type VistaDeCorreccion = components['schemas']['VistaCorreccionDto']

const claveDelDia = (dia: string, privadaId: string | undefined) => [...claveCierre, dia, privadaId] as const
const pedirDia = (dia: string, headers?: Cabeceras) => exigir(api.GET('/api/v1/cierres/dia', { params: { query: { fecha: dia } }, headers }))

/**
 * API-1: el corte de un día, en vivo si está abierto o del snapshot si está cerrado. El cajero, solo el de hoy (spec 053, D9). Se refresca al
 * volver el foco a la ventana; sin sondeo periódico.
 */
export const useCierreDia = (dia: string, privadaId: string | undefined, habilitado: boolean) =>
  useQuery({ queryKey: claveDelDia(dia, privadaId), enabled: habilitado, refetchOnWindowFocus: true, queryFn: () => pedirDia(dia) })

/** El corte de hoy para Inicio (spec 056). Sin `fecha`, la API da siempre el de hoy: el cajero no puede pedir otro y no depende de un «hoy» guardado. */
export const useCorteDeHoy = (privadaId: string | undefined) =>
  useQuery({ queryKey: [...claveCierre, 'hoy', privadaId], enabled: !!privadaId, refetchOnWindowFocus: true, queryFn: () => exigir(api.GET('/api/v1/cierres/dia')) })

const codigoDe = (e: unknown) => (e instanceof ErrorDeApi ? e.error.codigo : null)
/** La API anterior a la spec 053 no deja ver el corte al cajero: se queda solo con sus gastos, como antes. */
export const sinCorteParaElCajero = (e: unknown) => codigoDe(e) === 'SIN_PERMISO'
/** Al cajero le cambió el día con la pantalla abierta. */
export const yaEsOtroDia = (e: unknown) => codigoDe(e) === 'SOLO_DIA_DE_HOY'

/**
 * `POST /cierres` (201), sin cerrar dos veces (spec 053): si la respuesta se pierde o el día ya estaba cerrado, relee el día. `alTerminar` recibe
 * el día cerrado, lo haya cerrado este envío o no: quien llama lo distingue con `esMiCierre`.
 */
export function useCerrarDia({ dia, privadaId, alTerminar, alFallar }: {
  dia: string
  privadaId: string | undefined
  alTerminar: (d: CierreDia) => void
  alFallar: (e: unknown) => void
}) {
  const clientes = useQueryClient()
  return useAccionDirecta({
    enviar: (cuerpo: CuerpoCierre) => exigir(api.POST('/api/v1/cierres', { body: cuerpo })),
    releer: async (cabeceras) => {
      try {
        const d = await pedirDia(dia, cabeceras)
        return d.estado === 'cerrado' ? d : null
      } catch (e) {
        // Pasó la medianoche y el cajero ya no puede leer ese día: que lo diga la respuesta del cierre.
        if (yaEsOtroDia(e)) return null
        throw e
      }
    },
    yaHecha: ['DIA_CERRADO'],
    alTerminar: (d) => {
      clientes.setQueryData(claveDelDia(dia, privadaId), d)
      // El día siguiente arrastra este saldo.
      void clientes.invalidateQueries({ queryKey: claveCierre })
      alTerminar(d)
    },
    alFallar,
  })
}

/** `POST /cierres/:id/ajuste` (D-6): el admin lo aplica; el supervisor crea una solicitud `cierre_ajuste`. */
export function useAjustarCierre(privadaId: string | undefined) {
  const clientes = useQueryClient()
  const ocupado = useRef(false)
  const ajustar = useMutation({
    mutationFn: ({ id, cuerpo }: { id: string; fecha: string; cuerpo: CuerpoAjuste }) =>
      exigir(api.POST('/api/v1/cierres/{id}/ajuste', { params: { path: { id } }, body: cuerpo })),
    onSuccess: (d) => clientes.setQueryData(claveDelDia(d.fecha, privadaId), d),
    onSettled: () => {
      void clientes.invalidateQueries({ queryKey: claveCierre })
      void clientes.invalidateQueries({ queryKey: ['solicitudes'] })
    },
  })
  return {
    enviando: ajustar.isPending,
    /**
     * Un segundo clic antes de que el botón se deshabilite no manda otro: `null`. `cambio`: alguien movió el corte después de verlo; no se guardó y trae
     * el corte de ahora, para capturar otra vez.
     */
    enviar: async (datos: { id: string; fecha: string; cuerpo: CuerpoAjuste }): Promise<{ hecho: CierreDia } | { cambio: CierreDia } | null> => {
      if (ocupado.current) return null
      ocupado.current = true
      try {
        return { hecho: await ajustar.mutateAsync(datos) }
      } catch (e) {
        if (codigoDe(e) !== 'CIFRAS_CAMBIARON') throw e
        return { cambio: await clientes.fetchQuery({ queryKey: claveDelDia(datos.fecha, privadaId), queryFn: () => pedirDia(datos.fecha) }) }
      } finally {
        ocupado.current = false
      }
    },
  }
}

/**
 * Spec 057: corregir un corte cerrado. La llave va atada al cuerpo, que lleva las versiones que se vieron: reenviar lo mismo sin red reusa la llave y no
 * corrige dos veces; con cifras nuevas (`CIFRAS_CAMBIARON`) es otra.
 */
export function useCorregirCierre(id: string, privadaId: string | undefined) {
  const clientes = useQueryClient()
  const llave = useRef<{ cuerpo: string; clave: string } | null>(null)
  // Sin red se intenta y falla: en pausa, TanStack la mandaría sola más tarde, sin que nadie la vea.
  const previa = useMutation({ networkMode: 'always', mutationFn: (cuerpo: CuerpoCorreccion) => exigir(api.POST('/api/v1/cierres/{id}/correcciones/vista-previa', { params: { path: { id } }, body: cuerpo })) })
  const guardar = useMutation({
    networkMode: 'always',
    mutationFn: (cuerpo: components['schemas']['GuardarCorreccionDto']) => {
      const texto = JSON.stringify(cuerpo)
      if (llave.current?.cuerpo !== texto) llave.current = { cuerpo: texto, clave: crypto.randomUUID() }
      return exigir(api.POST('/api/v1/cierres/{id}/correcciones', { params: { path: { id }, header: { 'Idempotency-Key': llave.current.clave } }, body: cuerpo }))
    },
    onSuccess: (d) => {
      clientes.setQueryData(claveDelDia(d.fecha, privadaId), d)
      void clientes.invalidateQueries({ queryKey: ['reporte-cierre'] })
      void clientes.invalidateQueries({ queryKey: claveReportePeriodo })
      void clientes.invalidateQueries({ queryKey: claveCierre })
    },
  })
  return {
    enviando: previa.isPending || guardar.isPending,
    pedirPrevia: previa.mutateAsync,
    guardar: guardar.mutateAsync,
    /** El corte, el siguiente y el día abierto. Termina cuando ya llegaron. */
    refrescar: () => clientes.invalidateQueries({ queryKey: claveCierre }),
  }
}
