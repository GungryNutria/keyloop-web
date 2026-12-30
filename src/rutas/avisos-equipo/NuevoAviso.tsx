import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '../../api/errores'
import { useAlTerminar, useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { useDeclararSinGuardar } from '../../componentes/DatosSinGuardar'
import { Cargando, ErrorConReintento, SinPermiso } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { crearCandado } from '../../lib/candado'
import { formatoFecha } from '../../lib/formato'
import type { Rol, SesionVista } from '../../sesion/sesion'
import { useConfiguracion } from '../configuracion/datos'
import { CuerpoDelAviso } from './Cuerpo'
import { useCrearAviso } from './datos'
import { cuerpoDelAviso, horaLocal, largo, recortar, ROLES, TOPE_TEXTO, TOPE_TITULO, validarAviso, type CampoDeAviso, type Captura, type ErroresDeAviso } from './textos'

const RUTA = '/avisos-equipo'
const ID: Record<CampoDeAviso, string> = { titulo: 'aviso-titulo', texto: 'aviso-texto', roles: 'aviso-cajero', inicio: 'aviso-inicio-fecha', fin: 'aviso-fin-fecha' }
const ORDEN: readonly CampoDeAviso[] = ['titulo', 'texto', 'roles', 'inicio', 'fin']

/** `/avisos-equipo/nuevo` (spec 056, E4). */
export function NuevoAviso({ sesion }: { sesion: SesionVista }) {
  const config = useConfiguracion()
  if (sesion.usuario.rol !== 'administrador') return <SinPermiso pantalla="Avisos al equipo" quien="del administrador" rol={sesion.usuario.rol} />
  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Inicio', a: '/inicio' }, { etiqueta: 'Avisos al equipo', a: RUTA }, { etiqueta: 'Nuevo aviso' }]} />
      <Typography variant="h1" component="h1" sx={{ mb: 4 }}>Nuevo aviso</Typography>
      {/* Con datos se sigue escribiendo aunque una relectura falle. */}
      {config.data ? <Formulario autor={sesion.usuario.nombre} hoy={config.data.hoy} zona={config.data.zonaHoraria} />
        : config.isError ? <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} /> : <Cargando />}
    </>
  )
}

