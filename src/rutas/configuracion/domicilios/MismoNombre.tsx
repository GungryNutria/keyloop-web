import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import { Campo } from '../../../componentes/Campo'
import { crearCandado } from '../../../lib/candado'
import { identidad } from '../../../lib/domicilio'
import { useViva } from '../../../lib/useViva'
import type { Calle } from '../../domicilio/datos'
import { TOCA } from '../../documentos/piezas'
import { Cuerpo, Volver, type DelPaso } from './Cuerpo'
import { editarCalle, editarEdificio, porQueNo, type Pareja } from './datos'
import { NOTA } from './piezas'
import { contar, domicilios, residentes, type Coincidencia } from './textos'

type Respuesta = 'si' | 'no'
const pareja = (c: Coincidencia): Pareja => ({ origenId: c.origen.id, destinoId: c.destino.id })
const enfocar = (x: string) => setTimeout(() => document.getElementById(x)?.focus(), 0)
/** Con el mismo nombre volvería a preguntarse; la API decide lo demás. */
const errorDeNombre = (nivel: 'calle' | 'edificio', nuevo: string, actual: string) => (!identidad(nivel, nuevo) ? 'Escribe el nombre nuevo.' : identidad(nivel, nuevo) === identidad(nivel, actual) ? 'Es el mismo nombre. Escribe otro.' : undefined)

/** Una pantalla por pareja de calles (frames 7f y 7g). Sin respuesta preelegida. */
export function MismaCalle({ coincidencia: c, calles, seDaDeBaja, onSeguir, ...paso }: DelPaso & { coincidencia: Coincidencia; calles: readonly Calle[]; seDaDeBaja: boolean; onSeguir: (mas: readonly Pareja[]) => void }) {
  const id = useId()
  const viva = useViva()
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null)
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<{ en: 'respuesta' | 'nombre'; texto: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [candado] = useState(crearCandado)
  const ocupado = paso.ocupado || guardando
  const donde = c.origen.padre ? `la de ${c.origen.padre}` : 'la que se mueve'

  const seguir = async () => {
    if (!respuesta) { setError({ en: 'respuesta', texto: 'Di si es la misma calle.' }); enfocar(`${id}-si`); return }
    if (respuesta === 'si') { onSeguir([pareja(c)]); return }
    const mal = errorDeNombre('calle', nombre, c.origen.nombre)
    if (mal) { setError({ en: 'nombre', texto: mal }); enfocar(`${id}-nombre`); return }
    if (!candado.tomar()) return
    setGuardando(true)
    try {
      await editarCalle(c.origen.id, { nombre: nombre.trim() })
      if (viva()) onSeguir([])
    } catch (e) {
      if (viva()) { setError({ en: 'nombre', texto: porQueNo(e) ?? '' }); enfocar(`${id}-nombre`) }
    } finally { candado.soltar(); if (viva()) setGuardando(false) }
  }
  const lado = (x: Coincidencia['origen'], sale: boolean) => {
    const n = calles.find((y) => y.id === x.id)?.edificios
    return (
      <Box sx={{ border: 1, borderColor: 'hairline', borderRadius: 1.5, px: 3, py: 2, minWidth: 0, overflowWrap: 'anywhere' }}>
        <Box sx={{ fontWeight: 700 }}>{x.nombre}</Box>
        <div>{x.padre ? `En ${x.padre}` : 'Sin colonia'}{sale && ' (se da de baja)'}</div>
        <Box sx={{ color: 'text.secondary' }}>{[...(n ? [contar(n, 'edificio')] : []), domicilios(x.domicilios), residentes(x.residentes)].join(' · ')}</Box>
      </Box>
    )
  }
  return (
    <Cuerpo {...paso} titulo={`${c.destino.padre ?? 'Ahí'} ya tiene una calle ${c.destino.nombre}`} apilado={respuesta === 'no'}
      pie={<><Volver disabled={guardando} onClick={paso.onVolver} /><Button variant="contained" loading={ocupado} disabled={ocupado} onClick={() => void seguir()}>{respuesta === 'no' ? 'Cambiar nombre y seguir' : 'Seguir'}</Button></>}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>{lado(c.origen, seDaDeBaja)}{lado(c.destino, false)}</Box>
      <Box>
        <Typography id={`${id}-pregunta`} sx={{ fontWeight: 700 }}>¿Es la misma calle?</Typography>
        <RadioGroup aria-labelledby={`${id}-pregunta`} value={respuesta ?? ''} onChange={(_, v) => { setRespuesta(v as Respuesta); setError(null); if (v === 'no') enfocar(`${id}-nombre`) }}>
          <FormControlLabel value="si" disabled={guardando} control={<Radio id={`${id}-si`} />} label="Sí, juntarlas en una sola" />
          <FormControlLabel value="no" disabled={guardando} control={<Radio />} label="No, son diferentes" />
        </RadioGroup>
        {error?.en === 'respuesta' && <Typography role="alert" color="error">{error.texto}</Typography>}
      </Box>
      {respuesta === 'si' && <Box role="status" sx={NOTA}>Queda una sola calle {c.destino.nombre}{c.destino.padre && ` en ${c.destino.padre}`}, con los domicilios de las dos.</Box>}
      {respuesta === 'no' && (
        <Campo id={`${id}-nombre`} etiqueta={`Nombre nuevo para ${donde}`} value={nombre} autoComplete="off" disabled={guardando} error={error?.en === 'nombre'} onChange={(e) => { setNombre(e.target.value); setError(null) }}
          helperText={error?.en === 'nombre' ? error.texto : 'No puede haber dos calles con el mismo nombre en una colonia. Este nombre se guarda al seguir, aunque después canceles.'} slotProps={{ htmlInput: { maxLength: 80 } }} />
      )}
    </Cuerpo>
  )
}

