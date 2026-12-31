import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { ErrorDeApi } from '../../../api/errores'
import { Campo } from '../../../componentes/Campo'
import { crearCandado } from '../../../lib/candado'
import { useViva } from '../../../lib/useViva'
import { CampoDeNivel } from '../../domicilio/CampoDeNivel'
import type { Calle, Colonia } from '../../domicilio/datos'
import { TOCA } from '../../documentos/piezas'
import { CLAVE_CORTA, CLAVE_NO_SIRVE, codigoDe, editarCalle, editarCasa, editarColonia, editarEdificio, porQueNo, useRefrescar, type Fila } from './datos'
import { DentroDelFraccionamiento, Formulario } from './piezas'
import { domicilios } from './textos'

export interface Destino { nivel: 'colonia' | 'calle'; id: string; nombre: string }

/** Editar un renglón (frames 4d, 4f y 7j). Cambiar de colonia o de calle no se guarda aquí: abre «Mover» con lo que pasaría. */
export function Editar({ fila, donde, colonias, calles, enPanel, onCerrar, onGuardada, onMover, onJuntar }: {
  fila: Fila
  donde?: string
  colonias: readonly Colonia[]
  calles: readonly Calle[]
  enPanel: boolean
  onCerrar: () => void
  onGuardada: () => void
  onMover: (d: Destino, nombre: string) => void
  /** «Mover sus domicilios a otra calle». */
  onJuntar: () => void
}) {
  const [nombre, setNombre] = useState(fila.nombre)
  const [clave, setClave] = useState(fila.claveCorta ?? '')
  const [dentro, setDentro] = useState(fila.dentro ?? null)
  const [padre, setPadre] = useState(fila.nivel === 'calle' ? fila.coloniaId ?? null : fila.calleId ?? null)
  const [errores, setErrores] = useState<{ nombre?: string; clave?: string }>({})
  const [ocupado, setOcupado] = useState(false)
  const [candado] = useState(crearCandado)
  const viva = useViva()
  const refrescar = useRefrescar()

  const esCalle = fila.nivel === 'calle'
  const cambiaPadre = esCalle ? padre !== (fila.coloniaId ?? null) : fila.nivel === 'edificio' && padre !== fila.calleId
  const conDomicilios = fila.domicilios > 0
  const x = nombre.trim()
  const claveNueva = clave.trim().toUpperCase()
  const cambiaNombre = x !== fila.nombre
  const cambiaClave = esCalle && !conDomicilios && claveNueva !== fila.claveCorta
  const cambiaDentro = fila.nivel === 'edificio' && dentro !== (fila.dentro ?? null)

  const enviar = async () => {
    const e = { ...(x ? {} : { nombre: 'Escribe el nombre.' }), ...(cambiaClave && !CLAVE_CORTA.test(claveNueva) ? { clave: CLAVE_NO_SIRVE } : {}) }
    setErrores(e)
    if (e.nombre || e.clave || !candado.tomar()) return
    setOcupado(true)
    try {
      if (fila.nivel === 'colonia') { if (cambiaNombre) await editarColonia(fila.id, x) }
      else if (esCalle) { if (cambiaNombre || cambiaClave) await editarCalle(fila.id, { ...(cambiaNombre ? { nombre: x } : {}), ...(cambiaClave ? { claveCorta: claveNueva } : {}) }) }
      else if (fila.nivel === 'edificio') { if (cambiaNombre || cambiaDentro) await editarEdificio(fila.id, { ...(cambiaNombre ? { nombre: x } : {}), ...(cambiaDentro ? { dentroFraccionamiento: dentro } : {}) }) }
      else if (cambiaNombre) await editarCasa(fila.id, x)
      if (cambiaNombre || cambiaClave || cambiaDentro) void refrescar()
      if (!viva()) return
      if (cambiaPadre) {
        const d = (esCalle ? colonias : calles).find((y) => y.id === padre)!
        onMover({ nivel: esCalle ? 'colonia' : 'calle', id: d.id, nombre: d.nombre }, x)
      } else if (cambiaNombre || cambiaClave || cambiaDentro) onGuardada()
      else onCerrar()
    } catch (err) {
      if (err instanceof ErrorDeApi) void refrescar()
      if (!viva()) return
      if (codigoDe(err) === 'CALLE_CON_UNIDADES') setErrores({ clave: 'No se puede cambiar: ya tiene domicilios.' })
      else setErrores({ nombre: porQueNo(err) ?? undefined })
    } finally { candado.soltar(); if (viva()) setOcupado(false) }
  }
  useEffect(() => { if (!ocupado && (errores.nombre || errores.clave)) document.getElementById(errores.nombre ? 'editar-nombre' : 'editar-clave')?.focus() }, [errores, ocupado])

  const dePadre = esCalle ? colonias : calles
  const elegido = dePadre.find((y) => y.id === padre)
  const variasColonias = colonias.length > 0
  return (
    <Formulario titulo={`Editar ${fila.nombre}`} donde={donde && `En ${donde}`} enPanel={enPanel} destacado ocupado={ocupado} guardar={cambiaPadre ? 'Ver cómo queda' : 'Guardar cambios'} onCerrar={onCerrar} onEnviar={() => void enviar()}>
      <Campo id="editar-nombre" etiqueta="Nombre" value={nombre} autoFocus autoComplete="off" disabled={ocupado} error={!!errores.nombre} helperText={errores.nombre ?? (fila.nivel === 'interior' ? 'Sus residentes, TAGs y pagos se quedan con él.' : 'Al cambiarlo se actualiza en todos sus domicilios.')}
        onChange={(e) => { setNombre(e.target.value); setErrores({}) }} slotProps={{ htmlInput: { maxLength: fila.nivel === 'colonia' || esCalle ? 80 : 40 } }} />
      {((esCalle && variasColonias) || fila.nivel === 'edificio') && (
        <Box>
          {/* Enter elige en la lista; no manda el formulario a medias. */}
          <Box onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}>
            <CampoDeNivel nivel={esCalle ? 'colonia' : 'calle'} id="editar-padre" cargando={false} fallo={false} onReintentar={() => undefined} bloqueado={null} onElegir={setPadre}
              opciones={dePadre.map((y) => ({ id: y.id, nombre: y.nombre, ...(!esCalle && 'colonia' in y && y.colonia ? { derecha: y.colonia as string } : {}) }))}
              valor={elegido ? { id: elegido.id, nombre: elegido.nombre } : null} ayuda={esCalle && !padre ? 'Todavía no tiene colonia.' : undefined} />
          </Box>
          {cambiaPadre && <Typography variant="body2" role="status" sx={{ mt: 1 }}>Se mueve con {conDomicilios ? `${fila.domicilios === 1 ? 'su' : 'sus'} ${domicilios(fila.domicilios)}` : 'todo lo que tiene'}. Antes de moverl{esCalle ? 'a' : 'o'} verás cómo queda.</Typography>}
        </Box>
      )}
      {esCalle && (
        <Campo id="editar-clave" etiqueta="Clave corta" value={clave} disabled={ocupado} error={!!errores.clave} onChange={(e) => { setClave(e.target.value); setErrores({}) }}
          helperText={errores.clave ?? (conDomicilios ? 'No se puede cambiar: ya tiene domicilios.' : 'Con ella empieza la clave de sus domicilios.')}
          slotProps={{ htmlInput: { maxLength: 10, readOnly: conDomicilios }, ...(conDomicilios ? { input: { sx: { bgcolor: 'paper' } } } : {}) }} />
      )}
      {fila.nivel === 'edificio' && <DentroDelFraccionamiento valor={dentro} onCambiar={setDentro} disabled={ocupado} />}
      {esCalle && (conDomicilios || (fila.edificios ?? 0) > 0) && calles.length > 1 && <Button variant="text" disabled={ocupado} onClick={onJuntar} sx={{ ...TOCA, justifySelf: 'start', px: 2 }}>Mover sus domicilios a otra calle</Button>}
    </Formulario>
  )
}
