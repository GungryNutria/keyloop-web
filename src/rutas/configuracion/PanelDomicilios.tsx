import CancelIcon from '@mui/icons-material/CancelOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { useMutation } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { Campo } from '../../componentes/Campo'
import { Panel } from '../../componentes/Panel'
import { descargarArchivo } from '../../lib/descarga'
import { formatoNumero } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { colores } from '../../tema/tokens'
import { mensajeDe } from './datos'
import { useTandas, VerMas } from './Tandas'
import { cambiosDeDomicilios, motivosDe, tituloNoCoinciden } from './textosDomicilios'

type Resumen = components['schemas']['ResumenImportacionDto']
type Fila = Resumen['noNormalizadas'][number]

const TODOS = 'todos'
const CAJA = { maxHeight: 'max(18rem, calc(100vh - 24rem))', overflow: 'auto', overscrollBehavior: 'contain', '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 } } as const

/** Los domicilios de la privada con sus ids, para copiarlos a la hoja Titulares. */
export function DescargarDomicilios() {
  const lista = useMutation({ mutationFn: () => descargarArchivo('/api/v1/domicilios/catalogo.xlsx', 'domicilios.xlsx') })
  const { error } = lista
  return (
    <Box sx={{ mt: 4, pt: 3, borderTop: 1, borderColor: 'hairline' }}>
      <Typography sx={{ mb: 2 }}>¿Vas a subir residentes? Descarga los domicilios de esta privada y copia el <Box component="strong" sx={{ fontWeight: 700 }}>domicilio_id</Box> de cada casa en la hoja Titulares.</Typography>
      <Button variant="outlined" disabled={lista.isPending} onClick={() => lista.mutate()}>Descargar los domicilios</Button>
      {/* La API anterior no tiene esta ruta. */}
      {error && <Typography role="alert" color="error" sx={{ mt: 2 }}>{error instanceof ErrorDeApi && error.estado === 404 ? 'La lista de domicilios todavía no está disponible.' : mensajeDe(error)}</Typography>}
    </Box>
  )
}

/** Las filas que no entran por su domicilio, con nombre, motivo y TAGs. */
export function DescargarNoCoinciden({ id, children }: { id: string; children: string }) {
  const lista = useMutation({ mutationFn: () => descargarArchivo(`/api/v1/importaciones/${encodeURIComponent(id)}/no-coinciden.xlsx`, 'no-coinciden.xlsx') })
  return (
    <Box>
      <Button variant="outlined" disabled={lista.isPending} onClick={() => lista.mutate()} sx={{ width: { xs: '100%', sm: 'auto' } }}>{children}</Button>
      {lista.error && <Typography role="alert" color="error" sx={{ mt: 1 }}>{mensajeDe(lista.error)}</Typography>}
    </Box>
  )
}

export function PanelDomicilios({ domicilios }: { domicilios: NonNullable<Resumen['domicilios']> }) {
  const cambios = cambiosDeDomicilios(domicilios)
  return (
    <Panel titulo="Domicilios del archivo">
      {cambios.length === 0 ? <Typography>El archivo no agrega ni cambia domicilios.</Typography> : (
        <Box component="ul" aria-label="Lo que agrega o cambia" sx={{ m: 0, p: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', columnGap: 6, rowGap: 1 }}>
          {cambios.map((c) => <li key={c}>{c}</li>)}
        </Box>
      )}
    </Panel>
  )
}

function Motivo({ children }: { children: string }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'flex-start', gap: 1, color: 'error.main', fontWeight: 700 }}>
      <CancelIcon aria-hidden="true" sx={{ fontSize: 18, mt: '3px' }} />{children}
    </Box>
  )
}

const loEscrito = (f: Fila) => f.direccion || 'Sin domicilio escrito'

/** El nombre solo viene al subir el archivo; una importación que se vuelve a consultar no lo trae. */
const traeNombres = (filas: Fila[]) => filas.some((f) => f.nombre !== undefined)
const nombreDe = (f: Fila) => f.nombre || 'Sin nombre'

