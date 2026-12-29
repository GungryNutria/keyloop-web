import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'

export type Tarifa = components['schemas']['TarifaDto']
export type Configuracion = components['schemas']['ConfiguracionDto']
export type MetodoPago = Configuracion['metodosPago']['activos'][number]
export type Ciclo = components['schemas']['CicloDto']
export type Usuario = components['schemas']['UsuarioDto']
/** Los métodos de caja que una promo puede aceptar; el pago en línea nunca lleva promo y no es opción. */
export type MetodoPromo = MetodoPago
/**
 * `metodos` (keyloop-api `fix/tarjeta-sin-mes-regalo`, 0f46351): con qué métodos aplica. Opcional a propósito: una API anterior no lo
 * manda y entonces la promo aplica con todos los de caja.
 */
export type Promo = components['schemas']['PromoDto'] & { metodos?: MetodoPromo[] }
export type ListaPromos = Omit<components['schemas']['PromosDto'], 'promos'> & { promos: Promo[] }
/**
 * `portaTagGratisMetodos` y `mesRegaloMetodos` de GET /configuracion (misma rama de la API): con qué métodos aplica hoy cada promo (vacío si
 * no aplica). La caja no lee GET /promos. Una API anterior no los manda.
 */
export type MetodosPromoCaja = MetodoPago[]

export const useTarifa = (habilitado = true) => useQuery({ queryKey: ['tarifa'], enabled: habilitado, queryFn: () => exigir(api.GET('/api/v1/tarifas/vigente')) })
export const useConfiguracion = () => useQuery({ queryKey: ['configuracion'], queryFn: () => exigir(api.GET('/api/v1/configuracion')) })
export const claveCicloActual = ['ciclo-actual'] as const
/** Spec 028 (S9 a S11): el único ciclo de la privada, o `ciclo: null`. Su `id` cambia en cada guardado: no se conserva. */
export const useCicloActual = (habilitado = true) => useQuery({ queryKey: claveCicloActual, enabled: habilitado, queryFn: () => exigir(api.GET('/api/v1/ciclos/actual')) })
export const claveAccesoPadres = ['acceso-padres'] as const
/** Spec 028: estado del acceso de padres; lo leen los tres roles (`afecta` es nulo para el cajero). */
export const useAccesoPadres = (habilitado = true) =>
  useQuery({ queryKey: claveAccesoPadres, enabled: habilitado, queryFn: () => exigir(api.GET('/api/v1/configuracion/acceso-padres')) })
/** Spec 024: las promos de la privada activa y su `hoy` (la fecha en la zona de la privada). */
export const usePromos = () => useQuery({ queryKey: ['promos'], queryFn: () => exigir(api.GET('/api/v1/promos')) })
export const useUsuarios = () => useQuery({ queryKey: ['usuarios'], queryFn: () => exigir(api.GET('/api/v1/usuarios')) })

/** La privada aún no tiene ninguna tarifa: GET /tarifas/vigente responde 404 NO_ENCONTRADO. */
export const esSinTarifa = (error: unknown): boolean =>
  error instanceof ErrorDeApi && error.estado === 404 && error.error.codigo === 'NO_ENCONTRADO'

/** El mensaje en español de la API, o uno genérico. Los errores de campo se resumen en una frase. */
export function mensajeDe(error: unknown): string | null {
  if (!error) return null
  if (error instanceof ErrorDeApi) return error.error.campos?.map((c) => c.mensaje).join(' ') || error.message
  return 'Algo salió mal. Reintenta.'
}
