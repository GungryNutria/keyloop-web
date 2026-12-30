import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { Campo } from '../../componentes/Campo'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { crearCandado } from '../../lib/candado'
import { enPalabras, identidad, NIVELES, yaEsta, type Nivel } from '../../lib/domicilio'
import { MISMO_IMPULSO_MS } from '../../lib/impulso'
import { useViva } from '../../lib/useViva'
import { mensajeDe } from '../configuracion/datos'
import { AvisoDeError, TOCA, TOCA_EN_EL_PIE } from '../documentos/piezas'
import { ETIQUETA } from './CampoDeNivel'
import { agregar, domicilioDe, useListas, type Calle, type Colonia, type CuerpoCrear, type EdificiosDeCalle, type UnidadDeCalle, type UnidadElegida } from './datos'

const TITULO: Record<Nivel, string> = { colonia: 'Agregar una colonia', calle: 'Agregar una calle', edificio: 'Agregar un edificio', interior: 'Agregar un departamento o casa' }
const AYUDA: Record<Nivel, string> = { colonia: 'Sin la palabra «colonia»', calle: 'Sin la palabra «calle»', edificio: 'Por ejemplo: Torre 5', interior: 'Por ejemplo: 204 o Casa 12' }
const VACIO: Record<Nivel, string> = { colonia: 'Escribe la colonia.', calle: 'Escribe la calle.', edificio: 'Escribe el edificio o torre.', interior: 'Escribe el departamento o casa.' }
// Los topes de `CrearUnidadDto`.
const MAXIMO: Record<Nivel, number> = { colonia: 80, calle: 80, edificio: 40, interior: 40 }
// Los `campos` del 400 de la API.
const DE_LA_API: Record<string, Nivel> = { coloniaId: 'colonia', colonia: 'colonia', calleId: 'calle', calle: 'calle', edificioId: 'edificio', edificio: 'edificio', interior: 'interior' }
const femenino = (n: Nivel) => n === 'colonia' || n === 'calle'

interface Nombrado { id: string; nombre: string }
type Textos = Record<Nivel, string>
interface Hallazgo { nivel: Nivel; igual: Nombrado | null; parecidos: Nombrado[]; nota?: string }

