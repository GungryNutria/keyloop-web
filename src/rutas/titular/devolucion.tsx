import { useState } from 'react'
import { CamposDevolucion } from '../../componentes/CamposDevolucion'
import { cuerpoDeDevolucion, decisionPedida, erroresDeDevolucion, hayError, montoADevolver, preguntaDevolucion, type Devolucion, type ErroresDeDevolucion } from '../../lib/anulacion'

/** Al primer campo con error, en el orden de la pantalla. */
function enfocarError(e: ErroresDeDevolucion) {
  const id = e.devuelve ? 'devolucion-si' : e.monto ? 'devolucion-monto' : e.metodo ? 'devolucion-metodo-efectivo' : null
  if (id) document.getElementById(id)?.focus()
}

/**
 * Spec 043: la devolución al anular, con sus campos y su revisión. La usan el formulario del cajero, el del administrador y quien autoriza
 * (`pedida`: lo que se pidió; sin ella, la captura él). Los errores salen al enviar.
 */
export function useDevolucion(t: { metodo: string; totalCentavos: number }, pedida?: Devolucion | null, enRenglon = false) {
  const inicial = () => decisionPedida(pedida, t.totalCentavos, t.metodo)
  const [d, setD] = useState(inicial)
  const [errores, setErrores] = useState<ErroresDeDevolucion>({})
  // Lo que se propone sale de lo cobrado: si el ticket llega después (o cambió), se vuelve a proponer con él.
  const cobrado = `${t.metodo} ${t.totalCentavos}`
  const [propuestoDe, setPropuestoDe] = useState(cobrado)
  if (propuestoDe !== cobrado) { setPropuestoDe(cobrado); setD(inicial()); setErrores({}) }
  const pregunta = preguntaDevolucion(t)
  return {
    /** Lo que se devolvería; 0 si no, o si todavía no hay un monto que valga. */
    monto: pregunta ? montoADevolver(d, t.totalCentavos) : 0,
    contestada: !pregunta || d.devuelve !== null,
    campos: pregunta ? <CamposDevolucion total={t.totalCentavos} d={d} errores={errores} enRenglon={enRenglon} onCambio={(x) => { setD(x); setErrores({}) }} /> : null,
    /** El cuerpo para la API, o `null` si falta algo: el foco va a lo primero. */
    revisar: () => {
      const e = pregunta ? erroresDeDevolucion(d, t.totalCentavos) : {}
      setErrores(e)
      if (!hayError(e)) return cuerpoDeDevolucion(d, t)
      enfocarError(e)
      return null
    },
    limpiar: () => { setD(inicial()); setErrores({}) },
  }
}
