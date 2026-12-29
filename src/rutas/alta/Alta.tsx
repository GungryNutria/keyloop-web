import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Campo } from '../../componentes/Campo'
import { CampoNota } from '../../componentes/CampoNota'
import { CampoPlacas } from '../../componentes/CampoPlacas'
import { CampoTelefono, ETIQUETA_TELEFONO } from '../../componentes/CampoTelefono'
import { useDeclararSinGuardar } from '../../componentes/DatosSinGuardar'
import { Ruta } from '../../componentes/Ruta'
import { Cargando, ErrorConReintento, SinPermiso } from '../../componentes/Estados'
import { VacioDeDato } from '../../componentes/FaltaDato'
import { Panel } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { textoDeRelacion } from '../../lib/accesoPadres'
import { useBajoMd, useBajoSm } from '../../lib/medidas'
import { errorCelular, limpiarCelular, MSG_CELULAR, MSG_CORREO, normalizarCorreo } from '../../lib/validar'
import { useSesion } from '../../sesion/sesion'
import { conDatosFiscales, llevaFactura, useFacturacion, type DatosFiscales } from '../facturacion/datos'
import { faltanDocumentos } from '../documentos/datos'
import { DialogoFacturacion } from '../facturacion/DialogoFacturacion'
import { FacturacionDelAlta } from '../facturacion/FacturacionDelAlta'
import { SinSaberFacturacion } from '../facturacion/SinSaberFacturacion'
import { camposDeEscolar, NIVELES, TENENCIAS, type CampoEscolar } from '../titular/campos'
import { cobraComo } from '../titular/cambioDeTipo'
import { TIPO_TITULAR, useFicha, type Ficha } from '../titular/datos'
import { useTarifa } from '../configuracion/datos'
import { ayudaDeNumero, hayQueNoSirve, REPETIDO, TAG_QUE_NO_SIRVE, useDisponibilidad, useRevisarNumero } from '../titular/disponibilidad'
import { CampoNumeroDeTag } from '../titular/CampoNumeroDeTag'
import { faltaVehiculoNuevo, MSG_VEHICULO_NUEVO, NUMERO_DE_TAG, tagsConVehiculos, VEHICULO_NUEVO, type AltaPayload, type CrearTitular, type TagConVehiculo } from './datos'
import { CampoRelacion } from './CampoRelacion'
import { useGuardarAlta, type CuerpoAlta } from './guardarAlta'
import { useAltaEnCurso } from './altaEnCurso'
import { ID_RELACION, MSG_RELACION } from './relacion'
import { CrearUnidad, SelectorUnidad, type UnidadElegida } from './Unidad'
import { CamposVehiculoNuevo, MAX_MARCA_MODELO, SelectorVehiculo } from './VehiculoDelTag'

type Tipo = Ficha['tipo']
const SIN_COBRO: Tipo[] = ['visita_programada', 'personal_especial']
const VEHICULO_VACIO = { marcaModelo: '', placas: '' }
// Spec 040 (A7 y A8): los campos de un escolar según su relación, con el error de cada uno.
const FALTA_ESCOLAR: Record<CampoEscolar, string> = { alumno: 'Falta el nombre del alumno.', nivel: 'Elige el nivel.', escuela: 'Falta la escuela.' }
const PASOS = ['Titular', 'Vehículos', 'TAGs', 'Resumen']

interface Errores { [campo: string]: string }
const enfocarPrimero = (e: Errores) => {
  const primero = Object.keys(e)[0]
  if (primero) setTimeout(() => document.getElementById(primero)?.focus(), 0)
}

