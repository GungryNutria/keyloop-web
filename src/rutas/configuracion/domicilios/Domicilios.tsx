import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorDeApi } from '../../../api/errores'
import { useAviso } from '../../../componentes/Avisos'
import { Cargando, ErrorConReintento } from '../../../componentes/Estados'
import { useBajoMd } from '../../../lib/medidas'
import { useCalles, useColonias, useEdificios, useUnidadesDe } from '../../domicilio/datos'
import { TOCA } from '../../documentos/piezas'
import { Agregar, type Lugar } from './Agregar'
import { DarDeBaja } from './DarDeBaja'
import { useRefrescar, type Fila, type Nivel } from './datos'
import { Editar, type Destino } from './Editar'
import { ENLACE, Lista, Migas, type Renglon } from './Lista'
import { Mover } from './Mover'
import { contar } from './textos'

/** «Sin colonia» y «Casas sin edificio»: son un lugar donde buscar, no un registro. */
const SIN = 'sin'
const RUTA = '/configuracion/domicilios'
const suma = <T,>(x: readonly T[], de: (y: T) => number | undefined) => x.reduce((n, y) => n + (de(y) ?? 0), 0)

type Abierto =
  | { es: 'agregar'; que: Nivel; suelta?: boolean }
  | { es: 'editar' | 'baja' | 'juntar'; fila: Fila }
  | { es: 'mover'; fila: Fila; destino: Destino }

/**
 * Configuración › Domicilios (spec 058, E4, frames 4a a 4f): cada nivel es una lista y va en la dirección, para que «Atrás» funcione. Solo se ven los
 * niveles que la privada usa: sin colonias se empieza en las calles, y una calle sin edificios enseña sus casas.
 */
export function Domicilios() {
  const [params] = useSearchParams()
  const { colonia, calle, edificio } = { colonia: params.get('colonia'), calle: params.get('calle'), edificio: params.get('edificio') }
  // Otro nivel es otra lista: lo que estaba abierto o escrito se queda en la suya.
  return <Pantalla key={`${colonia} ${calle} ${edificio}`} coloniaId={colonia} calleId={calle} edificioId={edificio} />
}

