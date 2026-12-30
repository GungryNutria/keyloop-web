import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { cabecerasDeSondeo, useSondeoDe } from '../../api/sondeo'
import type { components } from '../../api/tipos'
import { exigir, type SesionVista } from '../../sesion/sesion'
import type { CuerpoAviso } from './textos'

type MisAvisos = components['schemas']['MisAvisosDto']

const claveAvisos = ['avisos-equipo'] as const
const claveMios = (s: SesionVista) => [...claveAvisos, 'mios', s.usuario.id, s.privadaActiva?.id] as const
const CADA_MS = 30_000

/** Los vigentes para mí. Los leen la ventana, que los sondea, y la tarjeta de Inicio. */
export function useMisAvisos(sesion: SesionVista, { sondea = false, activa = true } = {}) {
  const privadaId = sesion.privadaActiva?.id
  const mios = useQuery({
    queryKey: claveMios(sesion),
    enabled: activa && !!privadaId,
    refetchOnWindowFocus: true,
    // Nadie hizo nada: al volver la red, lo trae la siguiente vuelta del reloj, que no renueva la sesión.
    refetchOnReconnect: false,
    queryFn: async (contexto) => {
      const r = await exigir(api.GET('/api/v1/avisos-equipo/mios', { headers: cabecerasDeSondeo(contexto) }))
      // La cookie ya es de otra privada (se cambió en otra pestaña): no se guarda como si fuera de esta.
      if (r.privadaId !== privadaId) throw new Error('Los avisos son de otra privada')
      return r
    },
  })
  useSondeoDe(mios, sondea && privadaId ? CADA_MS : undefined)
  return mios
}

const PREFIJO = 'avisos.entendidos.'
/** Los que se tocaron y la API todavía no confirma. Solo sus ids, para que recargar sin red no los vuelva a mostrar. */
function sinConfirmar(clave: string): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(clave) ?? '[]') as string[]
  } catch {
    return []
  }
}
function guardarSinConfirmar(clave: string, ids: string[]) {
  try {
    if (ids.length) sessionStorage.setItem(clave, JSON.stringify(ids))
    else sessionStorage.removeItem(clave)
  } catch {
    // Sin almacenamiento, solo vive en la pantalla.
  }
}

/** Si la API sigue sin aceptarlo, se deja de insistir: cada envío cuenta como actividad y no debe mantener viva la sesión. */
const TOPE_DE_ENVIOS = 10

/**
 * «Entendido»: el aviso se quita al momento y se manda. Si no llega, se manda otra vez cuando la siguiente consulta lo siga trayendo sin entender. El
 * componente va por persona y privada: al cambiar, nada de lo pendiente se manda a nombre de otra.
 */
export function useEntendidos(sesion: SesionVista, mios: { data: MisAvisos | undefined; dataUpdatedAt: number }) {
  const clientes = useQueryClient()
  const clave = `${PREFIJO}${sesion.usuario.id}.${sesion.privadaActiva?.id}`
  const [vistos, setVistos] = useState<ReadonlySet<string>>(() => new Set(sinConfirmar(clave)))
  const envios = useRef(new Map<string, { n: number; enCamino: boolean }>())

  const mandar = async (id: string) => {
    const e = envios.current.get(id) ?? { n: 0, enCamino: false }
    if (e.enCamino || e.n >= TOPE_DE_ENVIOS) return
    envios.current.set(id, e)
    e.n++
    e.enCamino = true
    try {
      // `keepalive`: llega aunque se recargue en ese momento.
      await exigir(api.POST('/api/v1/avisos-equipo/{id}/entendido', { params: { path: { id } }, keepalive: true }))
      guardarSinConfirmar(clave, sinConfirmar(clave).filter((x) => x !== id))
      clientes.setQueryData<MisAvisos>(claveMios(sesion), (m) => m && { ...m, avisos: m.avisos.map((a) => (a.id === id ? { ...a, entendido: true } : a)) })
    } catch (err) {
      // Lo rechazó (ya no es para mí): repetirlo no cambia nada.
      if (err instanceof ErrorDeApi && err.estado >= 400 && err.estado < 500) {
        e.n = TOPE_DE_ENVIOS
        guardarSinConfirmar(clave, sinConfirmar(clave).filter((x) => x !== id))
      }
    } finally {
      e.enCamino = false
    }
  }

  const insistir = useEffectEvent(() => { for (const a of mios.data?.avisos ?? []) if (!a.entendido && vistos.has(a.id)) void mandar(a.id) })
  useEffect(() => { insistir() }, [mios.dataUpdatedAt])

  const entendido = (id: string) => {
    setVistos((v) => new Set(v).add(id))
    guardarSinConfirmar(clave, [...new Set([...sinConfirmar(clave), id])])
    void mandar(id)
  }
  return { vistos, entendido }
}

// --- administrador ---

export const useAvisosDelEquipo = (sesion: SesionVista, activa = true) =>
  useQuery({
    queryKey: [...claveAvisos, 'todos', sesion.privadaActiva?.id],
    enabled: activa && !!sesion.privadaActiva,
    refetchOnWindowFocus: true,
    queryFn: () => exigir(api.GET('/api/v1/avisos-equipo')),
  })

/**
 * La API devuelve el aviso de una llave ya usada sin comparar el cuerpo: la llave va atada a lo que se manda (patrón de `corte/datos.ts`). Reenviar lo
 * mismo no lo publica dos veces y corregirlo tras un fallo estrena otra.
 */
export function useCrearAviso(alPublicar: (cuerpo: CuerpoAviso) => void) {
  const clientes = useQueryClient()
  const llave = useRef<{ cuerpo: string; clave: string } | null>(null)
  return useMutation({
    mutationFn: (cuerpo: CuerpoAviso) => {
      const texto = JSON.stringify(cuerpo)
      if (llave.current?.cuerpo !== texto) llave.current = { cuerpo: texto, clave: crypto.randomUUID() }
      return exigir(api.POST('/api/v1/avisos-equipo', { body: cuerpo, headers: { 'Idempotency-Key': llave.current.clave } }))
    },
    // Aquí y no en `mutate`: también corre si ya se salió de la pantalla.
    onSuccess: (_, cuerpo) => { llave.current = null; alPublicar(cuerpo) },
    // También si falla: con la respuesta perdida, pudo publicarse.
    onSettled: () => void clientes.invalidateQueries({ queryKey: claveAvisos }),
  })
}

export function useRetirarAviso() {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => exigir(api.POST('/api/v1/avisos-equipo/{id}/retirar', { params: { path: { id } } })),
    onSettled: () => void clientes.invalidateQueries({ queryKey: claveAvisos }),
  })
}
