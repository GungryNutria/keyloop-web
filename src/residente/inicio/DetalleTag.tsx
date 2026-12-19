import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { CubiertoPorCasa } from '../../componentes/CubiertoPorCasa'
import { EstadoAdministrativo, EstadoCobranza } from '../../componentes/Indicadores'
import { suspendidoVigente } from '../../lib/estadoCobranza'
import { formatoFecha, formatoMes, formatoMoneda } from '../../lib/formato'
import { claves, consultas } from '../api'
import { RUTA_BASE } from '../Shell'
import { AvisoCaja, Dato, Datos, ErrorDeBloque, Esqueleto, Hueso, Monto, Mono, Tarjeta, textoSutil } from '../piezas'
import { fraseDelTag, mesesDelConcepto, numeroDeTag } from '../textos'
import { useAdeudo } from './Inicio'
import { ROJO, vehiculoDe } from './piezasInicio'

// Detalle de TAG (maqueta 14). xs y sm: una columna. md: cabecera y, debajo, datos y últimos pagos en 2 columnas.
// Los últimos pagos de la API traen mes, folio y fecha (sin monto ni id del ticket): el PDF se descarga desde Mis tickets.

export function DetalleTag() {
  const { id = '' } = useParams()
  const tag = useQuery({ queryKey: claves.tag(id), queryFn: () => consultas.tag(id) })
  const adeudo = useAdeudo()

  const atras = (
    <Button component={Link} to={RUTA_BASE} startIcon={<ArrowBackIcon />} sx={{ justifySelf: 'start', px: 0, minHeight: 44 }}>Inicio</Button>
  )
  if (tag.isPending) {
    return (
      <>
        {atras}
        <Esqueleto><Tarjeta><Box sx={{ p: 4, display: 'grid', gap: 2 }}><Hueso ancho="40%" alto={28} /><Hueso ancho="60%" /><Hueso ancho="90%" /></Box></Tarjeta></Esqueleto>
      </>
    )
  }
  if (tag.isError) return <>{atras}<ErrorDeBloque error={tag.error} texto="No pudimos cargar este TAG. Reintenta." onReintentar={() => void tag.refetch()} /></>

  const t = tag.data
  const concepto = adeudo.data?.conceptos.find((c) => c.tipo === 'mensual' && c.tagId === t.id)
  const frase = fraseDelTag(t, concepto)
  const vigente = suspendidoVigente(t.suspendido)

  const cabecera = (
    <Tarjeta>
      <Box sx={{ p: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <NumeroGrande>{numeroDeTag(t.numero)}</NumeroGrande>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {t.sinCobro && !vigente ? <CubiertoPorCasa /> : <EstadoCobranza estado={t.estadoCobranza} suspendido={vigente} />}
            <EstadoAdministrativo estado={t.estadoAdmin} />
          </Box>
        </Box>
        <Box sx={{ ...textoSutil, fontSize: 14, mt: 1 }}>{vehiculoDe(t)}</Box>
        {frase && <Box sx={{ mt: 2 }}>{frase}</Box>}
      </Box>
    </Tarjeta>
  )

  const datos = (
    <Tarjeta etiqueta="Datos del TAG">
      <Datos>
        {!t.sinCobro && (
          <Dato etiqueta="Debes">
            {concepto ? (
              <>
                <Monto sx={{ color: ROJO }}>{formatoMoneda(concepto.importeCentavos)}</Monto>
                <Box sx={textoSutil}>{mesesDelConcepto(concepto)} · {formatoMoneda(concepto.precioUnitarioCentavos)} c/u</Box>
              </>
            ) : adeudo.isPending ? '…' : 'No debes nada'}
          </Dato>
        )}
        <Dato etiqueta="Pagado hasta">{t.pagadoHasta ? formatoMes(t.pagadoHasta) : 'Sin pagos'}</Dato>
        {vigente && <Dato etiqueta="Suspendido desde">{formatoMes(vigente.desde ?? '')} · No genera cobro</Dato>}
        <Dato etiqueta="Vehículo">{vehiculoDe(t)}</Dato>
        <Dato etiqueta="Unidad">{t.unidad ?? '—'}</Dato>
      </Datos>
      {concepto && <Box sx={{ px: 4, pb: 4 }}><AvisoCaja /></Box>}
    </Tarjeta>
  )

  const pagos = (
    <Tarjeta titulo="Últimos pagos" accion={<Button component={Link} to={`${RUTA_BASE}/tickets`} sx={{ minHeight: 44, px: 0 }}>Ver todos</Button>}>
      {t.ultimosPagos.length === 0 ? (
        <Box sx={{ p: 4, color: 'text.secondary' }}>Aún no hay pagos de este TAG.</Box>
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {t.ultimosPagos.map((p) => (
            <Box component="li" key={p.folio} sx={{ px: 4, py: 3, borderBottom: 1, borderColor: 'hairline', '&:last-of-type': { borderBottom: 0 } }}>
              <Box sx={{ fontWeight: 600 }}>Pagó hasta {formatoMes(p.mes)}</Box>
              <Box sx={textoSutil}>Ticket <Mono>{p.folio}</Mono> · {formatoFecha(p.fecha)}</Box>
            </Box>
          ))}
        </Box>
      )}
    </Tarjeta>
  )

  return (
    <>
      {atras}
      {cabecera}
      <Box sx={{ display: 'grid', gap: { xs: 3, sm: 4 }, gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1fr) minmax(0,1fr)' }, alignItems: 'start' }}>
        {datos}
        {pagos}
      </Box>
    </>
  )
}

function NumeroGrande({ children }: { children: string }) {
  return <Box component="h1" sx={{ m: 0, fontSize: 28, fontWeight: 700, letterSpacing: '.03em' }}><Mono>{children}</Mono></Box>
}
