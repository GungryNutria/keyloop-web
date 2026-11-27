import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { Campo } from '../../componentes/Campo'
import { useDeclararSinGuardar } from '../../componentes/DatosSinGuardar'
import { Cargando, ErrorConReintento, SinPermiso } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { exigir, useSesion } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { TIPO_TITULAR, useFicha, type Ficha } from '../titular/datos'
import { NUMERO_DE_TAG, type AltaPayload, type CrearTitular } from './datos'
import { CrearUnidad, SelectorUnidad, type UnidadElegida } from './Unidad'

type Tipo = Ficha['tipo']
const SIN_COBRO: Tipo[] = ['visita_programada', 'personal_especial']
const CELULAR_OBLIGATORIO: Tipo[] = ['residente', 'proveedor', 'escolar']
const PASOS = ['Titular', 'Vehículos', 'TAGs', 'Resumen']

interface Errores { [campo: string]: string }
const enfocarPrimero = (e: Errores) => {
  const primero = Object.keys(e)[0]
  if (primero) setTimeout(() => document.getElementById(primero)?.focus(), 0)
}

// FX-9 y capturas B1 a B3: alta guiada en 4 pasos. Con TAGs que se cobran, el último paso es el cobro (REQ-54).
export function Alta() {
  const navegar = useNavigate()
  const sesion = useSesion().data
  const rol = sesion?.usuario.rol
  const [paso, setPaso] = useState(1)
  const [tipo, setTipo] = useState<Tipo>('residente')
  const [d, setD] = useState({ nombre: '', celular: '', correo: '', tenencia: 'propietario', razonSocial: '', escuela: '', alumno: '', nivel: '', dependenciaMotivo: '' })
  const [unidad, setUnidad] = useState<UnidadElegida | null>(null)
  const [vehiculos, setVehiculos] = useState([{ marcaModelo: '', placas: '' }])
  const [tags, setTags] = useState([{ numero: '', vehiculo: '' }])
  const [errores, setErrores] = useState<Errores>({})

  useDeclararSinGuardar(d.nombre.trim() ? `El alta en curso se descarta: ${d.nombre.trim()}.` : null)
  useEffect(() => enfocarPrimero(errores), [errores])
  const puedeEspecial = rol !== 'cajero'
  const tipos: Tipo[] = ['residente', 'proveedor', 'escolar', 'visita_programada', ...(puedeEspecial ? (['personal_especial'] as Tipo[]) : [])]
  const poner = (k: keyof typeof d) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value })

  const titular = (): CrearTitular => ({
    tipo,
    nombre: d.nombre.trim(),
    ...(d.celular.trim() ? { celular: d.celular.replace(/\s/g, '') } : {}),
    ...(d.correo.trim() ? { correo: d.correo.trim() } : {}),
    ...(tipo === 'residente' ? { tenencia: d.tenencia, unidadId: unidad!.id } : {}),
    ...(tipo === 'proveedor' && d.razonSocial.trim() ? { razonSocial: d.razonSocial.trim() } : {}),
    ...(tipo === 'escolar' ? { ...(d.escuela.trim() ? { escuela: d.escuela.trim() } : {}), ...(d.alumno.trim() ? { alumno: d.alumno.trim() } : {}), ...(d.nivel.trim() ? { nivel: d.nivel.trim() } : {}) } : {}),
    ...(SIN_COBRO.includes(tipo) && d.dependenciaMotivo.trim() ? { dependenciaMotivo: d.dependenciaMotivo.trim() } : {}),
  })
  const vehiculosLlenos = vehiculos.filter((v) => v.marcaModelo.trim() || v.placas.trim())
  const tagsLlenos = tags.filter((t) => t.numero.trim())
  const alta = (): AltaPayload => ({
    nombre: d.nombre.trim(),
    titular: titular(),
    vehiculos: vehiculosLlenos.map((v) => ({ ...(v.marcaModelo.trim() ? { marcaModelo: v.marcaModelo.trim() } : {}), ...(v.placas.trim() ? { placas: v.placas.trim() } : {}) })),
    tags: tagsLlenos.map((t) => ({ numero: t.numero.trim(), ...(t.vehiculo !== '' ? { vehiculoIndice: Number(t.vehiculo) } : {}) })),
  })
  // Al elegir o crear la unidad, el foco pasa a Siguiente: Enter avanza y no vuelve a crear la unidad.
  const elegirUnidad = (u: UnidadElegida | null) => {
    setUnidad(u)
    if (u) setTimeout(() => document.getElementById('alta-siguiente')?.focus(), 0)
  }
  const cobrable = !SIN_COBRO.includes(tipo) && tagsLlenos.length > 0

  const guardar = useMutation({
    mutationFn: () => {
      const a = alta()
      return exigir(api.POST('/api/v1/titulares', { body: { ...a.titular!, ...(a.vehiculos?.length ? { vehiculos: a.vehiculos } : {}), tags: a.tags } }))
    },
    onSuccess: (f) => navegar(`/titular/${f.id}`, { replace: true }),
  })

  async function siguiente(e?: FormEvent) {
    e?.preventDefault()
    const nuevos: Errores = {}
    if (paso === 1) {
      if (!d.nombre.trim()) nuevos['alta-nombre'] = 'Falta el nombre.'
      const celular = d.celular.replace(/\s/g, '')
      if (celular ? !/^\d{10}$/.test(celular) : CELULAR_OBLIGATORIO.includes(tipo)) nuevos['alta-celular'] = 'El celular tiene 10 dígitos.'
      if (tipo === 'residente' && !unidad) nuevos['alta-unidad'] = 'Elige la unidad o crea una.'
    }
    if (paso === 3) {
      const vistos = new Set<string>()
      for (const [i, t] of tags.entries()) {
        const n = t.numero.trim()
        if (!n) continue
        if (!NUMERO_DE_TAG.test(n)) nuevos[`alta-tag-${i}`] = `Faltan dígitos: un TAG tiene 8 y escribiste ${n.length}.`
        else if (vistos.has(n)) nuevos[`alta-tag-${i}`] = 'Este TAG está repetido en la lista.'
        vistos.add(n)
      }
      if (Object.keys(nuevos).length === 0) {
        // El TAG que ya existe se avisa aquí, con el nombre de su titular (AC-UX-11), y no hasta el cobro.
        for (const [i, t] of tags.entries()) {
          const n = t.numero.trim()
          if (!n) continue
          const r = await exigir(api.GET('/api/v1/busqueda', { params: { query: { q: n, incluirBajas: true } } })).catch(() => null)
          const dueno = r?.resultados.find((x) => x.tipo === 'tag' && x.exacta)
          if (dueno) nuevos[`alta-tag-${i}`] = `Este TAG ya es de ${dueno.titularNombre ?? 'otro titular'}.`
        }
      }
    }
    setErrores(nuevos)
    if (Object.keys(nuevos).length === 0) setPaso((p) => Math.min(p + 1, 4))
  }

  if (!sesion || (rol !== 'cajero' && rol !== 'supervisor' && rol !== 'administrador')) return <SinPermiso pantalla="Dar de alta" rol={rol ?? 'operador'} />
  const aCobro = () => navegar('/alta/cobrar', { state: { alta: alta() } })
  const error = mensajeDe(guardar.error)

  return (
    <Box sx={{ maxWidth: 1000 }}>
      <Box role="list" aria-label="Pasos del alta" sx={{ display: 'flex', gap: 2, mb: 3 }}>
        {PASOS.map((p, i) => (
          <Box key={p} role="listitem" aria-current={paso === i + 1 ? 'step' : undefined}
            sx={{ px: 3, py: 1.5, borderRadius: 1.5, border: 1, borderColor: paso === i + 1 ? 'primary.main' : 'hairline', bgcolor: paso === i + 1 ? 'primary.main' : 'background.paper', color: paso === i + 1 ? 'primary.contrastText' : 'text.primary', fontWeight: 600 }}>
            {i + 1} {p}
          </Box>
        ))}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: paso === 1 && tipo === 'residente' ? 'minmax(0, 1.5fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 4, alignItems: 'start' }}
        onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('[role=listbox]')) navegar('/') }}>
        <Panel>
          <Box component="form" noValidate onSubmit={(e) => void siguiente(e)} sx={{ display: 'grid', gap: 3 }}>
            <Typography variant="h1" component="h1">{paso === 1 ? 'Alta de titular, paso 1 de 4' : paso === 2 ? `Vehículos de ${d.nombre}` : paso === 3 ? `TAGs de ${d.nombre}` : 'Resumen antes de guardar'}</Typography>

            {paso === 1 && (
              <>
                <Box>
                  <Typography variant="subtitle2" id="alta-tipo" sx={{ mb: 1 }}>Tipo de titular</Typography>
                  <ToggleButtonGroup exclusive size="small" color="primary" value={tipo} aria-labelledby="alta-tipo" onChange={(_, v: Tipo | null) => v && setTipo(v)}>
                    {tipos.map((t) => <ToggleButton key={t} value={t} sx={{ textTransform: 'none', height: 36, px: 3 }}>{TIPO_TITULAR[t]}</ToggleButton>)}
                  </ToggleButtonGroup>
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3 }}>
                  <Campo etiqueta="Nombre" id="alta-nombre" autoFocus value={d.nombre} onChange={poner('nombre')} error={!!errores['alta-nombre']} helperText={errores['alta-nombre']} />
                  <Campo etiqueta={CELULAR_OBLIGATORIO.includes(tipo) ? 'Celular (10 dígitos)' : 'Celular (opcional, 10 dígitos)'} id="alta-celular" inputMode="tel" value={d.celular} onChange={poner('celular')} error={!!errores['alta-celular']} helperText={errores['alta-celular']} />
                  <Campo etiqueta="Correo (opcional)" type="email" value={d.correo} onChange={poner('correo')} placeholder="nombre@correo.example" />
                  {tipo === 'residente' && (
                    <Campo etiqueta="Tenencia" select value={d.tenencia} onChange={poner('tenencia')}>
                      <MenuItem value="propietario">Propietario</MenuItem>
                      <MenuItem value="inquilino">Inquilino</MenuItem>
                    </Campo>
                  )}
                  {tipo === 'proveedor' && <Campo etiqueta="Razón social (opcional)" value={d.razonSocial} onChange={poner('razonSocial')} />}
                  {tipo === 'escolar' && <Campo etiqueta="Escuela" value={d.escuela} onChange={poner('escuela')} />}
                  {tipo === 'escolar' && <Campo etiqueta="Alumno" value={d.alumno} onChange={poner('alumno')} />}
                  {tipo === 'escolar' && <Campo etiqueta="Nivel" value={d.nivel} onChange={poner('nivel')} />}
                  {SIN_COBRO.includes(tipo) && (
                    <Box sx={{ gridColumn: '1 / -1' }}>
                      <Campo etiqueta="Dependencia o motivo" value={d.dependenciaMotivo} onChange={poner('dependenciaMotivo')} helperText="Sin cobro: sus TAGs entran solos a la siguiente carga al panel." />
                    </Box>
                  )}
                </Box>
                {tipo === 'residente' && <SelectorUnidad elegida={unidad} onElegir={elegirUnidad} error={errores['alta-unidad']} />}
              </>
            )}

            {paso === 2 && (
              <>
                <Typography color="text.secondary">Opcional: marca y placas de cada vehículo. Se pueden ligar a un TAG en el siguiente paso.</Typography>
                {vehiculos.map((v, i) => (
                  <Box key={i} sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3 }}>
                    <Campo etiqueta={`Marca y modelo del vehículo ${i + 1}`} autoFocus={i === 0} value={v.marcaModelo} onChange={(e) => setVehiculos(vehiculos.map((x, k) => (k === i ? { ...x, marcaModelo: e.target.value } : x)))} />
                    <Campo etiqueta={`Placas del vehículo ${i + 1}`} value={v.placas} onChange={(e) => setVehiculos(vehiculos.map((x, k) => (k === i ? { ...x, placas: e.target.value } : x)))} />
                  </Box>
                ))}
                <Box><Button variant="text" onClick={() => setVehiculos([...vehiculos, { marcaModelo: '', placas: '' }])}>+ Agregar otro vehículo</Button></Box>
              </>
            )}

            {paso === 3 && (
              <>
                <Typography color="text.secondary">Escribe uno o varios números de 8 dígitos y, si quieres, el vehículo de cada uno.</Typography>
                {tags.map((t, i) => (
                  <Box key={i} sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3 }}>
                    <Campo etiqueta={`Número de TAG ${i + 1} (8 dígitos)`} id={`alta-tag-${i}`} autoFocus={i === 0} inputMode="numeric" value={t.numero}
                      onChange={(e) => setTags(tags.map((x, k) => (k === i ? { ...x, numero: e.target.value.replace(/\D/g, '').slice(0, 8) } : x)))}
                      error={!!errores[`alta-tag-${i}`]} helperText={errores[`alta-tag-${i}`]} />
                    <Campo etiqueta="Vehículo (opcional)" select value={t.vehiculo} slotProps={{ select: { displayEmpty: true } }} onChange={(e) => setTags(tags.map((x, k) => (k === i ? { ...x, vehiculo: e.target.value } : x)))}>
                      <MenuItem value="">Sin vehículo</MenuItem>
                      {vehiculosLlenos.map((v, k) => <MenuItem key={k} value={String(k)}>{[v.marcaModelo, v.placas].filter(Boolean).join(' · ')}</MenuItem>)}
                    </Campo>
                  </Box>
                ))}
                <Box><Button variant="text" onClick={() => setTags([...tags, { numero: '', vehiculo: '' }])}>+ Agregar otro TAG</Button></Box>
                <Typography variant="body2" color="text.secondary">Con errores, Enter no avanza: el foco va al primer campo con error y lo ya capturado se conserva.</Typography>
              </>
            )}

            {paso === 4 && (
              <>
                <Typography>{d.nombre.trim()} · {TIPO_TITULAR[tipo]}{unidad ? ` · ${unidad.clave}` : ''}</Typography>
                {vehiculosLlenos.length > 0 && <Typography>Vehículos: {vehiculosLlenos.map((v) => [v.marcaModelo, v.placas].filter(Boolean).join(' · ')).join('; ')}</Typography>}
                <Typography>TAGs: {tagsLlenos.length ? tagsLlenos.map((t) => t.numero).join(', ') : 'ninguno todavía'}</Typography>
                <Typography color="text.secondary">
                  {cobrable
                    ? 'Los TAGs que se cobran se dan de alta junto con su primer cobro: si el ticket no se confirma, no queda nada guardado. El TAG nuevo se propone en el cobro y lo puedes quitar.'
                    : SIN_COBRO.includes(tipo) ? 'Sin cobro: el titular y sus TAGs se guardan ahora y los TAGs entran en la siguiente carga al panel.' : 'Sin TAGs: se guarda solo el titular.'}
                </Typography>
                {error && <Typography role="alert" color="error">{error}</Typography>}
                {guardar.error instanceof ErrorDeApi && guardar.error.error.codigo === 'TAG_DUPLICADO' && <Typography role="alert" color="error">Vuelve al paso de TAGs y corrige el número.</Typography>}
              </>
            )}

            <Box sx={{ display: 'flex', gap: 3, justifyContent: 'flex-end' }}>
              <Button variant="outlined" onClick={() => (paso === 1 ? navegar('/') : setPaso(paso - 1))} sx={{ gap: 2 }}>{paso === 1 ? 'Cancelar' : 'Volver'} <Tecla>Esc</Tecla></Button>
              {paso < 4 ? (
                <Button id="alta-siguiente" type="submit" variant="contained" sx={{ gap: 2 }}>Siguiente <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
              ) : cobrable ? (
                <Button variant="contained" onClick={aCobro} sx={{ gap: 2 }}>Cobrar el alta <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
              ) : (
                <Button variant="contained" disabled={guardar.isPending} onClick={() => guardar.mutate()} sx={{ gap: 2 }}>Guardar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
              )}
            </Box>
          </Box>
        </Panel>
        {paso === 1 && tipo === 'residente' && <CrearUnidad onCreada={elegirUnidad} />}
      </Box>
    </Box>
  )
}