function Formulario({ autor, hoy, zona }: { autor: string; hoy: string; zona: string }) {
  const navegar = useNavigate()
  const avisar = useAviso()
  const alTerminar = useAlTerminar()
  const crear = useCrearAviso(({ inicio: programado }) => {
    const hecho = programado ? 'Aviso programado.' : 'Aviso publicado.'
    alTerminar(() => { avisar(hecho); void navegar(RUTA) }, hecho, { a: RUTA, texto: 'Ver avisos' })
  })
  const [candado] = useState(crearCandado)
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [roles, setRoles] = useState<Rol[]>(ROLES.map((r) => r.rol))
  const [programar, setProgramar] = useState(false)
  const [inicio, setInicio] = useState({ fecha: hoy, hora: '' })
  // Sin tocar, termina a las 23:59 del día en que empieza.
  const [finFecha, setFinFecha] = useState<string | null>(null)
  const [finHora, setFinHora] = useState('23:59')
  const fin = { fecha: finFecha ?? (programar ? inicio.fecha : hoy), hora: finHora }
  const [errores, setErrores] = useState<ErroresDeAviso>({})
  const [falla, setFalla] = useState<string | null>(null)
  const [foco, setFoco] = useState<{ id: string } | null>(null)
  useEffect(() => { if (foco) document.getElementById(foco.id)?.focus() }, [foco])
  useDeclararSinGuardar(titulo.trim() || texto.trim() ? 'El aviso que estás escribiendo se descarta: todavía no se publica.' : null)

  /** Lo que se corrige deja de marcarse; empezar y terminar se revisan juntos. */
  const tocar = (...campos: CampoDeAviso[]) => { setFalla(null); setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !campos.includes(k as CampoDeAviso)))) }
  const marcar = (e: ErroresDeAviso) => {
    setErrores(e)
    const primero = ORDEN.find((c) => e[c])
    if (primero) setFoco({ id: ID[primero] })
    return !!primero
  }

  const enviar = (ev: FormEvent) => {
    ev.preventDefault()
    const captura: Captura = { titulo, texto, roles: ROLES.map((r) => r.rol).filter((r) => roles.includes(r)), programar, inicio, fin }
    setFalla(null)
    if (marcar(validarAviso(captura, horaLocal(new Date(), zona)))) return
    if (!candado.tomar()) return
    crear.mutate(cuerpoDelAviso(captura), {
      onError: (e) => {
        const codigo = e instanceof ErrorDeApi ? e.error.codigo : ''
        if (codigo === 'FIN_PASADO' || codigo === 'FIN_ANTES_DE_INICIO') marcar({ fin: e.message })
        else setFalla(e instanceof ErrorDeApi ? (e.error.campos?.[0]?.mensaje ?? e.message) : 'Algo salió mal. Reintenta.')
      },
      onSettled: candado.soltar,
    })
  }

  const cuando = !programar ? 'Le sale a cada persona en menos de un minuto, en la pantalla que tenga abierta.'
    : inicio.fecha && inicio.hora ? `Le sale a cada persona el ${formatoFecha(inicio.fecha)} a las ${inicio.hora}, en la pantalla que tenga abierta.` : 'Le sale a cada persona en la fecha y a la hora que elijas, en la pantalla que tenga abierta.'

  return (
    <Box sx={{ display: 'grid', gap: { xs: 5, md: 6 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 360px', lg: 'minmax(0, 1fr) 400px' }, alignItems: 'start', maxWidth: 1080 }}>
      <Box component="form" noValidate onSubmit={enviar} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4, p: 4, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }}>
        <Campo
          id={ID.titulo} etiqueta="Título" autoComplete="off" value={titulo} onChange={(e) => { setTitulo(recortar(e.target.value, TOPE_TITULO)); tocar('titulo') }}
          error={!!errores.titulo} helperText={errores.titulo ?? `${largo(titulo)} de ${TOPE_TITULO}`}
        />
        <Campo
          id={ID.texto} etiqueta="Texto" multiline minRows={3} value={texto} onChange={(e) => { setTexto(recortar(e.target.value, TOPE_TEXTO)); tocar('texto') }}
          error={!!errores.texto} helperText={errores.texto ?? `${largo(texto)} de ${TOPE_TEXTO}`}
        />
        <Grupo titulo="Para quién" error={errores.roles}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 3 }}>
            {ROLES.map(({ rol, varios }) => (
              <FormControlLabel key={rol} label={varios} sx={{ minHeight: 44 }}
                control={<Checkbox id={`aviso-${rol}`} checked={roles.includes(rol)} onChange={() => { setRoles((x) => (x.includes(rol) ? x.filter((r) => r !== rol) : [...x, rol])); tocar('roles') }} />} />
            ))}
          </Box>
        </Grupo>
        <Grupo titulo="Empieza" error={errores.inicio}>
          <RadioGroup row aria-label="Empieza" value={programar ? 'programar' : 'ahora'} onChange={(e) => { setProgramar(e.target.value === 'programar'); tocar('inicio', 'fin') }}>
            <FormControlLabel value="ahora" label="Ahora" control={<Radio />} sx={{ minHeight: 44 }} />
            <FormControlLabel value="programar" label="En otra fecha" control={<Radio />} sx={{ minHeight: 44 }} />
          </RadioGroup>
          {programar && <Box sx={{ mt: 1 }}><FechaHora id="aviso-inicio" nombre="Empieza" valor={inicio} error={!!errores.inicio} onCambio={(v) => { setInicio(v); tocar('inicio', 'fin') }} /></Box>}
        </Grupo>
        <Grupo titulo="Termina" error={errores.fin} ayuda="A esa hora deja de salir, sin que hagas nada.">
          <FechaHora id="aviso-fin" nombre="Termina" valor={fin} error={!!errores.fin} onCambio={(v) => { if (v.fecha !== fin.fecha) setFinFecha(v.fecha); setFinHora(v.hora); tocar('fin') }} />
        </Grupo>
        {falla && <Typography role="alert" color="error">{falla}</Typography>}
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'flex-end', gap: 3, '& .MuiButton-root': { minHeight: { xs: 44, md: 36 } } }}>
          <Button variant="outlined" onClick={() => void navegar(RUTA)}>Cancelar</Button>
          <Button variant="contained" type="submit" disabled={crear.isPending}>{programar ? 'Programar aviso' : 'Publicar ahora'}</Button>
        </Box>
      </Box>
      <Box component="section" aria-labelledby="aviso-previa">
        <Typography id="aviso-previa" component="h2" sx={{ fontSize: 16, fontWeight: 700, mb: 2 }}>Así se verá</Typography>
        <CuerpoDelAviso titulo={titulo.trim() || 'Título'} texto={texto.trim() || 'Texto del aviso'} autor={autor} />
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 3 }}>{cuando} No interrumpe un cobro. Después de publicarlo no se edita: se retira y se escribe otro.</Typography>
      </Box>
    </Box>
  )
}

function Grupo({ titulo, error, ayuda, children }: { titulo: string; error?: string; ayuda?: string; children: ReactNode }) {
  const id = useId()
  return (
    <Box component="fieldset" aria-describedby={error || ayuda ? id : undefined} sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
      <Typography component="legend" sx={{ p: 0, mb: 1, fontWeight: 700 }}>{titulo}</Typography>
      {children}
      {error ? <Typography id={id} role="alert" variant="body2" color="error" sx={{ mt: 1 }}>{error}</Typography>
        : ayuda && <Typography id={id} variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>{ayuda}</Typography>}
    </Box>
  )
}

function FechaHora({ id, nombre, valor, error, onCambio }: { id: string; nombre: string; valor: { fecha: string; hora: string }; error: boolean; onCambio: (v: { fecha: string; hora: string }) => void }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 3, maxWidth: 380 }}>
      <Campo id={`${id}-fecha`} etiqueta="Fecha" type="date" value={valor.fecha} error={error} onChange={(e) => onCambio({ ...valor, fecha: e.target.value })} slotProps={{ htmlInput: { 'aria-label': `${nombre}: fecha` } }} />
      <Campo id={`${id}-hora`} etiqueta="Hora" type="time" value={valor.hora} error={error} onChange={(e) => onCambio({ ...valor, hora: e.target.value })} slotProps={{ htmlInput: { 'aria-label': `${nombre}: hora` } }} />
    </Box>
  )
}