// FX-9 y capturas B1 a B3: alta guiada en 4 pasos. Con TAGs, el último paso es el cobro (REQ-54) o la entrega (spec 042).
export function Alta() {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const sesion = useSesion().data
  const bajoMd = useBajoMd()
  const bajoSm = useBajoSm()
  const rol = sesion?.usuario.rol
  // Al volver del cobro (ruta, «Atrás», flecha del navegador o recarga), el alta regresa con lo capturado, en el Resumen.
  const { restaurado, recordar, descartar } = useAltaEnCurso()
  const cancelar = () => { descartar(); navegar('/') }
  const [paso, setPaso] = useState(restaurado ? 4 : 1)
  const [tipo, setTipo] = useState<Tipo>((restaurado?.tipo as Tipo | undefined) ?? 'residente')
  const [d, setD] = useState({ nombre: '', celular: '', correo: '', tenencia: '', razonSocial: '', puesto: '', escuela: '', alumno: '', nivel: '', dependenciaMotivo: '', nota: '', ...restaurado?.d })
  const [unidad, setUnidad] = useState<UnidadElegida | null>(restaurado?.unidad ?? null)
  const [vehiculos, setVehiculos] = useState<{ marcaModelo: string; placas: string }[]>(restaurado?.vehiculos ?? [])
  const [tags, setTags] = useState<{ numero: string; vehiculo: string }[]>(restaurado?.tags ?? [])
  const [errores, setErrores] = useState<Errores>({})
  // Spec 044: `null` mientras la API no tenga facturación; entonces no se ofrece.
  const { catalogo, fallo: falloFacturacion, reintentar: saberFacturacion } = useFacturacion(llevaFactura(tipo))
  const [fiscales, setFiscales] = useState<DatosFiscales | null>(restaurado?.fiscales ?? null)
  const [capturandoFiscales, setCapturandoFiscales] = useState(false)
  const alBotonFiscal = () => setTimeout(() => document.getElementById('alta-facturacion')?.focus(), 0)
  const elegirTipo = (t: Tipo) => { setTipo(t); if (!llevaFactura(t)) setFiscales(null) }

  useDeclararSinGuardar(d.nombre.trim() ? `El alta en curso se descarta: ${d.nombre.trim()}.` : null)
  useEffect(() => enfocarPrimero(errores), [errores])
  const puedeEspecial = rol !== 'cajero'
  const tipos: Tipo[] = ['residente', 'proveedor', 'escolar', 'visita_programada', ...(puedeEspecial ? (['personal_especial'] as Tipo[]) : [])]
  const poner = (k: keyof typeof d) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value })

  // Lo escrito para la otra relación se conserva por si regresa, pero ni se ve ni se manda.
  const escolares = tipo === 'escolar' ? camposDeEscolar(d.puesto) : []

  const titular = (): CrearTitular => conDatosFiscales({
    tipo,
    nombre: d.nombre.trim(),
    ...(d.celular.trim() ? { celular: limpiarCelular(d.celular) } : {}),
    ...(d.correo.trim() ? { correo: normalizarCorreo(d.correo) ?? d.correo.trim() } : {}),
    ...(tipo === 'residente' ? { ...(d.tenencia ? { tenencia: d.tenencia } : {}), unidadId: unidad!.id } : {}),
    ...(tipo === 'proveedor' && d.razonSocial.trim() ? { razonSocial: d.razonSocial.trim() } : {}),
    ...(tipo === 'escolar' ? { ...(d.puesto ? { puesto: d.puesto } : {}), ...Object.fromEntries(escolares.filter((c) => d[c].trim()).map((c) => [c, d[c].trim()])) } : {}),
    ...(SIN_COBRO.includes(tipo) && d.dependenciaMotivo.trim() ? { dependenciaMotivo: d.dependenciaMotivo.trim() } : {}),
    // Vacía o solo espacios es «sin nota»: no viaja.
    ...(d.nota.trim() ? { nota: d.nota.trim() } : {}),
  }, fiscales)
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
  const agregarVehiculo = () => {
    setErrores({})
    setVehiculos([...vehiculos, VEHICULO_VACIO])
    setTimeout(() => document.getElementById(`alta-veh-${vehiculos.length}`)?.focus(), 0)
  }
  const quitarVehiculo = (i: number) => {
    setErrores({})
    setVehiculos(vehiculos.filter((_, k) => k !== i))
    // Un TAG ligado al vehículo quitado queda sin vehículo; los índices de los demás se recorren.
    setTags(tags.map((t) => (t.vehiculo === '' ? t : Number(t.vehiculo) === i ? { ...t, vehiculo: '' } : Number(t.vehiculo) > i ? { ...t, vehiculo: String(Number(t.vehiculo) - 1) } : t)))
    setTimeout(() => document.getElementById('alta-agregar-vehiculo')?.focus(), 0)
  }
  const agregarTag = () => {
    setErrores({})
    setTags([...tags, { numero: '', vehiculo: '' }])
    setTimeout(() => document.getElementById(`alta-tag-${tags.length}`)?.focus(), 0)
  }
  const quitarTag = (i: number) => {
    setErrores({})
    setTags(tags.filter((_, k) => k !== i))
    setTimeout(() => document.getElementById('alta-agregar-tag')?.focus(), 0)
  }
  // Spec 042: con TAG siempre sigue un ticket, el de su cobro o el de su entrega; aquí solo se guarda sin TAG.
  const conTicket = tagsLlenos.length > 0
  // Sin la tarifa no se sabe si un especial paga mensualidad: lo dice la pantalla que sigue.
  const tarifa = useTarifa(tipo === 'personal_especial')
  const entrega = !cobraComo(tipo, tarifa.data?.mensualPersonalEspecial ?? null)

  const cuerpo = (): CuerpoAlta => {
    const a = alta()
    return { ...a.titular!, ...(a.vehiculos?.length ? { vehiculos: a.vehiculos } : {}) }
  }
  // Sin TAG la ficha lo avisa y deja el foco en Agregar TAG (FX-9, AC-UX-78).
  const { guardar, guardando, rechazo, aviso } = useGuardarAlta((f) => {
    descartar()
    // Spec 045: sin ticket, los documentos siguen al guardar. Mientras se averigua, el candado del alta sigue tomado.
    void faltanDocumentos(clientes, f.id).then((si) => navegar(si ? `/titular/${f.id}/documentos` : `/titular/${f.id}`, { replace: true, state: si ? { alta: 'sinTag' } : { sinTag: true } }))
  })
  const avisoDeDuda = paso === 4 ? aviso(cuerpo()) : null
  // Se revisan al completar los 8 dígitos y al volver a la pestaña; fuera de su paso no hace falta.
  const disponibilidad = useDisponibilidad(paso === 3 ? tags.map((t) => t.numero) : [])
  const noSirve = hayQueNoSirve(disponibilidad)
  const revisar = useRevisarNumero()

  async function siguiente(e?: FormEvent) {
    e?.preventDefault()
    const nuevos: Errores = {}
    if (paso === 1) {
      if (!d.nombre.trim()) nuevos['alta-nombre'] = 'Falta el nombre.'
      // Spec 040 (A4): obligatorio en todos los tipos.
      const malTelefono = d.celular.trim() ? errorCelular(d.celular) : MSG_CELULAR
      if (malTelefono) nuevos['alta-celular'] = malTelefono
      // Spec 028: obligatorio y sin opción marcada; va antes del correo, como en la pantalla.
      if (tipo === 'escolar' && !d.puesto) nuevos[ID_RELACION] = MSG_RELACION
      for (const c of escolares) if (!d[c].trim()) nuevos[`alta-${c}`] = FALTA_ESCOLAR[c]
      if (d.correo.trim() && !normalizarCorreo(d.correo)) nuevos['alta-correo'] = MSG_CORREO
      // Solo en el alta: en la API y la importación sigue opcional.
      if (tipo === 'residente' && !d.tenencia) nuevos['alta-tenencia'] = 'Elige el tipo de residente.'
      if (tipo === 'personal_especial' && !d.dependenciaMotivo.trim()) nuevos['alta-dependencia'] = 'Falta la dependencia o el motivo.'
      if (tipo === 'residente' && !unidad) nuevos['alta-unidad'] = 'Elige la unidad o crea una.'
    }
    if (paso === 2) {
      // P-OPC-5: un vehículo necesita marca o placas; si lo agregaron vacío, se quita o se llena.
      for (const [i, v] of vehiculos.entries()) {
        if (!v.marcaModelo.trim() && !v.placas.trim()) nuevos[`alta-veh-${i}`] = 'Escriba la marca o las placas, o quite este vehículo.'
      }
    }
    if (paso === 3) {
      const vistos = new Set<string>()
      for (const [i, t] of tags.entries()) {
        const n = t.numero.trim()
        if (!n) { nuevos[`alta-tag-${i}`] = 'Escribe el número del TAG o quita este renglón.'; continue }
        if (!NUMERO_DE_TAG.test(n)) nuevos[`alta-tag-${i}`] = `Faltan dígitos: un TAG tiene 8 y escribiste ${n.length}.`
        else if (vistos.has(n)) nuevos[`alta-tag-${i}`] = REPETIDO
        vistos.add(n)
      }
      if (Object.keys(nuevos).length === 0) {
        // El TAG que la caja no puede vender se avisa aquí (AC-UX-11 y spec 041), y no hasta el cobro.
        for (const [i, t] of tags.entries()) {
          const n = t.numero.trim()
          if (!n) continue
          const x = await revisar(n)
          if (x && !x.disponible) nuevos[`alta-tag-${i}`] = x.mensaje ?? 'Este TAG no se puede vender.'
        }
      }
    }
    setErrores(nuevos)
    if (Object.keys(nuevos).length === 0) setPaso((p) => Math.min(p + 1, 4))
  }

  // Resumen (FX-9 paso 6): los datos vacíos que la ficha marcará como "Falta dato" ya se ven así, sin Completar.
  const fila = (etiqueta: string, valor: string, vacio: { marcar: boolean; texto: string }) => (
    <Box key={etiqueta} sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
      <Typography component="dt" color="text.secondary">{etiqueta}</Typography>
      <Box component="dd" sx={{ m: 0 }}>{valor || <VacioDeDato marcar={vacio.marcar} texto={vacio.texto} />}</Box>
    </Box>
  )
  const resumen = () => (
    <Box component="dl" sx={{ display: 'grid', gap: 1, m: 0 }}>
      {fila(ETIQUETA_TELEFONO, d.celular.trim(), { marcar: true, texto: '' })}
      {fila('Correo', d.correo.trim(), { marcar: false, texto: 'Sin correo' })}
      {tipo === 'residente' && fila('Residente', TENENCIAS.find(([v]) => v === d.tenencia)?.[1] ?? '', { marcar: true, texto: '' })}
      {tipo === 'proveedor' && fila('Razón social', d.razonSocial.trim(), { marcar: true, texto: '' })}
      {tipo === 'escolar' && fila('Relación con la escuela', textoDeRelacion(d.puesto) ?? '', { marcar: true, texto: '' })}
      {SIN_COBRO.includes(tipo) && (tipo === 'personal_especial' || d.dependenciaMotivo.trim()) && fila('Dependencia o motivo', d.dependenciaMotivo.trim(), { marcar: true, texto: '' })}
      {escolares.includes('escuela') && fila('Escuela', d.escuela.trim(), { marcar: true, texto: '' })}
      {escolares.includes('alumno') && fila('Alumno', d.alumno.trim(), { marcar: true, texto: '' })}
      {escolares.includes('nivel') && fila('Nivel', NIVELES.find(([v]) => v === d.nivel)?.[1] ?? '', { marcar: true, texto: '' })}
      {fiscales && fila('Datos de facturación', fiscales.rfc, { marcar: true, texto: '' })}
      {d.nota.trim() && (
        <Box sx={{ display: 'flex', gap: 1.5 }}>
          <Typography component="dt" color="text.secondary">Nota</Typography>
          <Box component="dd" sx={{ m: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{d.nota.trim()}</Box>
        </Box>
      )}
      {vehiculosLlenos.map((v, i) => (
        <Box key={i} sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography component="dt" color="text.secondary">Vehículo {i + 1}</Typography>
          <Box component="dd" sx={{ m: 0, display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            {v.marcaModelo.trim() ? v.marcaModelo.trim() : <>Marca: <VacioDeDato marcar texto="" /></>}
            <span aria-hidden="true">·</span>
            {v.placas.trim() ? v.placas.trim() : <>Placas: <VacioDeDato marcar texto="" /></>}
          </Box>
        </Box>
      ))}
      <Box sx={{ display: 'flex', gap: 1.5 }}>
        <Typography component="dt" color="text.secondary">TAGs</Typography>
        <Box component="dd" sx={{ m: 0 }}>{tagsLlenos.length ? tagsLlenos.map((t) => t.numero).join(', ') : 'Sin TAG'}</Box>
      </Box>
    </Box>
  )

  if (!sesion || (rol !== 'cajero' && rol !== 'supervisor' && rol !== 'administrador')) return <SinPermiso pantalla="Dar de alta" rol={rol ?? 'cajero'} />
  const aCobro = () => {
    const borrador = { tipo, d, unidad, vehiculos, tags, fiscales }
    recordar(borrador)
    navegar('/alta/cobrar', { state: { alta: { ...alta(), borrador } } })
  }
  // En un escolar el correo va al final (frame 16): la relación queda junto a los datos de la escuela.
  const correo = (
    <Campo etiqueta="Correo (opcional)" id="alta-correo" value={d.correo} onChange={poner('correo')} placeholder="nombre@correo.example" error={!!errores['alta-correo']} helperText={errores['alta-correo']} />
  )
  // En móvil y tableta, Atrás y Siguiente van en la barra fija de abajo (UX-D7); `form` liga Siguiente a su formulario.
  const botones = (
    <>
    {noSirve && <Typography id="tag-no-sirve" color="text.secondary" sx={{ mb: bajoMd ? 2 : 0, textAlign: { md: 'right' } }}>{TAG_QUE_NO_SIRVE}</Typography>}
    <Box sx={bajoMd ? { display: 'flex', flexDirection: 'row-reverse', gap: 3 } : { display: 'flex', flexDirection: 'row-reverse', gap: 3, justifyContent: 'flex-start' }}>
      {paso < 4 ? (
        <Button id="alta-siguiente" disabled={noSirve} aria-describedby={noSirve ? 'tag-no-sirve' : undefined} type="submit" form="alta-form" variant="contained" sx={{ gap: 2, ...(bajoMd ? { flex: 1, minHeight: 48 } : {}) }}>Siguiente <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
      ) : conTicket ? (
        <Button variant="contained" onClick={aCobro} sx={{ gap: 2, ...(bajoMd ? { flex: 1, minHeight: 48 } : {}) }}>{entrega ? 'Ir a la entrega' : 'Cobrar el alta'} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
      ) : (
        <Button variant="contained" disabled={guardando} onClick={() => guardar(cuerpo())} sx={{ gap: 2, ...(bajoMd ? { flex: 1, minHeight: 48 } : {}) }}>Guardar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
      )}
      <Button variant="outlined" onClick={() => (paso === 1 ? cancelar() : setPaso(paso - 1))} sx={{ gap: 2, ...(bajoMd ? { flex: 1, minHeight: 48 } : {}) }}>{paso === 1 ? 'Cancelar' : bajoMd ? 'Atrás' : 'Volver'} <Tecla>Esc</Tecla></Button>
    </Box>
    </>
  )

  return (
    <>
    <Box sx={{ maxWidth: 1000 }}>
      <Box sx={{ mb: 3 }}>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: 'Alta de titular' }]} />
        <Typography variant="h1" component="h1">Alta de titular</Typography>
        <Typography role="status" variant="subtitle2">Paso {paso} de {PASOS.length} · {PASOS[paso - 1]}</Typography>
      </Box>
      {!bajoMd && <Box role="list" aria-label="Pasos del alta" sx={{ display: 'flex', gap: 2, mb: 3 }}>
        {PASOS.map((p, i) => (
          <Box key={p} role="listitem" aria-current={paso === i + 1 ? 'step' : undefined}
            sx={{ px: 3, py: 1.5, borderRadius: 1.5, border: 1, borderColor: paso === i + 1 ? 'primary.main' : 'hairline', bgcolor: paso === i + 1 ? 'primary.main' : 'background.paper', color: paso === i + 1 ? 'primary.contrastText' : 'text.primary', fontWeight: 600 }}>
            {i + 1} {p}
          </Box>
        ))}
      </Box>}

      <Box sx={{ display: 'grid', gridTemplateColumns: paso === 1 && tipo === 'residente' ? { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.5fr) minmax(0, 1fr)' } : 'minmax(0, 1fr)', gap: 4, alignItems: 'start' }}
        onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('[role=listbox]')) cancelar() }}>
        <Panel>
          <Box component="form" id="alta-form" noValidate onSubmit={(e) => void siguiente(e)} sx={{ display: 'grid', gap: 3 }}>
            {paso > 1 && <Typography variant="h2" component="h2" sx={{ fontSize: 17, fontWeight: 700 }}>{paso === 2 ? `Vehículos de ${d.nombre}` : paso === 3 ? `TAGs de ${d.nombre}` : 'Resumen antes de guardar'}</Typography>}

            {paso === 1 && (
              <>
                <Box>
                  <Typography variant="subtitle2" id="alta-tipo" sx={{ mb: 1 }}>Tipo de titular</Typography>
                  <ToggleButtonGroup exclusive size="small" color="primary" value={tipo} aria-labelledby="alta-tipo" orientation={bajoSm ? 'vertical' : 'horizontal'} fullWidth={bajoSm} onChange={(_, v: Tipo | null) => v && elegirTipo(v)}>
                    {tipos.map((t) => <ToggleButton key={t} value={t} sx={{ textTransform: 'none', height: { xs: 44, md: 36 }, px: 3 }}>{TIPO_TITULAR[t]}</ToggleButton>)}
                  </ToggleButtonGroup>
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
                  <Campo etiqueta="Nombre" id="alta-nombre" autoFocus value={d.nombre} onChange={poner('nombre')} error={!!errores['alta-nombre']} helperText={errores['alta-nombre']} />
                  <CampoTelefono id="alta-celular" valor={d.celular} onCambio={(celular) => setD({ ...d, celular })} error={errores['alta-celular']} />
                  {tipo !== 'escolar' && correo}
                  {tipo === 'residente' && (
                    <Campo etiqueta="Tipo de residente" id="alta-tenencia" select value={d.tenencia} onChange={poner('tenencia')} error={!!errores['alta-tenencia']} helperText={errores['alta-tenencia']}
                      slotProps={{ select: { displayEmpty: true, renderValue: (v) => TENENCIAS.find(([n]) => n === v)?.[1] ?? <Box component="span" sx={{ color: 'text.secondary' }}>Elige…</Box> } }}>
                      {TENENCIAS.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
                    </Campo>
                  )}
                  {tipo === 'proveedor' && <Campo etiqueta="Razón social (opcional)" value={d.razonSocial} onChange={poner('razonSocial')} />}
                  {tipo === 'escolar' && <CampoRelacion valor={d.puesto} error={d.puesto ? undefined : errores[ID_RELACION]} onElegir={(puesto) => setD({ ...d, puesto })} />}
                  {escolares.includes('escuela') && <Campo etiqueta="Escuela" id="alta-escuela" value={d.escuela} onChange={poner('escuela')} error={!!errores['alta-escuela']} helperText={errores['alta-escuela']} />}
                  {escolares.includes('alumno') && <Campo etiqueta="Alumno" id="alta-alumno" value={d.alumno} onChange={poner('alumno')} error={!!errores['alta-alumno']} helperText={errores['alta-alumno']} />}
                  {escolares.includes('nivel') && (
                    <Campo etiqueta="Nivel" id="alta-nivel" select value={d.nivel} onChange={poner('nivel')} error={!!errores['alta-nivel']} helperText={errores['alta-nivel']}
                      slotProps={{ select: { displayEmpty: true, renderValue: (v) => NIVELES.find(([n]) => n === v)?.[1] ?? <Box component="span" sx={{ color: 'text.secondary' }}>Elige…</Box> } }}>
                      {NIVELES.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
                    </Campo>
                  )}
                  {tipo === 'escolar' && correo}
                  {SIN_COBRO.includes(tipo) && (
                    <Box sx={{ gridColumn: '1 / -1' }}>
                      <Campo etiqueta={tipo === 'personal_especial' ? 'Dependencia o motivo' : 'Dependencia o motivo (opcional)'} id="alta-dependencia" value={d.dependenciaMotivo} onChange={poner('dependenciaMotivo')}
                        error={!!errores['alta-dependencia']} helperText={errores['alta-dependencia'] ?? 'Sin cobro: sus TAGs entran solos a la siguiente carga al panel.'} />
                    </Box>
                  )}
                </Box>
                {tipo === 'residente' && <SelectorUnidad elegida={unidad} onElegir={elegirUnidad} error={errores['alta-unidad']} />}
                {falloFacturacion && <SinSaberFacturacion titulo="No se pudo abrir la facturación" texto="Los datos también se pueden agregar después, en su ficha." onReintentar={saberFacturacion} />}
                {catalogo && <FacturacionDelAlta datos={fiscales} onAbrir={() => setCapturandoFiscales(true)} onQuitar={() => { setFiscales(null); alBotonFiscal() }} />}
                <CampoNota etiqueta="Nota (opcional)" id="alta-nota" ayuda="La ve la caja al cobrar." valor={d.nota} onCambio={(nota) => setD({ ...d, nota })} />
              </>
            )}

            {paso === 2 && (
              <>
                <Typography color="text.secondary">Opcional: marca o placas de cada vehículo. Se pueden ligar a un TAG en el siguiente paso.</Typography>
                {vehiculos.map((v, i) => (
                  <Box key={i} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr auto' }, gap: 3, alignItems: 'start' }}>
                    <Campo etiqueta={`Marca y modelo del vehículo ${i + 1} (opcional)`} id={`alta-veh-${i}`} value={v.marcaModelo} onChange={(e) => setVehiculos(vehiculos.map((x, k) => (k === i ? { ...x, marcaModelo: e.target.value } : x)))}
                      error={!!errores[`alta-veh-${i}`]} helperText={errores[`alta-veh-${i}`]} slotProps={{ htmlInput: { maxLength: MAX_MARCA_MODELO } }} />
                    <CampoPlacas etiqueta={`Placas del vehículo ${i + 1} (opcional)`} valor={v.placas} onCambio={(placas) => setVehiculos(vehiculos.map((x, k) => (k === i ? { ...x, placas } : x)))} invalido={!!errores[`alta-veh-${i}`]} />
                    <Button variant="text" onClick={() => quitarVehiculo(i)} aria-label={`Quitar vehículo ${i + 1}`} sx={{ mt: { xs: 0, md: 6 }, justifySelf: 'start' }}>Quitar</Button>
                  </Box>
                ))}
                <Box><Button id="alta-agregar-vehiculo" autoFocus variant="outlined" onClick={agregarVehiculo}>Agregar vehículo</Button></Box>
              </>
            )}

            {paso === 3 && (
              <>
                <Typography color="text.secondary">Opcional: uno o varios números de 8 dígitos y, si quieres, el vehículo de cada uno. Sin TAG el titular se guarda sin cobro.</Typography>
                {tags.map((t, i) => (
                  <Box key={i} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr auto' }, gap: 3, alignItems: 'start' }}>
                    <CampoNumeroDeTag etiqueta={`Número de TAG ${i + 1} (8 dígitos)`} id={`alta-tag-${i}`} valor={t.numero} excluir={tags.filter((_, k) => k !== i).map((x) => x.numero)}
                      onNumero={(numero) => setTags(tags.map((x, k) => (k === i ? { ...x, numero } : x)))}
                      {...ayudaDeNumero(disponibilidad.get(t.numero), errores[`alta-tag-${i}`])} />
                    <Campo etiqueta="Vehículo (opcional)" select value={t.vehiculo} slotProps={{ select: { displayEmpty: true } }} onChange={(e) => setTags(tags.map((x, k) => (k === i ? { ...x, vehiculo: e.target.value } : x)))}>
                      <MenuItem value="">Sin vehículo</MenuItem>
                      {vehiculos.map((v, k) => <MenuItem key={k} value={String(k)}>{[v.marcaModelo, v.placas].filter(Boolean).join(' · ')}</MenuItem>)}
                    </Campo>
                    <Button variant="text" onClick={() => quitarTag(i)} aria-label={`Quitar TAG ${i + 1}`} sx={{ mt: { xs: 0, md: 6 }, justifySelf: 'start' }}>Quitar</Button>
                  </Box>
                ))}
                <Box><Button id="alta-agregar-tag" autoFocus variant="outlined" onClick={agregarTag}>Agregar TAG</Button></Box>
                <Typography variant="body2" color="text.secondary">Con errores, Enter no avanza: el foco va al primer campo con error y lo ya capturado se conserva.</Typography>
              </>
            )}

            {paso === 4 && (
              <>
                <Typography>{d.nombre.trim()} · {TIPO_TITULAR[tipo]}{unidad ? ` · ${unidad.clave}` : ''}</Typography>
                {resumen()}
                <Typography color="text.secondary">
                  {tagsLlenos.length === 0
                    ? 'Sin TAG: se guarda sin cobro. Después se le agrega uno desde su ficha.'
                    : !entrega
                      ? 'Los TAGs que se cobran se dan de alta junto con su primer cobro: si el ticket no se confirma, no queda nada guardado. El TAG nuevo se propone en el cobro y lo puedes quitar.'
                      : `${TIPO_TITULAR[tipo]}, sin cobro. Al registrar la entrega se guarda todo y sale un ticket en $0.00.`}
                </Typography>
                {rechazo && <Typography role="alert" color="error">{rechazo}</Typography>}
                {avisoDeDuda && <Typography role="alert" color="error">{avisoDeDuda}</Typography>}
              </>
            )}

            {!bajoMd && botones}
          </Box>
        </Panel>
        {paso === 1 && tipo === 'residente' && <CrearUnidad onCreada={elegirUnidad} />}
      </Box>
    </Box>
    {bajoMd && <BarraDeAccion aria-label="Atrás y Siguiente">{botones}</BarraDeAccion>}
    {/* Fuera del formulario y de su Esc: en React, lo que pasa en un diálogo sube a quien lo pinta. */}
    {capturandoFiscales && catalogo && (
      <DialogoFacturacion catalogo={catalogo} inicial={fiscales} onCerrar={() => setCapturandoFiscales(false)}
        onGuardar={(datos) => { setFiscales(datos); setCapturandoFiscales(false); alBotonFiscal() }} />
    )}
    </>
  )
}

const TAG_VACIO: TagConVehiculo = { numero: '', vehiculo: '', marcaModelo: '', placas: '' }

// "Agregar TAG" desde la ficha (SPEC 004, mockups 09 a 11): los números nuevos y sus vehículos nuevos van al cobro,
// que los da de alta en el ticket; si el cobro no se confirma, no se crea nada.
export function AgregarTag() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const ficha = useFicha(id)
  const tarifa = useTarifa(ficha.data?.tipo === 'personal_especial')
  const [tags, setTags] = useState<TagConVehiculo[]>([TAG_VACIO])
  const [errores, setErrores] = useState<Errores>({})
  useEffect(() => enfocarPrimero(errores), [errores])
  const disponibilidad = useDisponibilidad(tags.map((t) => t.numero))
  const noSirve = hayQueNoSirve(disponibilidad)
  const revisar = useRevisarNumero()
  if (ficha.isPending) return <Cargando />
  if (ficha.isError) return <ErrorConReintento error={ficha.error} onReintentar={() => void ficha.refetch()} />
  const vehiculosDelTitular = ficha.data.vehiculos
  const entrega = !cobraComo(ficha.data.tipo, tarifa.data?.mensualPersonalEspecial ?? null)
  const cambiar = (i: number, cambio: Partial<TagConVehiculo>) => setTags(tags.map((x, k) => (k === i ? { ...x, ...cambio } : x)))

  async function seguir(e: FormEvent) {
    e.preventDefault()
    const nuevos: Errores = {}
    const llenos = tags.map((t, i) => ({ ...t, i, numero: t.numero.trim() })).filter((t) => t.numero)
    if (llenos.length === 0) nuevos['agregar-tag-0'] = 'Escribe al menos un número de TAG.'
    for (const t of llenos) {
      if (!NUMERO_DE_TAG.test(t.numero)) nuevos[`agregar-tag-${t.i}`] = `Faltan dígitos: un TAG tiene 8 y escribiste ${t.numero.length}.`
      else {
        const x = await revisar(t.numero)
        if (x && !x.disponible) nuevos[`agregar-tag-${t.i}`] = x.mensaje ?? 'Este TAG no se puede vender.'
      }
      if (faltaVehiculoNuevo(t)) nuevos[`agregar-veh-${t.i}`] = MSG_VEHICULO_NUEVO
    }
    setErrores(nuevos)
    if (Object.keys(nuevos).length > 0) return
    // El vehículo nuevo viaja en el borrador del ticket (`alta.vehiculos` + `vehiculoIndice`): se crea con el cobro.
    const { vehiculos, tags: tagsDelAlta } = tagsConVehiculos(llenos)
    const alta: AltaPayload = { nombre: ficha.data!.nombre, titularId: id, ...(vehiculos.length ? { vehiculos } : {}), tags: tagsDelAlta }
    navegar(`/titular/${id}/cobrar`, { state: { alta } })
  }

  return (
    <Box sx={{ maxWidth: 640 }}>
      <Panel>
        <Box component="form" noValidate onSubmit={(e) => void seguir(e)} onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('[role=listbox]')) navegar(`/titular/${id}`) }} sx={{ display: 'grid', gap: 3 }}>
          <Box>
            <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: ficha.data.nombre, a: `/titular/${id}` }, { etiqueta: 'Agregar TAG' }]} />
            <Typography variant="h1" component="h1">Agregar TAG a {ficha.data.nombre}</Typography>
          </Box>
          <Typography color="text.secondary">Los TAGs nuevos y sus vehículos nuevos se dan de alta junto con {entrega ? 'su entrega; si no se registra' : 'su cobro; si no se confirma'}, no se guarda nada.</Typography>
          {tags.map((t, i) => (
            <Box key={i} role="group" aria-labelledby={`agregar-grupo-${i}`} sx={{ display: 'grid', gap: 3, borderTop: 1, borderColor: 'hairline', pt: 3 }}>
              <Typography id={`agregar-grupo-${i}`} component="h3" sx={{ m: 0, fontSize: 13, fontWeight: 700 }}>TAG {i + 1}</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 3, alignItems: 'start' }}>
                <CampoNumeroDeTag etiqueta={`Número de TAG ${i + 1} (8 dígitos)`} id={`agregar-tag-${i}`} autoFocus={i === 0} valor={t.numero}
                  excluir={tags.filter((_, k) => k !== i).map((x) => x.numero)} onNumero={(numero) => cambiar(i, { numero })}
                  {...ayudaDeNumero(disponibilidad.get(t.numero), errores[`agregar-tag-${i}`])} />
                <SelectorVehiculo etiqueta={`Vehículo del TAG ${i + 1} (opcional)`} valor={t.vehiculo} vehiculos={vehiculosDelTitular} onCambio={(vehiculo) => cambiar(i, { vehiculo })} />
              </Box>
              {t.vehiculo === VEHICULO_NUEVO && (
                <CamposVehiculoNuevo id={`agregar-veh-${i}`} marcaModelo={t.marcaModelo} placas={t.placas} error={errores[`agregar-veh-${i}`]} onCambio={(c) => cambiar(i, c)} />
              )}
            </Box>
          ))}
          <Box><Button variant="text" onClick={() => setTags([...tags, TAG_VACIO])}>+ Agregar otro TAG</Button></Box>
          {noSirve && <Typography id="tag-no-sirve" color="text.secondary" sx={{ textAlign: 'right' }}>{TAG_QUE_NO_SIRVE}</Typography>}
          <Box sx={{ display: 'flex', gap: 3, justifyContent: 'flex-end' }}>
            <Button variant="outlined" onClick={() => navegar(`/titular/${id}`)} sx={{ gap: 2 }}>Cancelar <Tecla>Esc</Tecla></Button>
            <Button type="submit" variant="contained" disabled={noSirve} aria-describedby={noSirve ? 'tag-no-sirve' : undefined} sx={{ gap: 2 }}>{entrega ? 'Ir a la entrega' : 'Cobrar'} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
          </Box>
        </Box>
      </Panel>
    </Box>
  )
}