// "Agregar TAG" desde la ficha: los números nuevos van al cobro, que los da de alta en el ticket.
export function AgregarTag() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const ficha = useFicha(id)
  const [tags, setTags] = useState([''])
  const [errores, setErrores] = useState<Errores>({})
  useEffect(() => enfocarPrimero(errores), [errores])
  if (ficha.isPending) return <Cargando />
  if (ficha.isError) return <ErrorConReintento error={ficha.error} onReintentar={() => void ficha.refetch()} />

  async function seguir(e: FormEvent) {
    e.preventDefault()
    const nuevos: Errores = {}
    const lista = tags.map((t) => t.trim()).filter(Boolean)
    if (lista.length === 0) nuevos['agregar-tag-0'] = 'Escribe al menos un número de TAG.'
    for (const [i, t] of tags.entries()) {
      if (!t.trim()) continue
      if (!NUMERO_DE_TAG.test(t.trim())) nuevos[`agregar-tag-${i}`] = `Faltan dígitos: un TAG tiene 8 y escribiste ${t.trim().length}.`
      else {
        const r = await exigir(api.GET('/api/v1/busqueda', { params: { query: { q: t.trim(), incluirBajas: true } } })).catch(() => null)
        const dueno = r?.resultados.find((x) => x.tipo === 'tag' && x.exacta)
        if (dueno) nuevos[`agregar-tag-${i}`] = `Este TAG ya es de ${dueno.titularNombre ?? 'otro titular'}.`
      }
    }
    setErrores(nuevos)
    if (Object.keys(nuevos).length === 0) navegar(`/titular/${id}/cobrar`, { state: { alta: { nombre: ficha.data!.nombre, titularId: id, tags: lista.map((numero) => ({ numero })) } } })
  }

  return (
    <Box sx={{ maxWidth: 640 }}>
      <Panel>
        <Box component="form" noValidate onSubmit={(e) => void seguir(e)} onKeyDown={(e) => { if (e.key === 'Escape') navegar(`/titular/${id}`) }} sx={{ display: 'grid', gap: 3 }}>
          <Typography variant="h1" component="h1">Agregar TAG a {ficha.data.nombre}</Typography>
          <Typography color="text.secondary">Los TAGs nuevos se dan de alta junto con su cobro.</Typography>
          {tags.map((t, i) => (
            <Campo key={i} etiqueta={`Número de TAG ${i + 1} (8 dígitos)`} id={`agregar-tag-${i}`} autoFocus={i === 0} inputMode="numeric" value={t}
              onChange={(e) => setTags(tags.map((x, k) => (k === i ? e.target.value.replace(/\D/g, '').slice(0, 8) : x)))}
              error={!!errores[`agregar-tag-${i}`]} helperText={errores[`agregar-tag-${i}`]} />
          ))}
          <Box><Button variant="text" onClick={() => setTags([...tags, ''])}>+ Agregar otro TAG</Button></Box>
          <Box sx={{ display: 'flex', gap: 3, justifyContent: 'flex-end' }}>
            <Button variant="outlined" onClick={() => navegar(`/titular/${id}`)} sx={{ gap: 2 }}>Cancelar <Tecla>Esc</Tecla></Button>
            <Button type="submit" variant="contained" sx={{ gap: 2 }}>Cobrar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
          </Box>
        </Box>
      </Panel>
    </Box>
  )
}

