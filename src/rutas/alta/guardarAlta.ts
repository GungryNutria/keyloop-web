import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { enDuda } from '../../lib/accionDirecta'
import { crearCandado } from '../../lib/candado'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { yaGuardadaEn } from './documentosDelAlta'
import { siVencio } from '../preRegistro/datos'
import { faltanAlDarDeAlta } from './reglasDocumentos'
import type { Ficha } from '../titular/datos'

export type CuerpoAlta = components['schemas']['CrearTitularDto']

/** Lo que se dice cuando no se sabe si el alta se guardó (spec 038, fix A). `reintentar` y `enCurso`: textos pendientes del OK del Chief. */
export const AVISO_ALTA = {
  /** Con los mismos datos: la llave es la misma y la API no crea a otra persona. */
  reintentar: 'No sabemos si se guardó. Vuelve a darle Guardar: no se repetirá.',
  /** 409 `SOLICITUD_EN_CURSO`: sale del índice único de la llave, así que el envío anterior ya quedó guardado; repetirlo devuelve su ficha. */
  enCurso: 'Esta alta ya se guardó. Vuelve a darle Guardar para abrir su ficha.',
  /** Con los datos cambiados: es otra alta, y la primera pudo quedar guardada. */
  buscar: 'No sabemos si se guardó. Busca al titular antes de guardar otra vez.',
} as const

const EN_CURSO = 'SOLICITUD_EN_CURSO'
/** La API contestó sobre este cuerpo: no se guardó. Un 401, un 403 o el 409 `ELEGIR_PRIVADA` llegan antes de mirar la llave y no dicen nada del envío anterior. */
const noSeGuardo = (e: ErrorDeApi) => [400, 409, 410, 422].includes(e.estado) && ![EN_CURSO, 'ELEGIR_PRIVADA'].includes(e.error.codigo)

/**
 * `POST /titulares` con `Idempotency-Key`. La API devuelve la ficha de una llave ya usada sin comparar el cuerpo, así que cada cuerpo lleva
 * la suya (como en `useRegistrarGasto`): reenviar lo mismo no duplica y editar un dato estrena llave. Aquí se guardan todas, no solo la
 * última: quien edita y luego deja los datos como estaban vuelve a la llave del primer envío.
 */
export function useGuardarAlta(alGuardar: (f: Ficha) => void, preRegistro?: string) {
  const llaves = useRef(new Map<string, string>())
  // Los cuerpos enviados de los que no se sabe si se guardaron.
  const [dudas, setDudas] = useState<readonly string[]>([])
  // Un clic, un envío; y sin red falla en el momento.
  const [candado] = useState(crearCandado)
  const guardar = useMutation({
    networkMode: 'always',
    mutationFn: (cuerpo: CuerpoAlta) => {
      const texto = JSON.stringify(cuerpo)
      const llave = llaves.current.get(texto) ?? crypto.randomUUID()
      llaves.current.set(texto, llave)
      return exigir(api.POST('/api/v1/titulares', { params: { header: { 'Idempotency-Key': llave } }, body: cuerpo })).catch(siVencio(preRegistro))
    },
    onSuccess: alGuardar,
    onError: (e, cuerpo) => {
      const texto = JSON.stringify(cuerpo)
      if (e instanceof ErrorDeApi && noSeGuardo(e)) setDudas((d) => d.filter((x) => x !== texto))
      else if (e instanceof ErrorDeApi && (enDuda(e) || e.error.codigo === EN_CURSO)) setDudas((d) => (d.includes(texto) ? d : [...d, texto]))
      candado.soltar()
    },
  })
  const error = guardar.error
  const enCurso = error instanceof ErrorDeApi && error.error.codigo === EN_CURSO

  return {
    error,
    guardando: guardar.isPending,
    guardar: (cuerpo: CuerpoAlta) => { if (candado.tomar()) guardar.mutate(cuerpo) },
    /** Spec 050: 422 `DOCUMENTOS_REQUERIDOS`, con lo que falta; no se guardó nada. */
    faltan: faltanAlDarDeAlta(error),
    /** Spec 050: 409 `ALTA_YA_REGISTRADA`, la ancla ya es de un alta guardada: el id de ese titular. */
    guardadaEn: yaGuardadaEn(error),
    /** Al regresar a subir lo que faltaba, el rechazo ya no aplica. */
    olvidarRechazo: () => { if (faltanAlDarDeAlta(guardar.error)) guardar.reset() },
    /** El último rechazo de la API, con su mensaje; `null` si lo que pasó es que no se sabe. */
    rechazo: enCurso || (error instanceof ErrorDeApi && enDuda(error)) ? null : mensajeDe(error),
    /** Qué decir de lo que está en duda, según lo que se enviaría ahora. */
    aviso: (cuerpo: CuerpoAlta): string | null => {
      if (guardar.isPending || dudas.length === 0) return null
      const texto = JSON.stringify(cuerpo)
      if (dudas.some((x) => x !== texto)) return AVISO_ALTA.buscar
      return enCurso ? AVISO_ALTA.enCurso : AVISO_ALTA.reintentar
    },
  }
}
