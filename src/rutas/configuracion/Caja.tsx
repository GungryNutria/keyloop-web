import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/cliente'
import type { Cabeceras } from '../../api/sondeo'
import { useAviso } from '../../componentes/Avisos'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { claveDeConteo, leerConteo } from '../../lib/conteoEnCurso'
import { formatoFecha, formatoHora, formatoMoneda } from '../../lib/formato'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { claveCierre } from '../corte/datos'
import { piezasDe } from '../corte/denominaciones'
import { MONO } from '../corte/Etiquetas'
import type { CajaInicial, ConteoDeCaja } from './cajaInicial'
import { ContarCajaInicial } from './ContarCajaInicial'
import { CuentaDeLaCaja, TablaDelConteo } from './ConteoDeLaCaja'
import { useConfiguracion } from './datos'

const pedirCaja = (headers?: Cabeceras) => exigir(api.GET('/api/v1/configuracion/caja-inicial', { headers }))

/** SCRUM-82: el dinero con el que empieza la caja de la privada activa. Se puede volver a contar hasta el primer corte. */
export function Caja({ sesion }: { sesion: SesionVista }) {
  const privadaId = sesion.privadaActiva?.id ?? ''
  const usuarioId = sesion.usuario.id
  const clientes = useQueryClient()
  const avisar = useAviso()
  const config = useConfiguracion()
  const consulta = useQuery({ queryKey: ['caja-inicial', privadaId], queryFn: () => pedirCaja() })
  const [contando, setContando] = useState(false)
  // Después de guardar o de cancelar, el foco va al título de lo guardado, que apenas aparece.
  const alTitulo = useRef(false)
  useEffect(() => {
    const titulo = alTitulo.current && document.querySelector<HTMLElement>('[data-titulo-de-caja]')
    if (!titulo) return
    alTitulo.current = false
    titulo.focus()
  })

  // Con datos se sigue contando aunque falle una relectura.
  if ((config.isError && !config.data) || (consulta.isError && !consulta.data)) return <ErrorConReintento error={config.error ?? consulta.error} onReintentar={() => { void config.refetch(); void consulta.refetch() }} />
  if (!config.data || !consulta.data) return <Cargando />
  const caja = consulta.data
  const { hoy, zonaHoraria: zona } = config.data
  const terminar = () => { alTitulo.current = true; setContando(false) }
  if (caja.estado === 'enUso') return <EnUso caja={caja} hoy={hoy} zona={zona} />

  const clave = claveDeConteo(usuarioId, privadaId, 'caja-inicial')
  const guardado = leerConteo<ConteoDeCaja>(clave, hoy)
  if (contando || guardado || caja.estado === 'sinConfigurar') {
    return (
      <ContarCajaInicial
        key={privadaId} caja={caja} privada={sesion.privadaActiva?.nombre ?? ''} usuarioId={usuarioId} hoy={hoy} clave={clave} guardado={guardado}
        leer={async (headers) => {
          const c = await pedirCaja(headers)
          clientes.setQueryData(['caja-inicial', privadaId], c)
          return c
        }}
        onGuardada={(c) => {
          clientes.setQueryData(['caja-inicial', privadaId], c)
          // El corte ya se puede contar, y su saldo inicial sale de aquí.
          void clientes.invalidateQueries({ queryKey: claveCierre })
          avisar(`Caja guardada · ${formatoMoneda(c.montoCentavos ?? 0)}.`)
          terminar()
        }}
        enfocar={contando}
        onEnUso={() => { alTitulo.current = true; avisar('Ya se hizo el primer corte: tu conteo no se guardó.'); void consulta.refetch() }}
        onCancelar={caja.estado === 'configurada' ? terminar : null}
      />
    )
  }
  return (
    <Box sx={{ maxWidth: 640 }}>
      <Panel aria-label="Dinero contado en la caja">
        <LoContado titulo="Dinero contado en la caja" caja={caja} hoy={hoy} zona={zona} />
        <Box sx={{ borderTop: 1, borderColor: 'hairline', mt: 3, pt: 3 }}>
          <Typography>Puedes volver a contar hasta que se haga el primer corte.</Typography>
          <Typography>Si cancelas un gasto de antes de contar, vuelve a contar la caja.</Typography>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, flexWrap: 'wrap', mt: 3, '& > *': { minHeight: 44, flex: { xs: '1 1 auto', sm: 'none' } } }}>
            <Button variant="outlined" onClick={() => setContando(true)}>Volver a contar</Button>
            <Button variant="contained" component={Link} to="/corte">Ir a Corte de caja</Button>
          </Box>
        </Box>
      </Panel>
    </Box>
  )
}

const Titulo = ({ children }: { children: string }) => (
  <Typography data-titulo-de-caja tabIndex={-1} variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, outline: 'none' }}>{children}</Typography>
)

/** Frame 03: cuánto, quién y cuándo, y sus piezas. */
function LoContado({ titulo, caja, hoy, zona }: { titulo: string; caja: CajaInicial; hoy: string; zona: string }) {
  const monto = caja.montoCentavos ?? 0
  const dia = caja.guardadoEn && new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(new Date(caja.guardadoEn))
  return (
    <>
      <Titulo>{titulo}</Titulo>
      <Typography sx={{ ...MONO, fontWeight: 700, fontSize: 28, mt: 1 }}>{formatoMoneda(monto)}</Typography>
      {caja.guardadoPor && dia && (
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>Lo contó {caja.guardadoPor.nombre} · {formatoFecha(dia)}, {formatoHora(caja.guardadoEn!, zona)}.</Typography>
      )}
      {/* Lo que ya se había movido al contar; `netoCentavos` es de ahora. */}
      <CuentaDeLaCaja contado={monto} neto={monto - (caja.saldoInicialCentavos ?? monto)} fecha={caja.fecha} hoy={hoy} guardada />
      <TablaDelConteo piezas={piezasDe(caja.desglose)} />
    </>
  )
}

/** Frames 04a y 04b: con cortes ya no se cambia. Si los cortes son de antes, no hay cifra que mostrar. */
function EnUso({ caja, hoy, zona }: { caja: CajaInicial; hoy: string; zona: string }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4, maxWidth: 640 }}>
      <Panel aria-label="La caja ya está en uso">
        <Titulo>La caja ya está en uso</Titulo>
        <Typography sx={{ mt: 2, mb: 1 }}>Ya se hizo el primer corte, así que el dinero inicial no se cambia aquí.</Typography>
        <Typography>Si falta o sobra dinero, ve a Corte de caja y usa «Meter o quitar dinero hoy» o «Corregir este corte».</Typography>
        <Button variant="contained" component={Link} to="/corte" sx={{ minHeight: 44, mt: 3 }}>Ir a Corte de caja</Button>
      </Panel>
      {caja.montoCentavos !== null && <Panel aria-label="Lo que se contó al empezar"><LoContado titulo="Lo que se contó al empezar" caja={caja} hoy={hoy} zona={zona} /></Panel>}
    </Box>
  )
}
