import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { ErrorDeApi } from '../../../api/errores'
import { useAviso } from '../../../componentes/Avisos'
import { Campo } from '../../../componentes/Campo'
import { crearCandado } from '../../../lib/candado'
import { useViva } from '../../../lib/useViva'
import { api } from '../../../api/cliente'
import { exigir } from '../../../sesion/sesion'
import { CLAVE_CORTA, CLAVE_NO_SIRVE, crearCalle, crearCasa, crearColonia, crearEdificio, porQueNo, useRefrescar, type Nivel } from './datos'
import { Advertencia, DentroDelFraccionamiento, Formulario } from './piezas'

interface Nombrado { id: string; nombre: string }
/** Dónde se agrega. `suelta`: una casa sin edificio en una calle que sí los tiene. */
export interface Lugar { colonia?: Nombrado | null; calle?: Nombrado; edificio?: Nombrado | null; suelta?: boolean }

const TOPE: Record<Nivel, number> = { colonia: 80, calle: 80, edificio: 40, interior: 40 }
const VACIO: Record<Nivel, string> = { colonia: 'Escribe la colonia.', calle: 'Escribe la calle.', edificio: 'Escribe el edificio o torre.', interior: 'Escribe el número o nombre.' }

/** Lo que la persona debe saber antes de agregar la primera colonia o el primer edificio (contrato, sección 9). */
function AvisoDelPrimero({ que, calle, hayCalles, haySueltas }: { que: Nivel; calle?: string; hayCalles: boolean; haySueltas: boolean }) {
  if (que === 'colonia') return (
    <Advertencia>
      <Typography sx={{ fontWeight: 700 }}>Es la primera colonia de esta privada.</Typography>
      {hayCalles && <Typography>Las calles que ya están quedan en «Sin colonia» hasta que las muevas. No cambian sus domicilios ni sus residentes.</Typography>}
      <Typography>Desde ahora, la caja pedirá la colonia al agregar una calle, y al importar residentes ya no se crean domicilios: tienen que existir aquí.</Typography>
    </Advertencia>
  )
  return (
    <Advertencia>
      <Typography sx={{ fontWeight: 700 }}>Es el primer edificio de {calle}.</Typography>
      <Typography>Desde ahora, en esta calle la caja solo agrega departamentos dentro de un edificio.{haySueltas && ' Las casas que ya están no cambian: quedan en «Casas sin edificio» y se siguen eligiendo.'}</Typography>
    </Advertencia>
  )
}

/** Una casa que estuvo dada de baja regresa con su historia. La respuesta no lo dice: se lee su ficha. */
async function siRegreso(id: string, nombre: string): Promise<string | null> {
  const u = await exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id } } })).catch(() => null)
  if (!u || !(u.titulares.length || u.casa?.pagadoHasta || u.casa?.suspendido)) return null
  const debe = (u.casa?.mesesAtraso ?? 0) > 0
  const suspendida = !!u.casa?.suspendido?.vigente
  const con = [debe && 'con lo que debía', suspendida && 'suspendido'].filter(Boolean).join(' y ')
  return `${nombre} ya había estado aquí: regresó ${con || 'con su historia'}.`
}

