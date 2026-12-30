import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState } from 'react'
import { enPalabras, identidad, NIVELES, normalizar, type Domicilio, type Nivel } from '../../lib/domicilio'
import { cobranza } from '../../tema/tokens'
import { AvisoDeError, TOCA } from '../documentos/piezas'
import { AgregarDomicilio } from './AgregarDomicilio'
import { CampoDeNivel, type Opcion } from './CampoDeNivel'
import { useCalles, useColonias, useDomicilio, useEdificios, useListas, useUnidadesDe, type Calle, type UnidadElegida } from './datos'
import { UnidadDeAntes } from './UnidadDeAntes'

export const FALTA_DOMICILIO = 'Falta elegir el domicilio.'

/** «Sin colonia» y «Sin edificio»: son un lugar donde buscar, no un registro. */
const SIN = 'sin'
interface Elegidos {
  coloniaId?: string
  calleId?: string
  edificioId?: string
  /** Al tocar «Cambiar»: de aquí salen los niveles de arriba, por su nombre. */
  previa?: UnidadElegida
}

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const unica = <T,>(lista: readonly T[]): T | undefined => (lista.length === 1 ? lista[0] : undefined)
const mismo = (a: string | null | undefined, b: string | null | undefined) => normalizar(a ?? '') === normalizar(b ?? '')

/** La calle de una casa que ya se conoce. La ficha no trae su id ni su colonia: si dos pudieran ser, no se adivina. */
const calleDe = (calles: readonly Calle[], u: UnidadElegida, d: Domicilio): Calle | undefined =>
  unica(calles.filter((c) => mismo(c.nombre, d.calle) && u.clave.startsWith(`${c.claveCorta}-`) && (d.colonia === undefined || mismo(c.colonia, d.colonia))))

/**
 * Elegir el domicilio de un titular (spec 058): colonia, calle, edificio y departamento, o los niveles que la privada use, y agregar el que falte. Es el único:
 * alta, pre-registro y Cambiar tipo. Con el domicilio completo, el foco lo mueve quien lo usa, en `onElegir`.
 */