/** Los edificios que se llaman igual, en una sola lista (frame 7h). «Todos son los mismos» solo marca: se confirma con «Seguir». */
export function MismosEdificios({ coincidencias, onSeguir, ...paso }: DelPaso & { coincidencias: readonly Coincidencia[]; onSeguir: (mas: readonly Pareja[]) => void }) {
  const id = useId()
  const viva = useViva()
  const [respuestas, setRespuestas] = useState<Record<string, Respuesta>>({})
  const [nombres, setNombres] = useState<Record<string, string>>({})
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [faltan, setFaltan] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [candado] = useState(crearCandado)
  const ocupado = paso.ocupado || guardando
  const n = coincidencias.length
  const sinResponder = coincidencias.filter((c) => !respuestas[c.origen.id])
  const variasCalles = new Set(coincidencias.map((c) => c.origen.padre)).size > 1

  const seguir = async () => {
    setFaltan(sinResponder.length > 0)
    if (sinResponder[0]) { enfocar(`${id}-${sinResponder[0].origen.id}-si`); return }
    const otros = coincidencias.filter((c) => respuestas[c.origen.id] === 'no')
    const mal = Object.fromEntries(otros.flatMap((c) => { const e = errorDeNombre('edificio', nombres[c.origen.id] ?? '', c.origen.nombre); return e ? [[c.origen.id, e]] : [] }))
    setErrores(mal)
    const primero = otros.find((c) => mal[c.origen.id])
    if (primero) { enfocar(`${id}-${primero.origen.id}-nombre`); return }
    if (!candado.tomar()) return
    setGuardando(true)
    let va = ''
    try {
      // Uno por uno: si alguno falla, los anteriores ya quedaron, y guardarlos otra vez con el mismo nombre no cambia nada.
      for (const c of otros) { va = c.origen.id; await editarEdificio(va, { nombre: nombres[va]!.trim() }) }
      if (viva()) onSeguir(coincidencias.filter((c) => respuestas[c.origen.id] === 'si').map(pareja))
    } catch (e) {
      if (viva()) { setErrores({ [va]: porQueNo(e) ?? '' }); enfocar(`${id}-${va}-nombre`) }
    } finally { candado.soltar(); if (viva()) setGuardando(false) }
  }
  return (
    <Cuerpo {...paso} titulo={`${contar(n, 'edificio')} ${n === 1 ? 'se llama' : 'se llaman'} igual en las dos calles`} intro={n === 1 ? 'Di si es el mismo edificio. Si es el mismo, se juntan.' : 'Di si cada uno es el mismo edificio. Si es el mismo, se juntan.'}
      pie={<><Volver disabled={guardando} onClick={paso.onVolver} /><Button variant="contained" loading={ocupado} disabled={ocupado} onClick={() => void seguir()}>Seguir</Button></>}>
      {n > 1 && <Button variant="outlined" disabled={guardando} onClick={() => { setRespuestas(Object.fromEntries(coincidencias.map((c) => [c.origen.id, 'si']))); setFaltan(false) }} sx={{ ...TOCA, justifySelf: { sm: 'start' } }}>Todos son los mismos</Button>}
      <Box>
        {coincidencias.map((c) => {
          const x = c.origen.id
          const nombre = `${c.origen.nombre}${variasCalles && c.origen.padre ? ` de ${c.origen.padre}` : ''}`
          return (
            <Box key={x} sx={{ borderTop: 1, borderColor: 'hairline', py: 2, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 3 }}>
                <Box sx={{ minWidth: 0, flex: { xs: '1 1 100%', sm: '1 1 0' } }}>
                  <Box id={`${id}-${x}`} sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{nombre}</Box>
                  <Box sx={{ color: 'text.secondary', fontSize: 14 }}>Se mueve: {domicilios(c.origen.domicilios)} · {residentes(c.origen.residentes)}</Box>
                  <Box sx={{ color: 'text.secondary', fontSize: 14 }}>Ya está: {domicilios(c.destino.domicilios)} · {residentes(c.destino.residentes)}</Box>
                </Box>
                <RadioGroup row aria-labelledby={`${id}-${x}`} value={respuestas[x] ?? ''} onChange={(_, v) => { setRespuestas({ ...respuestas, [x]: v as Respuesta }); setFaltan(false); if (v === 'no') enfocar(`${id}-${x}-nombre`) }}>
                  <FormControlLabel value="si" disabled={guardando} control={<Radio id={`${id}-${x}-si`} />} label="Es el mismo" />
                  <FormControlLabel value="no" disabled={guardando} control={<Radio />} label="Es otro" sx={{ mr: 0 }} />
                </RadioGroup>
              </Box>
              {respuestas[x] === 'no' && (
                <Campo id={`${id}-${x}-nombre`} etiqueta={`Nombre nuevo para ${c.origen.nombre}${c.origen.padre ? ` de ${c.origen.padre}` : ''}`} value={nombres[x] ?? ''} autoComplete="off" disabled={guardando} error={!!errores[x]}
                  onChange={(e) => { setNombres({ ...nombres, [x]: e.target.value }); setErrores({ ...errores, [x]: '' }) }} helperText={errores[x] || 'Este nombre se guarda al seguir, aunque después canceles.'} slotProps={{ htmlInput: { maxLength: 40 } }} />
              )}
            </Box>
          )
        })}
      </Box>
      {faltan && sinResponder.length > 0 && <Typography role="alert" color="error">Falta contestar {sinResponder.length === 1 ? 'uno' : sinResponder.length}.</Typography>}
    </Cuerpo>
  )
}
