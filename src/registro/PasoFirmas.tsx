import Box from '@mui/material/Box'
import { useState } from 'react'
import { Accion, Renglon } from '../rutas/documentos/Renglon'
import { FIRMA } from '../rutas/firmas/textos'
import { terminar, type ClaseFirma, type Vista } from './api'
import { HOJA, MarcoDePaso, type Fallo } from './Marcos'
import type { Registro } from './registro'
import { bloqueoDeFirmas, detalleDeFirma, firmasDe } from './textos'

/** Frames 32, 35 y 37. Hasta tocar «Terminar» no hay código. */
export function PasoFirmas({ registro, foco, enviar, onFirmar, onAtras }: {
  registro: Registro; foco: string | null; enviar: (guardar: () => Promise<Vista>, onFallo: (e: unknown) => Promise<void>) => Promise<void>; onFirmar: (c: ClaseFirma) => void; onAtras: () => void
}) {
  const [fallo, setFallo] = useState<Fallo | null>(null)
  const [guardando, setGuardando] = useState(false)
  const alTerminar = async () => {
    setFallo(null)
    setGuardando(true)
    await enviar(() => terminar(registro.token), async (e) => {
      const texto = await registro.falla(e, 'Terminar')
      if (texto) setFallo({ titulo: 'No se pudo terminar.', texto })
    })
    setGuardando(false)
  }
  return (
    <MarcoDePaso registro={registro} paso="firmas" foco={foco} siguiente="Terminar" bloqueo={bloqueoDeFirmas(registro.vista)} fallo={fallo} guardando={guardando} onSiguiente={() => void alTerminar()} onAtras={onAtras}>
      <div>Lee cada documento y fírmalo con el dedo.</div>
      <Box sx={{ ...HOJA, '& > :first-of-type': { borderTop: 0 } }}>
        {firmasDe(registro.vista).map((r) => {
          const otraVez = r.motivo === 'DATOS_CAMBIARON' || r.motivo === 'VERSION_NUEVA'
          return (
            <Renglon key={r.clase} nombre={FIRMA[r.clase].corto} idFoco={`firma-${r.clase}`} titulo={FIRMA[r.clase].corto} listo={!r.motivo} falta={r.motivo === 'SIN_FIRMAR'} nota={otraVez ? 'Vuelve a firmar' : undefined} enFicha={false} detalle={detalleDeFirma(r)}
              acciones={r.motivo && <Accion enFicha={false} apagado={guardando} principal etiqueta={`Leer y firmar ${FIRMA[r.clase].el}`} onClick={() => onFirmar(r.clase)}>Leer y firmar</Accion>} />
          )
        })}
      </Box>
    </MarcoDePaso>
  )
}