export function ElegirDomicilio({ id, elegida, onElegir, error, estrecho = false }: {
  /** Del primer campo que falte: ahí va el foco si se quiere seguir sin elegir. */
  id: string
  elegida: UnidadElegida | null
  onElegir: (u: UnidadElegida | null) => void
  error?: string
  /** En un diálogo no caben cuatro columnas. */
  estrecho?: boolean
}) {
  const idTitulo = useId()
  const [e, setE] = useState<Elegidos>({})
  const [agregando, setAgregando] = useState<{ nivel: Nivel; texto: string } | null>(null)
  const [agregada, setAgregada] = useState<string | null>(null)
  // Desde dónde avanza el foco: el `body`, de donde esté; nulo, no tiene que avanzar.
  const avanzaDesde = useRef<Element | null>(null)
  const { releer } = useListas()

  const qColonias = useColonias()
  const deAntes = qColonias.data === null
  const qCalles = useCalles(!!qColonias.data)
  const colonias = qColonias.data ?? []
  const calles = qCalles.data ?? []
  const usaColonias = colonias.length > 0
  const usaEdificios = calles.some((c) => (c.edificios ?? 0) > 0)

  const conocido = useDomicilio(elegida ?? e.previa ?? null)
  const callePrevia = conocido && (elegida ?? e.previa) ? calleDe(calles, (elegida ?? e.previa)!, conocido) : undefined

  const opColonias: Opcion[] = [
    ...colonias.map((c) => ({ id: c.id, nombre: c.nombre, derecha: cuantos(c.calles, 'calle', 'calles') })),
    // Las calles de antes de usar colonias: sin esto no se podrían elegir.
    ...(calles.some((c) => !c.coloniaId) ? [{ id: SIN, nombre: 'Sin colonia', derecha: cuantos(calles.filter((c) => !c.coloniaId).length, 'calle', 'calles'), aparte: 'despues' as const }] : []),
  ]
  const colonia = !usaColonias ? undefined : opColonias.find((o) => o.id === (e.coloniaId ?? (callePrevia && (callePrevia.coloniaId ?? SIN)))) ?? unica(opColonias)
  const deLaColonia = !usaColonias ? calles : colonia ? calles.filter((c) => (c.coloniaId ?? SIN) === colonia.id) : []
  const calle = deLaColonia.find((c) => c.id === (e.calleId ?? callePrevia?.id)) ?? unica(deLaColonia)
  const calleConEdificios = (calle?.edificios ?? 0) > 0

  const qEdificios = useEdificios(calleConEdificios && !elegida ? calle!.id : undefined)
  const opEdificios: Opcion[] = !qEdificios.data ? [] : [
    ...(qEdificios.data.sinEdificio > 0 ? [{ id: SIN, nombre: `Sin edificio (${cuantos(qEdificios.data.sinEdificio, 'casa', 'casas')})`, aparte: 'antes' as const }] : []),
    ...qEdificios.data.edificios.map((x) => ({ id: x.id, nombre: x.nombre, derecha: cuantos(x.unidades, 'depto', 'deptos') })),
  ]
  const edificioPrevio = e.previa && conocido && (conocido.edificio ? opEdificios.find((o) => o.id !== SIN && identidad('edificio', o.nombre) === identidad('edificio', conocido.edificio!)) : opEdificios.find((o) => o.id === SIN))
  const edificio = calleConEdificios ? opEdificios.find((o) => o.id === e.edificioId) ?? edificioPrevio ?? unica(opEdificios) : undefined
  const edificioId = edificio && edificio.id !== SIN ? edificio.id : null

  const qUnidades = useUnidadesDe(calle?.id, edificioId, !elegida && (!calleConEdificios || !!edificio))
  const opUnidades: Opcion[] = (qUnidades.data ?? []).map((u) => ({ id: u.id, nombre: u.interior, derecha: u.conResidentes ? 'Con residentes' : 'Vacío' }))

  const visibles = NIVELES.filter((n) => (n === 'colonia' ? usaColonias : n === 'edificio' ? usaEdificios : true))
  const falta: Nivel = usaColonias && !colonia ? 'colonia' : !calle ? 'calle' : calleConEdificios && !edificio ? 'edificio' : 'interior'
  const idDe = (n: Nivel) => (n === falta ? id : `${id}-${n}`)
  const listas = !!qCalles.data
  const cargandoFalta = !listas || (falta === 'edificio' ? qEdificios.isPending : falta === 'interior' && qUnidades.isPending)

  // El foco sigue al primer nivel que falta. Los que se llenan solos se saltan, a veces hasta que llega su lista; si la persona ya se fue a otro campo, se queda ahí.
  useEffect(() => {
    if (!avanzaDesde.current || !listas || agregando) return
    const activo = document.activeElement
    if (activo && activo !== document.body && avanzaDesde.current !== document.body && activo !== avanzaDesde.current) { avanzaDesde.current = null; return }
    document.getElementById(id)?.focus()
    avanzaDesde.current = cargandoFalta ? document.activeElement : null
  }, [falta, cargandoFalta, listas, agregando, id, e])

  const elegirNivel = (nuevos: Elegidos) => { avanzaDesde.current = document.activeElement; setE(nuevos) }
  const completar = (u: UnidadElegida, nueva = false) => {
    avanzaDesde.current = null
    setAgregando(null)
    setAgregada(nueva ? u.id : null)
    setE({})
    onElegir(u)
  }
  // Cambiar un nivel limpia los de abajo: solo se conservan los de arriba.
  const elegir = (nivel: Nivel, x: string) => {
    if (nivel === 'colonia') elegirNivel({ coloniaId: x })
    else if (nivel === 'calle') elegirNivel({ coloniaId: calles.find((c) => c.id === x)?.coloniaId ?? SIN, calleId: x })
    else if (nivel === 'edificio') elegirNivel({ coloniaId: colonia?.id, calleId: calle?.id, edificioId: x })
    else {
      const u = qUnidades.data?.find((y) => y.id === x)
      if (u && calle) completar({ id: u.id, clave: u.clave, domicilio: { colonia: calle.colonia ?? null, calle: calle.nombre, edificio: edificioId ? edificio!.nombre : null, interior: u.interior } })
    }
  }

  if (elegida) {
    const p = conocido && enPalabras({ ...conocido, colonia: conocido.colonia ?? callePrevia?.colonia })
    return (
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>Domicilio</Typography>
        <Box sx={{ border: 1, borderColor: 'hairline', borderRadius: 2, bgcolor: 'paper', p: 3, display: 'flex', alignItems: 'center', gap: 3 }}>
          <CheckCircleIcon aria-hidden="true" sx={{ color: cobranza.ok.ink, fontSize: 26, flexShrink: 0, display: { xs: 'none', sm: 'block' } }} />
          <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
            <Box sx={{ fontWeight: 700 }}>{p?.casa ?? elegida.clave}</Box>
            {p && <Box sx={{ color: 'text.secondary' }}>{p.donde}</Box>}
            <Box role={agregada ? 'status' : undefined} sx={{ color: cobranza.ok.ink, fontWeight: 600, fontSize: 14 }}>{agregada === elegida.id && 'Agregado a las listas.'}</Box>
          </Box>
          <Button variant="outlined" onClick={() => { elegirNivel({ previa: elegida }); onElegir(null) }} sx={{ ...TOCA, flexShrink: 0 }}>Cambiar</Button>
        </Box>
      </Box>
    )
  }
  if (deAntes) return <UnidadDeAntes id={id} onElegir={(u) => completar(u)} error={error} />
  if (!listas) {
    const fallo = qColonias.isError || qCalles.isError
    const reintentar = () => { void qColonias.refetch(); if (qCalles.isError) void qCalles.refetch() }
    return (
      <Box>
        <Typography component="h2" sx={{ fontWeight: 700, mb: 1 }}>Domicilio</Typography>
        {fallo && !qColonias.isFetching && !qCalles.isFetching
          ? <AvisoDeError titulo="No se pudieron cargar los domicilios." accion={<Button id={id} variant="outlined" onClick={reintentar} sx={TOCA}>Reintentar</Button>}>Lo que ya escribiste no se pierde.</AvisoDeError>
          : <Typography sx={{ color: 'text.secondary', minHeight: 56 }}>Cargando domicilios…</Typography>}
        {error && <Typography role="alert" color="error" sx={{ mt: 1 }}>{error}</Typography>}
      </Box>
    )
  }

  const columnas = (n: number) => `repeat(${Math.min(n, visibles.length)}, minmax(0, 1fr))`
  const comun = (nivel: Nivel) => ({ nivel, id: idDe(nivel), detras: !!agregando, onAgregar: (texto: string) => setAgregando({ nivel, texto }), error: nivel === falta ? error : undefined })
  const NADA = { cargando: false, fallo: false, onReintentar: releer }
  return (
    <Box role="group" aria-labelledby={idTitulo}>
      <Typography id={idTitulo} component="h2" sx={{ fontWeight: 700, mb: 1 }}>Domicilio</Typography>
      {/* Enter elige en la lista; nunca manda el formulario con el domicilio a medias. */}
      <Box onKeyDown={(ev) => { if (ev.key === 'Enter') ev.preventDefault() }}
        sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: columnas(2), lg: columnas(estrecho ? 2 : 4) }, gap: 3, alignItems: 'start' }}>
        {usaColonias && <CampoDeNivel {...comun('colonia')} onElegir={(x) => elegir('colonia', x)} {...NADA} opciones={opColonias} valor={colonia ?? null} bloqueado={null} />}
        {/* Con otro nivel de arriba, el campo empieza de nuevo: no arrastra lo escrito. */}
        <CampoDeNivel key={`calle ${colonia?.id}`} {...comun('calle')} onElegir={(x) => elegir('calle', x)} {...NADA} valor={calle ? { id: calle.id, nombre: calle.nombre } : null} bloqueado={usaColonias && !colonia ? 'Primero la colonia' : null}
          opciones={deLaColonia.map((c) => ({ id: c.id, nombre: c.nombre, derecha: c.edificios ? cuantos(c.edificios, 'edificio', 'edificios') : cuantos(c.unidades, 'casa', 'casas') }))} />
        {usaEdificios && (
          <CampoDeNivel key={`edificio ${calle?.id}`} {...comun('edificio')} onElegir={(x) => elegir('edificio', x)} opciones={opEdificios} valor={edificio ?? null} cargando={qEdificios.isFetching && !qEdificios.data} fallo={qEdificios.isError && !qEdificios.data && !qEdificios.isFetching}
            onReintentar={() => void qEdificios.refetch()} bloqueado={!calle ? 'Primero la calle' : !calleConEdificios ? 'Esta calle no tiene edificios' : null} />
        )}
        <CampoDeNivel key={`interior ${calle?.id} ${edificio?.id}`} {...comun('interior')} onElegir={(x) => elegir('interior', x)} opciones={opUnidades} valor={null} cargando={qUnidades.isFetching && !qUnidades.data} fallo={qUnidades.isError && !qUnidades.data && !qUnidades.isFetching}
          onReintentar={() => void qUnidades.refetch()} bloqueado={!calle ? (usaEdificios ? 'Primero el edificio' : 'Primero la calle') : calleConEdificios && !edificio ? 'Primero el edificio' : null} />
      </Box>
      {agregando && (
        <AgregarDomicilio nivel={agregando.nivel} texto={agregando.texto} usaColonias={usaColonias} usaEdificios={usaEdificios} colonias={colonias} calles={calles}
          colonia={colonia && colonia.id !== SIN ? colonia : null} calle={agregando.nivel === 'colonia' || agregando.nivel === 'calle' ? null : calle ?? null}
          edificio={agregando.nivel === 'interior' && edificioId ? edificio! : null} edificios={qEdificios.data?.edificios ?? []} unidades={qUnidades.data ?? []}
          onCerrar={() => setAgregando(null)}
          onUsar={(nivel, x) => {
            setAgregando(null)
            elegir(nivel, x)
            // Al cerrarse, el diálogo regresa el foco al campo que lo abrió, y de ahí avanza.
            avanzaDesde.current = nivel === 'interior' ? null : document.body
          }}
          onExistente={(u) => completar(u)}
          onAgregada={(u) => { completar(u, true); releer() }} />
      )}
    </Box>
  )
}
