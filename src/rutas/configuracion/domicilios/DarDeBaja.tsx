import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BotonDirecto } from '../../../componentes/AccionDirecta'
import { useAccionDirecta } from '../../../lib/accionDirecta'
import { AvisoDeError } from '../../documentos/piezas'
import { darDeBaja, ocupacionDe, porQueNo, sigueAhi, useRefrescar, vaciosDe, type Fila } from './datos'
import { Mover } from './Mover'
import { Pregunta } from './piezas'
import { loDeAdentro, quienOcupa, type Ocupacion, type Vacios } from './textos'

type Paso = { es: 'confirmar'; vacios: Vacios; cambio?: boolean } | { es: 'ocupado'; por: Ocupacion } | { es: 'mover'; por: Ocupacion }

/**
 * Dar de baja (frames 5b, 7a a 7e y 7k). Con residentes se ofrece moverlos ahí mismo; vacío, se confirma con lo que tiene adentro. Un departamento con
 * residentes no se mueve: se cambian uno por uno en su ficha.
 */
export function DarDeBaja({ fila, casa, onCerrar, onHecho }: { fila: Fila; casa: string; onCerrar: () => void; onHecho: (texto: string) => void }) {
  const conResidentes = (por: Ocupacion): Paso => (fila.nivel === 'interior' ? { es: 'ocupado', por } : { es: 'mover', por })
  const [paso, setPaso] = useState<Paso>(() => (fila.residentes > 0
    ? conResidentes({ residentes: fila.residentes, tags: 0, altasEnEspera: 0 })
    : { es: 'confirmar', vacios: { calles: fila.calles ?? 0, edificios: fila.edificios ?? 0, domicilios: fila.domicilios } }))
  const refrescar = useRefrescar()
  const accion = useAccionDirecta<Vacios, true>({
    enviar: async (vistos) => { await darDeBaja(fila, vistos); return true },
    releer: async (cabeceras) => ((await sigueAhi(fila, cabeceras)) ? null : true),
    yaHecha: [],
    alTerminar: () => onHecho(`${fila.nombre} se dio de baja.`),
    alFallar: (e) => {
      void refrescar()
      const vacios = vaciosDe(e)
      const por = ocupacionDe(e)
      if (vacios) setPaso({ es: 'confirmar', vacios, cambio: true })
      else if (por) setPaso(conResidentes(por))
    },
  })

  if (paso.es === 'mover') return <Mover origen={fila} ocupacion={paso.por} onCerrar={onCerrar} onHecho={onHecho} />
  if (paso.es === 'ocupado') {
    const { residentes: n, tags } = paso.por
    // Un alta en espera no sale en la ficha del domicilio: no hay nada que ver ahí.
    const hayFicha = n > 0 || tags > 0
    return (
      <Pregunta titulo={`No se puede dar de baja ${fila.nombre}`} onCerrar={onCerrar}
        confirmar={hayFicha && <Button variant="contained" component={Link} to={`/unidad/${fila.id}`} onClick={onCerrar}>{n > 0 ? 'Ver quién vive ahí' : 'Ver el domicilio'}</Button>}>
        <Typography><strong>Hay {quienOcupa(paso.por)}.</strong></Typography>
        <Typography>{n > 0 ? `Cambia su domicilio en su ficha y después da de baja ${casa === 'casa' ? 'la casa' : 'el departamento'}. Los residentes se cambian uno por uno.`
          : tags > 0 ? 'No vive nadie ahí, pero todavía tiene TAGs. Cancélalos en la ficha de su dueño y después dalo de baja.'
            : 'Espera a que se termine, se cancele o se venza, y después dalo de baja.'}</Typography>
      </Pregunta>
    )
  }
  const adentro = loDeAdentro(paso.vacios, casa)
  const n = paso.vacios.domicilios
  const error = accion.error && !vaciosDe(accion.error) ? porQueNo(accion.error) : null
  return (
    <Pregunta titulo={`¿Dar de baja ${fila.nombre}?`} ocupado={accion.enviando} onCerrar={onCerrar}
      confirmar={<BotonDirecto color="error" enviando={accion.enviando} textoEnviando="Dando de baja…" enDuda={accion.enDuda} onClick={() => accion.enviar(paso.vacios)}>{n > 0 ? `Dar de baja con ${n === 1 ? 'su' : 'sus'} ${n.toLocaleString('es-MX')}` : 'Dar de baja'}</BotonDirecto>}>
      {paso.cambio && <Box role="alert" sx={{ fontWeight: 700 }}>Cambió lo que tiene adentro. Revisa otra vez.</Box>}
      <Typography>{adentro && <>También se dan de baja sus <strong>{adentro}</strong>. </>}No vive nadie ahí.</Typography>
      <Typography>Deja de salir en las listas. Los tickets ya emitidos no cambian.</Typography>
      {(n > 0 || fila.nivel === 'interior') && <Typography>Si después {fila.nivel === 'interior' ? 'lo agregas' : 'agregas alguno'} otra vez, regresa con lo que debía y, si estaba suspendido, sigue suspendido.</Typography>}
      {error && <AvisoDeError>{error}</AvisoDeError>}
    </Pregunta>
  )
}