/** Agregar lo que no está en las listas (spec 058, frames 2b a 2d): el nivel que falta y los de abajo. Nada se guarda si ya existe: se ofrece usarlo. */
export function AgregarDomicilio({ nivel, texto, usaColonias, usaEdificios, colonias, calles, colonia, calle, edificio, edificios, unidades, onCerrar, onUsar, onExistente, onAgregada }: {
  /** Donde no se encontró, y lo que se había escrito ahí. */
  nivel: Nivel
  texto: string
  usaColonias: boolean
  usaEdificios: boolean
  colonias: readonly Colonia[]
  /** Todas las de la privada: una sin colonia también cuenta como repetida. */
  calles: readonly Calle[]
  /** Lo ya elegido arriba. */
  colonia: Nombrado | null
  calle: Calle | null
  edificio: Nombrado | null
  edificios: EdificiosDeCalle['edificios']
  unidades: readonly UnidadDeCalle[]
  onCerrar: () => void
  onUsar: (nivel: Nivel, id: string) => void
  onExistente: (u: UnidadElegida) => void
  onAgregada: (u: UnidadElegida) => void
}) {
  const id = useId()
  const completo = useDialogoCompleto()
  const viva = useViva()
  const { deAhora, releer } = useListas()
  // Una calle nueva necesita su colonia; un departamento sin edificio, dentro de una privada que sí los usa, se puede agregar con uno nuevo.
  const desde: Nivel = nivel === 'calle' && usaColonias && !colonia ? 'colonia' : nivel === 'interior' && usaEdificios && !edificio ? 'edificio' : nivel
  const campos = NIVELES.slice(NIVELES.indexOf(desde)).filter((n) => (n === 'colonia' ? usaColonias : n === 'edificio' ? usaEdificios : true))
  const edificioOpcional = !calle || !calle.edificios
  // Venía de «Sin edificio»: la API no acepta otra casa suelta en una calle con edificios.
  const casaSuelta = nivel === 'interior' && !edificio && !!calle?.edificios
  const [t, setT] = useState<Textos>(() => ({ colonia: '', calle: '', edificio: '', interior: '', [nivel]: texto.slice(0, MAXIMO[nivel]) }))
  const [errores, setErrores] = useState<Partial<Textos>>({})
  const [general, setGeneral] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [candado] = useState(crearCandado)
  // La casa que la API dice que ya está, con su domicilio de verdad: no se supone que es el que se escribió.
  const [existente, setExistente] = useState<UnidadElegida | null>(null)
  // A lo que se contestó «No, es diferente».
  const [distintos, setDistintos] = useState<readonly string[]>([])
  const [abiertoEn] = useState(() => performance.now())
  const aviso = useRef<HTMLDivElement>(null)

  const buscarIguales = (x: Textos, l: { colonias: readonly Colonia[]; calles: readonly Calle[] }, diferentes: readonly string[]): Hallazgo | null => {
    for (const n of campos) {
      if (!x[n].trim()) continue
      const deAqui: readonly Nombrado[] = n === 'colonia' ? l.colonias
        : n === 'calle' ? l.calles.filter((c) => !usaColonias || !c.coloniaId || c.coloniaId === colonia?.id)
          : n === 'edificio' ? (calle ? edificios : [])
            : calle && (edificio || !x.edificio.trim()) ? unidades.map((u) => ({ id: u.id, nombre: u.interior })) : []
      const h = yaEsta(n, deAqui, x[n])
      const sinColonia = (o: Nombrado | undefined) => n === 'calle' && usaColonias && !!o && !l.calles.find((c) => c.id === o.id)?.coloniaId
      if (h.igual) return { nivel: n, ...h, ...(sinColonia(h.igual) ? { nota: 'Todavía no tiene colonia.' } : {}) }
      if (h.parecidos.length && !diferentes.includes(`${n} ${identidad(n, x[n])}`)) return { nivel: n, ...h, ...(sinColonia(h.parecidos[0]) ? { nota: 'Todavía no tiene colonia.' } : {}) }
    }
    return null
  }
  const [hallazgo, setHallazgo] = useState<Hallazgo | null>(() => buscarIguales(t, { colonias, calles }, []))
  // El primer campo vacío. Con todos llenos, el último: el botón no recibe el Enter con el que se abrió.
  const [conFoco] = useState<Nivel>(() => campos.find((n) => !t[n].trim()) ?? campos[campos.length - 1]!)
  const detenido = !!hallazgo || !!existente
  const primera = useRef(true)
  useEffect(() => {
    if (primera.current) { primera.current = false; return }
    if (hallazgo || existente) aviso.current?.focus()
  }, [hallazgo, existente])

  const escribir = (n: Nivel, v: string) => { setT({ ...t, [n]: v }); setErrores({ ...errores, [n]: undefined }); setGeneral(null); setExistente(null); if (hallazgo?.nivel === n) setHallazgo(null) }
  const enfocar = (n: Nivel) => setTimeout(() => document.getElementById(`${id}-${n}`)?.focus(), 0)

  const enviar = async (diferentes: readonly string[]) => {
    const faltan = campos.filter((n) => !identidad(n, t[n]) && !(n === 'edificio' && edificioOpcional && !t[n].trim()))
    setGeneral(null)
    setErrores(Object.fromEntries(faltan.map((n) => [n, VACIO[n]])))
    if (faltan[0]) { enfocar(faltan[0]); return }
    if (!candado.tomar()) return
    setOcupado(true)
    const x = Object.fromEntries(NIVELES.map((n) => [n, t[n].trim()])) as Textos
    const nuevo = (n: Nivel) => campos.includes(n) && x[n] !== ''
    try {
      const h = buscarIguales(x, nuevo('calle') ? await deAhora() : { colonias, calles }, diferentes)
      if (!viva()) return
      if (h) { setHallazgo(h); return }
      const body: CuerpoCrear = {
        // La colonia solo acompaña a una calle nueva: una calle de la lista ya tiene la suya, o ninguna.
        ...(calle ? { calleId: calle.id } : { calle: x.calle, ...(nuevo('colonia') ? { colonia: x.colonia } : colonia ? { coloniaId: colonia.id } : {}) }),
        ...(edificio ? { edificioId: edificio.id } : nuevo('edificio') ? { edificio: x.edificio } : {}),
        interior: x.interior,
      }
      const u = await agregar(body)
      if (!viva()) return
      onAgregada({
        id: u.id, clave: u.clave,
        domicilio: { colonia: calle ? calle.colonia ?? null : x.colonia || colonia?.nombre || null, calle: calle?.nombre ?? x.calle, edificio: edificio?.nombre ?? (x.edificio || null), interior: x.interior },
      })
    } catch (e) {
      const repetida = e instanceof ErrorDeApi && e.error.codigo === 'UNIDAD_DUPLICADA' ? e.error.detalles?.existente as UnidadElegida | undefined : undefined
      if (repetida?.id) {
        const domicilio = await domicilioDe(repetida.id).catch(() => undefined)
        if (viva()) setExistente({ id: repetida.id, clave: repetida.clave, domicilio })
        return
      }
      if (!viva()) return
      // Lo que se eligió arriba pudo cambiar: las listas se ponen al día.
      if (e instanceof ErrorDeApi && e.estado !== 0) releer()
      const deCampos: Partial<Textos> = {}
      if (e instanceof ErrorDeApi) for (const c of e.error.campos ?? []) { const n = DE_LA_API[c.campo]; if (n && campos.includes(n)) deCampos[n] ??= c.mensaje }
      const primero = campos.find((n) => deCampos[n])
      if (primero) { setErrores(deCampos); enfocar(primero) } else setGeneral(mensajeDe(e))
    } finally { candado.soltar(); if (viva()) setOcupado(false) }
  }
  const alEnviar = (ev: FormEvent) => {
    // En React, lo que pasa en un diálogo sube a quien lo pinta: sin esto se mandaría también el formulario del alta.
    ev.preventDefault()
    ev.stopPropagation()
    if (detenido) { aviso.current?.focus(); return }
    void enviar(distintos)
  }
  // El segundo Enter de quien eligió «No está en la lista» no agrega nada todavía.
  const alTeclear = (ev: KeyboardEvent) => {
    if (ev.key !== 'Enter') return
    if (ev.repeat || performance.now() - abiertoEn < MISMO_IMPULSO_MS) ev.preventDefault()
    // Sin «Agregar y usar» el navegador ya no manda el formulario: Enter en un campo lleva a lo que hay que contestar.
    else if (detenido && ev.target instanceof HTMLInputElement) { ev.preventDefault(); aviso.current?.focus() }
  }
  const esDiferente = () => {
    const nuevos = [...distintos, `${hallazgo!.nivel} ${identidad(hallazgo!.nivel, t[hallazgo!.nivel])}`]
    setDistintos(nuevos)
    setHallazgo(null)
    void enviar(nuevos)
  }
  const cerrar = () => { if (!ocupado) onCerrar() }

  const arriba = ([['colonia', colonia?.nombre], ['calle', calle?.nombre], ['edificio', edificio?.nombre]] as const).filter(([n, v]) => v && !campos.includes(n))
  const usalo = (n: Nivel) => (femenino(n) ? 'Úsala para no tenerla dos veces.' : 'Úsalo para no tenerlo dos veces.')
  const palabras = existente?.domicilio && enPalabras(existente.domicilio)

  return (
    <Dialog open onClose={cerrar} fullWidth fullScreen={completo} aria-labelledby={`${id}-titulo`} slotProps={{ paper: { sx: completo ? {} : { maxWidth: 520 } } }}>
      <TituloDeDialogo id={`${id}-titulo`} onCerrar={cerrar}>{TITULO[desde]}</TituloDeDialogo>
      <DialogContent>
        <Box component="form" id={`${id}-form`} noValidate onSubmit={alEnviar} onKeyDown={alTeclear} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
          {arriba.length > 0 && (
            <Box component="dl" sx={{ m: 0, bgcolor: 'paper', borderRadius: 2, px: 3, py: 2, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 4, rowGap: 1 }}>
              {arriba.map(([n, v]) => <Box key={n} sx={{ display: 'contents' }}><Box component="dt" sx={{ color: 'text.secondary' }}>{n === 'edificio' ? 'Edificio' : ETIQUETA[n]}</Box><Box component="dd" sx={{ m: 0, fontWeight: 700, overflowWrap: 'anywhere' }}>{v}</Box></Box>)}
            </Box>
          )}
          {casaSuelta && <Box sx={{ color: 'text.secondary' }}>Esta calle ya tiene edificios, y aquí solo se agregan departamentos dentro de uno. Si es una casa sin edificio, no la agregues con uno inventado: avisa al administrador.</Box>}
          {campos.map((n) => {
            const opcional = n === 'edificio' && edificioOpcional
            return (
              <Campo key={n} id={`${id}-${n}`} etiqueta={`${ETIQUETA[n]}${opcional ? ' (opcional)' : ''}`} value={t[n]} onChange={(ev) => escribir(n, ev.target.value)} autoFocus={n === conFoco} autoComplete="off"
                disabled={ocupado} error={!!errores[n]} helperText={errores[n] ?? (opcional ? 'Déjalo vacío si es una casa sola.' : AYUDA[n])} slotProps={{ htmlInput: { maxLength: MAXIMO[n] } }} />
            )
          })}
          {detenido && (
            <Box ref={aviso} role="alert" tabIndex={-1} sx={{ border: 1, borderColor: 'text.primary', borderRadius: 2, p: 3, '& .MuiButton-root': TOCA_EN_EL_PIE }}>
              {existente ? <>
                <Box sx={{ fontWeight: 700 }}>«{palabras?.casa ?? existente.clave}» ya existe.</Box>
                <div>{palabras && `${palabras.donde}. `}{usalo('interior')}</div>
                <Button type="button" variant="contained" onClick={() => onExistente(existente)} sx={{ mt: 2 }}>Usar ese domicilio</Button>
              </> : hallazgo!.igual ? <>
                <Box sx={{ fontWeight: 700 }}>«{hallazgo!.igual.nombre}» ya existe.</Box>
                <div>{hallazgo!.nota} {usalo(hallazgo!.nivel)}</div>
                <Button type="button" variant="contained" onClick={() => onUsar(hallazgo!.nivel, hallazgo!.igual!.id)} sx={{ mt: 2 }}>Usar {hallazgo!.igual.nombre}</Button>
              </> : <>
                <Box sx={{ fontWeight: 700 }}>{hallazgo!.parecidos.length === 1 ? `¿Es «${hallazgo!.parecidos[0]!.nombre}»?` : '¿Es alguno de estos?'}</Box>
                <div>{hallazgo!.parecidos.length === 1 ? 'Ya está en la lista y se parece' : 'Ya están en la lista y se parecen'} a «{t[hallazgo!.nivel].trim()}». {hallazgo!.nota}</div>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 2 }}>
                  {hallazgo!.parecidos.map((p, i) => <Button key={p.id} type="button" variant={i === 0 ? 'contained' : 'outlined'} onClick={() => onUsar(hallazgo!.nivel, p.id)}>Usar {p.nombre}</Button>)}
                  <Button type="button" variant="outlined" onClick={esDiferente}>No, es diferente: agregar</Button>
                </Box>
              </>}
            </Box>
          )}
          {general && <AvisoDeError titulo="No se agregó.">{general}</AvisoDeError>}
        </Box>
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
        <Button variant="outlined" disabled={ocupado} onClick={cerrar}>Volver</Button>
        {!detenido && <Button type="submit" form={`${id}-form`} variant="contained" loading={ocupado} disabled={ocupado}>Agregar y usar</Button>}
      </DialogActions>
    </Dialog>
  )
}