function Pantalla({ coloniaId, calleId, edificioId }: { coloniaId: string | null; calleId: string | null; edificioId: string | null }) {
  const enPanel = !useBajoMd()
  const avisar = useAviso()
  const refrescar = useRefrescar()
  const [abierto, setAbierto] = useState<Abierto | null>(null)
  const qColonias = useColonias()
  const qCalles = useCalles(true)
  const calles = qCalles.data ?? []
  const colonias = qColonias.data ?? []
  const calle = calles.find((c) => c.id === calleId)
  const conEdificios = (calle?.edificios ?? 0) > 0
  const qEdificios = useEdificios(calle && (conEdificios || edificioId) ? calle.id : undefined)
  const enCasas = !!calle && (!conEdificios || !!edificioId)
  const suelto = edificioId && edificioId !== SIN ? edificioId : null
  const qCasas = useUnidadesDe(calle?.id, suelto, enCasas)

  const consultas = [qColonias, qCalles, ...(calle && (conEdificios || edificioId) ? [qEdificios] : []), ...(enCasas ? [qCasas] : [])]
  const fallo = consultas.find((q) => q.isLoadingError)
  const edificio = suelto ? qEdificios.data?.edificios.find((e) => e.id === suelto) : undefined
  const colonia = coloniaId && coloniaId !== SIN ? colonias.find((c) => c.id === coloniaId) : undefined
  const listas = !!qCalles.data && qColonias.data !== undefined
  // Lo que se movió o se dio de baja en otra parte: la dirección guardada ya no lleva a nada.
  const seFue = (fallo?.error instanceof ErrorDeApi && fallo.error.estado === 404)
    || (listas && ((!!calleId && !calle) || (!!coloniaId && coloniaId !== SIN && !colonia))) || (!!suelto && !!qEdificios.data && !edificio)

  if (seFue) return (
    <Box>
      <Typography role="alert" sx={{ mb: 3 }}>Ya no está: alguien lo movió o lo dio de baja.</Typography>
      <Box component={Link} to={RUTA} sx={{ ...ENLACE, minHeight: 44 }}>Ver todos los domicilios</Box>
    </Box>
  )
  if (fallo) return <ErrorConReintento error={fallo.error} onReintentar={() => { for (const q of consultas) if (q.isError) void q.refetch() }} />
  if (consultas.some((q) => q.data === undefined)) return <Cargando />

  const usaColonias = colonias.length > 0
  const usaEdificios = calles.some((c) => (c.edificios ?? 0) > 0)
  const nivel: Nivel = enCasas ? 'interior' : calle ? 'edificio' : usaColonias && !coloniaId ? 'colonia' : 'calle'
  // En una calle sin edificios, o sin uno, son casas; en una privada que nunca los usa, también.
  const casa = (nivel === 'interior' ? !!suelto : usaEdificios) ? 'departamento' : 'casa'
  const deColonia = calles.filter((c) => (usaColonias && coloniaId ? (c.coloniaId ?? SIN) === coloniaId : true))
  const deLaCalle = calle && (calle.coloniaId ? { id: calle.coloniaId, nombre: calle.colonia ?? '' } : null)
  const ir = (x: Record<string, string>) => `${RUTA}?${new URLSearchParams(x).toString()}`

  const sinColonia = calles.filter((c) => !c.coloniaId)
  const renglones: Renglon[] = nivel === 'colonia' ? [
    ...colonias.map((c): Renglon => ({
      fila: { nivel, id: c.id, nombre: c.nombre, calles: c.calles, edificios: suma(calles.filter((x) => x.coloniaId === c.id), (x) => x.edificios), domicilios: c.unidades, residentes: c.residentes }, a: ir({ colonia: c.id }),
    })),
    ...(sinColonia.length ? [{ fija: true, a: ir({ colonia: SIN }), fila: { nivel, id: SIN, nombre: 'Sin colonia', calles: sinColonia.length, edificios: suma(sinColonia, (c) => c.edificios), domicilios: suma(sinColonia, (c) => c.unidades), residentes: suma(sinColonia, (c) => c.residentes) } }] : []),
  ] : nivel === 'calle' ? deColonia.map((c) => ({
    a: ir({ calle: c.id }), fila: { nivel, id: c.id, nombre: c.nombre, edificios: c.edificios ?? 0, domicilios: c.unidades, residentes: c.residentes ?? 0, claveCorta: c.claveCorta, coloniaId: c.coloniaId ?? null },
  })) : nivel === 'edificio' ? [
    ...qEdificios.data!.edificios.map((e): Renglon => ({ a: ir({ calle: calle!.id, edificio: e.id }), fila: { nivel, id: e.id, nombre: e.nombre, domicilios: e.unidades, residentes: e.residentes, dentro: e.dentroFraccionamiento, calleId: calle!.id } })),
    ...(qEdificios.data!.sinEdificio ? [{ fija: true, a: ir({ calle: calle!.id, edificio: SIN }), fila: { nivel, id: SIN, nombre: 'Casas sin edificio', domicilios: qEdificios.data!.sinEdificio, residentes: qEdificios.data!.residentesSinEdificio } }] : []),
  ] : qCasas.data!.map((u) => ({ fila: { nivel, id: u.id, nombre: u.interior, domicilios: 0, residentes: u.residentes, calleId: calle!.id, edificioId: suelto } }))

  const total = nivel === 'interior' ? renglones.length : suma(renglones, (r) => r.fila.domicilios)
  const deptos = contar(total, casa)
  const resumen = nivel === 'interior' ? deptos : `${contar(renglones.filter((r) => !r.fija).length, nivel)} · ${deptos}`
  const titulo = nivel === 'colonia' ? 'Colonias' : nivel === 'calle' ? (colonia ? `Calles de ${colonia.nombre}` : coloniaId === SIN ? 'Calles sin colonia' : 'Calles')
    : nivel === 'edificio' ? `Edificios de ${calle!.nombre}` : edificio ? `Departamentos y casas de ${edificio.nombre}` : conEdificios ? `Casas sin edificio de ${calle!.nombre}` : `Casas de ${calle!.nombre}`
  const primera = usaColonias ? 'Todas las colonias' : 'Todas las calles'
  const tramos = [
    { etiqueta: primera, a: RUTA },
    ...(usaColonias && calle ? [{ etiqueta: deLaCalle?.nombre ?? 'Sin colonia', a: ir({ colonia: deLaCalle?.id ?? SIN }) }] : usaColonias && coloniaId ? [{ etiqueta: colonia?.nombre ?? 'Sin colonia', a: '' }] : []),
    ...(calle ? [{ etiqueta: calle.nombre, a: ir({ calle: calle.id }) }] : []),
    ...(calle && edificioId ? [{ etiqueta: edificio?.nombre ?? 'Casas sin edificio', a: '' }] : []),
  ]
  const donde = calle ? [edificio?.nombre, calle.nombre, deLaCalle?.nombre].filter(Boolean).join(', ') : colonia?.nombre

  // Lo que se agrega en este nivel y, aparte, lo que empieza un nivel que todavía no existe (contrato, sección 9).
  const principal: Abierto & { es: 'agregar' } = { es: 'agregar', que: nivel, suelta: nivel === 'interior' && !suelto && conEdificios }
  const otro: (Abierto & { es: 'agregar'; texto: string }) | null = nivel === 'calle' && !usaColonias ? { es: 'agregar', que: 'colonia', texto: 'Agregar la primera colonia' }
    : nivel === 'edificio' && !qEdificios.data!.sinEdificio ? { es: 'agregar', que: 'interior', suelta: true, texto: 'Agregar una casa sin edificio' }
      : nivel === 'interior' && !conEdificios ? { es: 'agregar', que: 'edificio', texto: 'Agregar el primer edificio' } : null
  // Una calle nueva va dentro de una colonia: «Sin colonia» solo tiene las de antes.
  const seAgrega = !(nivel === 'calle' && coloniaId === SIN)
  const lugar: Lugar = { colonia: calle ? deLaCalle : colonia ?? null, ...(calle ? { calle } : {}), edificio: edificio ?? null }
  const formulario = (x: Abierto & { es: 'agregar' }, fijo: boolean) => (
    <Agregar key={`${x.que} ${fijo}`} que={x.que} casa={x.que === 'interior' && suelto ? 'departamento' : 'casa'} lugar={{ ...lugar, suelta: x.suelta }} enPanel={enPanel} hayCalles={calles.length > 0} haySueltas={total > 0}
      primero={(x.que === 'colonia' && !usaColonias) || (x.que === 'edificio' && !conEdificios)} onCerrar={fijo ? undefined : () => setAbierto(null)} onAgregado={() => { if (!fijo) setAbierto(null) }} />
  )

  const alTerminar = (texto: string) => { void refrescar(); setAbierto(null); avisar(texto) }
  // Al cerrar el panel el foco regresa a su renglón; en un diálogo lo regresa MUI.
  const cerrarEdicion = (id: string) => { setAbierto(null); if (enPanel) setTimeout(() => document.getElementById(`editar-${id}`)?.focus(), 0) }
  const botonAgregar = (x: Abierto & { es: 'agregar'; texto?: string }, variante: 'contained' | 'text') => <Button variant={variante} fullWidth={variante === 'contained'} onClick={() => setAbierto(x)} sx={{ ...TOCA, height: 'auto' }}>{x.texto ?? `Agregar ${x.que === 'interior' ? casa : x.que}`}</Button>
  const abrir = abierto?.es === 'agregar' ? abierto : null
  const editando = abierto?.es === 'editar' ? abierto.fila : null

  const edicion = editando && (
    <Editar key={editando.id} fila={editando} donde={donde} colonias={colonias} calles={calles} enPanel={enPanel} onCerrar={() => cerrarEdicion(editando.id)}
      onGuardada={() => { avisar('Se guardaron los cambios.'); cerrarEdicion(editando.id) }}
      onMover={(destino, nombre) => setAbierto({ es: 'mover', destino, fila: { ...editando, nombre } })} onJuntar={() => setAbierto({ es: 'juntar', fila: editando })} />
  )

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
      <Migas tramos={tramos} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 2fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
        <Lista nivel={nivel} titulo={titulo} resumen={resumen} casa={casa} conEdificios={usaEdificios} renglones={renglones} marcado={editando?.id ?? null}
          onEditar={(fila) => setAbierto({ es: 'editar', fila })} onBaja={(fila) => setAbierto({ es: 'baja', fila })}
          agregar={!enPanel && (seAgrega || otro) && <>{seAgrega && botonAgregar(principal, 'contained')}{otro && botonAgregar(otro, 'text')}</>} />
        {enPanel && (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
            {edicion ? edicion : abrir ? formulario(abrir, false) : seAgrega ? formulario(principal, true) : <Typography sx={{ color: 'text.secondary', px: 2 }}>Estas calles son de antes de usar colonias. Para ponerle la suya a una, toca «Editar».</Typography>}
            {!editando && !abrir && otro && <Box>{botonAgregar(otro, 'text')}</Box>}
          </Box>
        )}
        {!enPanel && abrir && formulario(abrir, false)}
        {!enPanel && edicion}
      </Box>
      {abierto?.es === 'baja' && <DarDeBaja fila={abierto.fila} casa={abierto.fila.nivel === 'interior' && !suelto ? 'casa' : casa} onCerrar={() => setAbierto(null)} onHecho={alTerminar} />}
      {abierto?.es === 'juntar' && <Mover origen={abierto.fila} onCerrar={() => setAbierto(null)} onHecho={alTerminar} />}
      {abierto?.es === 'mover' && <Mover origen={abierto.fila} fijo={abierto.destino} onCerrar={() => setAbierto(null)} onHecho={alTerminar} />}
    </Box>
  )
}