function Filas({ filas, conNombre }: { filas: Fila[]; conNombre: boolean }) {
  const movil = useBajoSm()
  const tandas = useTandas(filas.length)
  const visibles = filas.slice(0, tandas.vistas)
  const foco = (i: number) => ({ id: tandas.idDe(i), tabIndex: -1 })
  return (
    <>
      <Box role="region" aria-label="Domicilios que no coinciden, desplazable" tabIndex={0} sx={{ ...CAJA, mt: 3 }}>
        {movil ? (
          <Box component="ul" aria-label="Domicilios que no coinciden" sx={{ m: 0, p: 0, listStyle: 'none', '& li': { py: 2, borderTop: 1, borderColor: 'hairline', overflowWrap: 'anywhere' } }}>
            {visibles.map((f, i) => (
              <li key={f.fila} {...foco(i)}>
                <Typography sx={{ fontWeight: 700 }}>Fila {f.fila}{conNombre && ` · ${nombreDe(f)}`}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>El Excel dice: {loEscrito(f)}</Typography>
                <Motivo>{f.motivo}</Motivo>
              </li>
            ))}
          </Box>
        ) : (
          <Box component="table" aria-label="Domicilios que no coinciden" sx={{
            width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', '& th, & td': { textAlign: 'left', verticalAlign: 'top', py: 1.5, pr: 3, overflowWrap: 'anywhere' },
            '& thead th': { position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper', boxShadow: `inset 0 -1px ${colores.hairline}` }, '& tbody tr': { borderBottom: 1, borderColor: 'hairline', outlineOffset: -2 },
          }}>
            <colgroup><col style={{ width: '6rem' }} />{conNombre && <col style={{ width: '24%' }} />}<col style={{ width: conNombre ? '34%' : '45%' }} /><col /></colgroup>
            <thead><tr><th scope="col">Fila</th>{conNombre && <th scope="col">Persona</th>}<th scope="col">El Excel dice</th><th scope="col">Por qué no entra</th></tr></thead>
            <tbody>{visibles.map((f, i) => <tr key={f.fila} {...foco(i)}><td>{f.fila}</td>{conNombre && <td>{nombreDe(f)}</td>}<td>{loEscrito(f)}</td><td><Motivo>{f.motivo}</Motivo></td></tr>)}</tbody>
          </Box>
        )}
      </Box>
      <VerMas tandas={tandas} que="domicilios que no coinciden" />
    </>
  )
}

/** Spec 058 (E2): las personas que no entran por su domicilio. La API puede dejar entrar un TAG de quien ya existía: cuáles quedan fuera solo lo dice la lista que se descarga. */
export function PanelNoCoinciden({ id, total, filas }: { id: string; total: number; filas: Fila[] }) {
  const [motivo, setMotivo] = useState(TODOS)
  const motivos = useMemo(() => motivosDe(filas), [filas])
  const elegidas = useMemo(() => (motivo === TODOS ? filas : filas.filter((f) => f.motivo === motivo)), [filas, motivo])
  const titulo = tituloNoCoinciden(total)
  const conNombre = traeNombres(filas)
  return (
    <Panel aria-label={titulo}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 280px auto' }, gap: 3, alignItems: 'end' }}>
        <Box>
          <Typography variant="h2" component="h2" sx={{ fontSize: 18, fontWeight: 700 }}>{titulo}</Typography>
          <Typography>Estas personas no entran, y si ya existían no cambian. La lista que descargas dice qué TAGs quedan fuera con cada una; los demás sí entran.{!conNombre && ' Ahí también están los nombres.'}</Typography>
          <Typography sx={{ mt: 1 }}>Corrige el Excel y vuelve a subirlo. Si falta una casa, agrégala en la hoja Domicilios.</Typography>
        </Box>
        <Campo etiqueta="Ver" select value={motivo} onChange={(e) => setMotivo(e.target.value)}>
          <MenuItem value={TODOS}>Todos ({formatoNumero(filas.length)})</MenuItem>
          {motivos.map(([m, n]) => <MenuItem key={m} value={m} sx={{ whiteSpace: 'normal' }}>{m} ({formatoNumero(n)})</MenuItem>)}
        </Campo>
        <DescargarNoCoinciden id={id}>Descargar esta lista</DescargarNoCoinciden>
      </Box>
      <Filas key={motivo} filas={elegidas} conNombre={conNombre} />
    </Panel>
  )
}