export function Agregar({ que, casa, lugar, primero, hayCalles = false, haySueltas = false, enPanel, onCerrar, onAgregado }: {
  que: Nivel
  /** Cómo se le dice al último nivel: «departamento» o «casa». */
  casa: 'departamento' | 'casa'
  lugar: Lugar
  primero: boolean
  hayCalles?: boolean
  haySueltas?: boolean
  enPanel: boolean
  /** Sin él, el panel está fijo. */
  onCerrar?: () => void
  onAgregado: () => void
}) {
  const [nombre, setNombre] = useState('')
  const [dentro, setDentro] = useState<boolean | null>(null)
  // Casi siempre vacía: la genera el servidor. Sirve para volver a poner una calle con la clave que tenían sus casas (guía de restauración).
  const [clave, setClave] = useState('')
  const [errorClave, setErrorClave] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [candado] = useState(crearCandado)
  const [vez, setVez] = useState(0)
  const viva = useViva()
  const avisar = useAviso()
  const refrescar = useRefrescar()
  const cosa = que === 'interior' ? casa : que
  const nuevo = cosa === 'departamento' || cosa === 'edificio' ? 'Nuevo' : 'Nueva'
  const idNombre = `agregar-${que}`

  const enviar = async () => {
    const x = nombre.trim()
    if (!x) { setError(VACIO[que]); document.getElementById(idNombre)?.focus(); return }
    const claveCorta = clave.trim().toUpperCase()
    if (claveCorta && !CLAVE_CORTA.test(claveCorta)) { setErrorClave(CLAVE_NO_SIRVE); document.getElementById(`${idNombre}-clave`)?.focus(); return }
    if (!candado.tomar()) return
    setOcupado(true)
    setError(null)
    try {
      let regreso: string | null = null
      if (que === 'colonia') await crearColonia(x)
      else if (que === 'calle') await crearCalle({ nombre: x, ...(claveCorta ? { claveCorta } : {}), ...(lugar.colonia ? { coloniaId: lugar.colonia.id } : {}) })
      else if (que === 'edificio') await crearEdificio(lugar.calle!.id, { nombre: x, dentroFraccionamiento: dentro })
      else {
        const u = await crearCasa({ calleId: lugar.calle!.id, interior: x, ...(lugar.edificio ? { edificioId: lugar.edificio.id } : lugar.suelta ? { sinEdificio: true } : {}) })
        regreso = await siRegreso(u.id, x)
      }
      void refrescar()
      if (!viva()) return
      avisar(regreso ?? `Se agregó ${x}.`)
      setNombre('')
      setDentro(null)
      setClave('')
      setVez(vez + 1)
      onAgregado()
    } catch (e) {
      // Sin respuesta pudo guardarse, y con un 409 o un 404 la lista que se ve ya es vieja.
      if (e instanceof ErrorDeApi) void refrescar()
      if (viva()) setError(porQueNo(e))
    } finally { candado.soltar(); if (viva()) setOcupado(false) }
  }
  // Quien agrega varios sigue escribiendo; quien se equivocó corrige.
  useEffect(() => { if ((vez || error) && !ocupado) document.getElementById(idNombre)?.focus() }, [vez, error, ocupado, idNombre])

  return (
    <Formulario titulo={`${nuevo} ${cosa}${lugar.suelta ? ' sin edificio' : ''}`} enPanel={enPanel} destacado={enPanel && !!onCerrar} ocupado={ocupado} guardar={`Agregar ${cosa}`} cerrar="Volver" onCerrar={onCerrar} onEnviar={() => void enviar()}
      donde={[lugar.edificio?.nombre, lugar.calle?.nombre, lugar.colonia?.nombre].filter(Boolean).join(', ') || undefined}>
      {primero && <AvisoDelPrimero que={que} calle={lugar.calle?.nombre} hayCalles={hayCalles} haySueltas={haySueltas} />}
      <Campo id={idNombre} etiqueta="Nombre" value={nombre} autoFocus={!enPanel || !!onCerrar} autoComplete="off" disabled={ocupado} error={!!error} onChange={(e) => { setNombre(e.target.value); setError(null) }}
        helperText={error ?? (que === 'interior' ? (casa === 'casa' ? 'Por ejemplo: 12 o Casa 12.' : 'Por ejemplo: 204 o Casa 12.') : que === 'edificio' ? 'Por ejemplo: Torre 5.' : `Sin la palabra «${que}».`)} slotProps={{ htmlInput: { maxLength: TOPE[que] } }} />
      {que === 'calle' && <Campo id={`${idNombre}-clave`} etiqueta="Clave corta (opcional)" value={clave} autoComplete="off" disabled={ocupado} error={!!errorClave} onChange={(e) => { setClave(e.target.value); setErrorClave(null) }}
        helperText={errorClave ?? 'Déjala vacía y se genera sola.'} slotProps={{ htmlInput: { maxLength: 10 } }} />}
      {que === 'edificio' && <DentroDelFraccionamiento valor={dentro} onCambiar={setDentro} disabled={ocupado} />}
    </Formulario>
  )
}
