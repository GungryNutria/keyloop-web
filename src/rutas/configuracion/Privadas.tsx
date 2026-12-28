import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { claveSesion, exigir } from '../../sesion/sesion'
import type { Modalidad } from '../../lib/casa'
import { mensajeDe } from './datos'
import { DatosReglamentos } from './DatosReglamentos'
import { NOMBRE_MODALIDAD, OpcionesDeModalidad } from './ModalidadCobro'

const SOLO_ENTEROS = /^\d+$/
const ZONAS = [
  ['America/Monterrey', 'Monterrey, Ciudad de México (centro)'],
  ['America/Cancun', 'Cancún (sureste)'],
  ['America/Chihuahua', 'Chihuahua'],
  ['America/Hermosillo', 'Hermosillo (sin horario de verano)'],
  ['America/Tijuana', 'Tijuana (noroeste)'],
] as const

const clavePrivadas = ['privadas'] as const

const MODALIDADES: { valor: Modalidad; descripcion: string }[] = [
  { valor: 'por_tag', descripcion: 'Cada TAG paga su propia mensualidad.' },
  { valor: 'por_unidad', descripcion: 'Una cuota mensual por casa cubre los TAGs de sus residentes; un TAG nuevo se cobra solo por el plástico.' },
]

// FX-8 paso 3 (spec 003): el administrador da de alta privadas; la privada activa no cambia sola.
function NuevaPrivada({ privadas, onListo }: { privadas: { id: string; nombre: string }[]; onListo: () => void }) {
  const [nombre, setNombre] = useState('')
  const [organizacion, setOrganizacion] = useState('')
  const [folio, setFolio] = useState('1')
  const [zona, setZona] = useState<string>(ZONAS[0][0])
  const [copiar, setCopiar] = useState('')
  // Spec 008 (pantalla 2): la modalidad se elige aquí; no se copia de la otra privada.
  const [modalidad, setModalidad] = useState<Modalidad>('por_tag')
  const idModalidad = useId()
  const [resumen, setResumen] = useState(false)
  const clientes = useQueryClient()
  const valido = nombre.trim() !== '' && organizacion.trim() !== '' && SOLO_ENTEROS.test(folio) && Number(folio) >= 1
  const origen = privadas.find((p) => p.id === copiar)
  const cambia = <T,>(poner: (v: T) => void) => (v: T) => { poner(v); setResumen(false) }

  const crear = useMutation({
    mutationFn: () =>
      exigir(api.POST('/api/v1/privadas', {
        body: { nombre: nombre.trim(), organizacionCarga: organizacion.trim(), zonaHoraria: zona, folioInicial: Number(folio), modalidadCobro: modalidad, ...(copiar ? { copiarConfiguracionDe: copiar } : {}) },
      })),
    onSuccess: () => {
      void clientes.invalidateQueries({ queryKey: claveSesion })
      void clientes.invalidateQueries({ queryKey: clavePrivadas })
      onListo()
    },
  })

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.4fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Panel titulo="Nueva privada">
        <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (valido) setResumen(true) }} onKeyDown={(e) => { if (e.key === 'Escape') onListo() }} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
          <Campo etiqueta="Nombre de la privada" autoFocus value={nombre} onChange={(e) => cambia(setNombre)(e.target.value)} />
          <Campo etiqueta="Organización para la carga al panel" value={organizacion} onChange={(e) => cambia(setOrganizacion)(e.target.value)} />
          <Campo etiqueta="Folio inicial (propio, nunca se copia)" value={folio} error={!SOLO_ENTEROS.test(folio) || Number(folio) < 1} helperText="Entero, 1 o más." onChange={(e) => cambia(setFolio)(e.target.value)} />
          <Campo etiqueta="Zona horaria" select value={zona} onChange={(e) => cambia(setZona)(e.target.value)}>
            {ZONAS.map(([id, etiqueta]) => <MenuItem key={id} value={id}>{etiqueta}</MenuItem>)}
          </Campo>
          <Box sx={{ gridColumn: '1 / -1' }}>
            <Campo etiqueta="Copiar la configuración de… (opcional)" select value={copiar} onChange={(e) => cambia(setCopiar)(e.target.value)}>
              <MenuItem value="">No copiar</MenuItem>
              {privadas.map((p) => <MenuItem key={p.id} value={p.id}>{p.nombre}</MenuItem>)}
            </Campo>
          </Box>
          <Box sx={{ gridColumn: '1 / -1' }}>
            <Typography id={idModalidad} variant="subtitle2" component="p" sx={{ mb: 1 }}>Modalidad de cobro</Typography>
            <OpcionesDeModalidad valor={modalidad} opciones={MODALIDADES} idEtiqueta={idModalidad} idAyuda={modalidad === 'por_unidad' ? `${idModalidad}-ayuda` : undefined} columnas onCambio={cambia(setModalidad)} />
            {modalidad === 'por_unidad' && <Typography id={`${idModalidad}-ayuda`} variant="body2" color="text.secondary" sx={{ mt: 1 }}>Con Por casa, captura la cuota mensual por casa en Precios antes de cobrar.</Typography>}
          </Box>
          <Box sx={{ gridColumn: '1 / -1', display: 'flex', gap: 3, justifyContent: 'flex-end' }}>
            <Button variant="outlined" onClick={onListo}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={!valido}>Ver resumen</Button>
          </Box>
        </Box>
        {resumen && (
          <Box sx={{ mt: 4 }}>
            <PanelConfirmar
              titulo="Resumen antes de guardar"
              filas={[['Privada', `${nombre.trim()} · ${organizacion.trim()} · folio inicial ${folio} · ${NOMBRE_MODALIDAD[modalidad]}`]]}
              nota={origen ? `Se copia la configuración de ${origen.nombre}.${modalidad === 'por_unidad' ? ' Cobro por casa: revisa la cuota mensual por casa en Precios antes de cobrar.' : ''}` : 'Sin copiar configuración: el administrador debe configurar los precios antes de cobrar.'}
              cargando={crear.isPending}
              error={mensajeDe(crear.error)}
              onConfirmar={() => crear.mutate()}
              onVolver={() => setResumen(false)}
            />
          </Box>
        )}
      </Panel>
      <Panel titulo="Al copiar la configuración">
        <Typography variant="subtitle2" color="primary">Se copia</Typography>
        <Typography>Precios, tasa de IVA, ciclos escolares, meses de gracia, días de aviso, día de inicio del periodo, métodos de pago, textos de agradecimiento y publicitario, y categorías de la carga. Los precios incluyen la cuota mensual por casa.</Typography>
        <Typography variant="subtitle2" color="error" sx={{ mt: 2 }}>No se copia</Typography>
        <Typography>Titulares, unidades, calles, TAGs, marbetes, tickets y folios. La modalidad de cobro tampoco: se elige aquí.</Typography>
      </Panel>
    </Box>
  )
}

export function Privadas() {
  const lista = useQuery({ queryKey: clavePrivadas, queryFn: () => exigir(api.GET('/api/v1/privadas')) })
  const [nueva, setNueva] = useState(false)
  if (lista.isPending) return <Cargando />
  if (lista.isError) return <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />
  if (nueva) return <NuevaPrivada privadas={lista.data} onListo={() => setNueva(false)} />
  return (
    <Box sx={{ display: 'grid', gap: 3, maxWidth: 720 }}>
      <Panel titulo={`Privadas (${lista.data.length})`}>
        {lista.data.length === 0 && <Typography color="text.secondary">Todavía no hay privadas. Da de alta la primera.</Typography>}
        <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {lista.data.map((p) => <li key={p.id}><Typography>{p.nombre}</Typography></li>)}
        </Box>
        <Button variant="outlined" sx={{ mt: 2 }} onClick={() => setNueva(true)}>Nueva privada</Button>
      </Panel>
      <DatosReglamentos />
    </Box>
  )
}
