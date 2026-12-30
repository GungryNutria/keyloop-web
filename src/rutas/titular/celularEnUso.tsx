import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import Link from '@mui/material/Link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { celularValido, limpiarCelular } from '../../lib/validar'
import { exigir } from '../../sesion/sesion'

// SCRUM-84: en una privada, un celular lo usa un solo titular activo. Se avisa en el campo antes de guardar; decide la API (409). Solo en la caja: el
// registro público no debe decir que un número existe.

export const MSG_EN_USO = 'Ese número ya está en uso.'
/** Lejos del campo: «número» se confundiría con el del TAG. */
export const TELEFONO_EN_USO = 'El teléfono ya está en uso.'
/** Quién lo tiene, si se sabe. */
export interface EnUso { titularId?: string; titular?: string }

const texto = (x: unknown) => (typeof x === 'string' && x ? x : undefined)
/** Lo que dice el 409 `CELULAR_EN_USO`; `null` si es otro error. */
export const rechazoPorCelular = (e: unknown): EnUso | null =>
  e instanceof ErrorDeApi && e.error.codigo === 'CELULAR_EN_USO' ? { titularId: texto(e.error.detalles?.titularId), titular: texto(e.error.detalles?.titular) } : null

const CLAVE = 'celular-en-uso'
/** Sin respuesta en este tiempo se sigue: la consulta es un aviso y no detiene a nadie. */
const ESPERA_MS = 4_000
const consultaDe = (numero: string, excepto: string | undefined) => ({
  queryKey: [CLAVE, numero, excepto ?? null],
  retry: false as const,
  networkMode: 'always' as const,
  gcTime: 0,
  queryFn: async (): Promise<EnUso | null> => {
    const { resultados } = await exigir(api.GET('/api/v1/busqueda', { params: { query: { q: numero } }, signal: AbortSignal.timeout(ESPERA_MS) }))
    const otro = resultados.find((r) => r.coincide === 'celular' && r.titularId && r.titularId !== excepto)
    return otro ? { titularId: otro.titularId!, titular: otro.titularNombre ?? otro.titulo } : null
  },
})

/**
 * Si otro titular ya tiene el número, en cuanto está completo. `propio`: el que ya tenía, que no se revisa. `dicho`: el que la API acaba de rechazar en otra
 * pantalla, por si la consulta falla. `activo`: el campo se está usando.
 */
export function useCelularEnUso(escrito: string, { excepto, propio, dicho, activo = true }: { excepto?: string; propio?: string | null; dicho?: string; activo?: boolean } = {}) {
  const clientes = useQueryClient()
  const numero = celularValido(escrito) ? limpiarCelular(escrito) : ''
  const consulta = consultaDe(numero, excepto)
  const seRevisa = activo && numero !== '' && numero !== propio
  // Se corrige en la otra pestaña: al regresar no hay que volver a escribirlo.
  const { data, isFetching } = useQuery({ ...consulta, enabled: seRevisa, refetchOnWindowFocus: 'always' })
  return {
    enUso: numero === '' ? null : data ?? (data === undefined && numero === dicho ? {} : null),
    /** Todavía no contesta. Si falló, no se espera otra vez. */
    porSaber: seRevisa && data === undefined && isFetching,
    /** Espera la que va en camino; `null` si está libre o no se pudo saber. */
    revisar: (): Promise<EnUso | null> => clientes.fetchQuery(consulta).catch(() => null),
    /** Si la API lo rechazó por esto, lo deja dicho en el campo. */
    rechazo: (e: unknown): boolean => {
      const de = rechazoPorCelular(e)
      if (de) clientes.setQueryData(consulta.queryKey, de)
      return de !== null
    },
  }
}

/** La ficha se abre en otra pestaña: aquí hay algo a medio escribir. */
export function VerFichaDe({ de }: { de: EnUso }) {
  if (!de.titularId || !de.titular) return null
  return (
    <Link href={`/titular/${de.titularId}`} target="_blank" rel="noopener" color="inherit" sx={{ display: 'inline-flex', alignItems: 'center', minHeight: { xs: 44, md: 24 }, fontWeight: 600, textDecorationColor: 'currentColor', overflowWrap: 'anywhere' }}>
      <span>Ver ficha de {de.titular}</span>
      <OpenInNewIcon aria-hidden="true" sx={{ fontSize: 16, ml: 0.5, flexShrink: 0 }} />
    </Link>
  )
}

/** Bajo el campo del teléfono. */
export const AvisoEnUso = ({ de }: { de: EnUso }) => <>{MSG_EN_USO} <VerFichaDe de={de} /></>
