import { useCallback, useEffect, useState } from 'react'
import { EnLaBarra, Espera, Esperando, Marco, Problema } from '../firma-publica/piezas'
import { ErrorDeApi } from '../api/errores'
import { Leer } from '../rutas/firmas/Leer'
import { leerAviso, RegistroNoVigente, type Texto } from './api'
import type { Registro } from './registro'
import { segundosDeEspera, textoDeEspera } from './textos'

/** Un texto que no se pudo traer. */
export const SinTexto = ({ error, onReintentar }: { error: unknown; onReintentar: () => void }) => {
  const estado = error instanceof ErrorDeApi ? error.estado : 0
  if (estado === 429) return <Espera segundos={segundosDeEspera(error)} texto={textoDeEspera(error)} onReintentar={onReintentar} />
  return estado === 0 || estado >= 500 ? <Problema titulo="No hay conexión." onReintentar={onReintentar}>Revisa tu internet y reintenta.</Problema>
    : <Problema titulo="Este documento no se puede leer ahora." onReintentar={onReintentar}>Reintenta o pide ayuda en la caja.</Problema>
}

/** El aviso vigente, para leerlo antes de dar los datos. Se firma al final. */
export function LeerAviso({ registro: { token, falla }, onCerrar }: { registro: Registro; onCerrar: () => void }) {
  const [texto, setTexto] = useState<Texto | null>(null)
  const [error, setError] = useState<unknown>(null)
  const pedir = useCallback(() => { leerAviso(token).then(setTexto, (e: unknown) => { if (e instanceof RegistroNoVigente) void falla(e, ''); else setError(e) }) }, [token, falla])
  useEffect(pedir, [pedir])
  return (
    <Marco titulo="Aviso de privacidad" accion={<EnLaBarra onClick={onCerrar}>Cerrar</EnLaBarra>}>
      {texto ? <Leer texto={texto} onFinal={() => undefined} /> : error ? <SinTexto error={error} onReintentar={() => { setError(null); pedir() }} /> : <Esperando />}
    </Marco>
  )
}
