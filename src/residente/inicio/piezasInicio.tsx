import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import AccountBalanceIcon from '@mui/icons-material/AccountBalance'
import ScheduleIcon from '@mui/icons-material/Schedule'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CubiertoPorCasa } from '../../componentes/CubiertoPorCasa'
import { EstadoAdministrativo, EstadoCobranza } from '../../componentes/Indicadores'
import { suspendidoVigente } from '../../lib/estadoCobranza'
import { formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import { cobranza, pagoEnLinea } from '../../tema/tokens'
import { RUTA_BASE, RUTA_PAGAR, rutaDelPago } from '../Shell'
import { AvisoCaja, Esqueleto, Hueso, Monto, Mono, soloLector, Subtitulo, Tarjeta, textoSutil } from '../piezas'
import { avisoDePago, fraseDelTag, mesesDelConcepto, numeroDeTag, type ConceptoAdeudo, type TagResidente } from '../textos'
import type { components } from '../../api/tipos'
import type { OfertaDeInicio } from '../pagos/pago'
import { CARGO_SERVICIO_CENTAVOS, vencimientoCorto } from '../pagos/spei'

export type Adeudo = components['schemas']['AdeudoResidenteDto']

/** El rojo de "Moroso" y el verde de "Al corriente", los mismos de la píldora. */
export const ROJO = cobranza.suspenderMoroso.bg
export const VERDE = cobranza.ok.ink

/** Hoy en la zona de la privada, para "Al vie 18 dic 2026". Solo se muestra; ningún mes de cobranza sale de aquí. */
function hoyEnMonterrey(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Monterrey', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

export function vehiculoDe(t: Pick<TagResidente, 'vehiculo'>): string {
  const v = t.vehiculo
  if (!v) return 'Sin vehículo'
  return [v.marcaModelo, v.placas].filter(Boolean).join(' · ') || 'Vehículo sin datos'
}

function etiquetaDeConcepto(c: ConceptoAdeudo, tags: TagResidente[]) {
  if (c.tipo === 'cuota_unidad') return <>Casa {c.unidad} · {formatoMoneda(c.precioUnitarioCentavos)} al mes</>
  const t = tags.find((x) => x.id === c.tagId)
  const marca = t?.vehiculo?.marcaModelo
  return <>TAG <Mono>{numeroDeTag(c.numero ?? '')}</Mono>{marca ? ` · ${marca}` : ''}</>
}

function resumen(a: Adeudo): string {
  const tags = a.conceptos.filter((c) => c.tipo === 'mensual').length
  const casa = a.conceptos.some((c) => c.tipo === 'cuota_unidad')
  const partes = [tags > 0 ? `${tags} ${tags === 1 ? 'TAG' : 'TAGs'}` : null, casa ? 'cuota de la casa' : null].filter(Boolean)
  return `Al ${formatoFechaConDia(hoyEnMonterrey())}${partes.length ? ` · ${partes.join(' y ')}` : ''}`
}

const fila = { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 3, rowGap: 0.5, py: 2.5, borderBottom: 1, borderColor: 'hairline' } as const

/**
 * "Lo que debes hoy" (12, 13 y 22; 020-f2 frame 01): total, cómo pagar (`pagar`: el botón «Pagar $X en línea» o el bloque de la caja,
 * lo decide Inicio) y desglose por TAG o por casa. En md el título va arriba, fuera de la tarjeta, como «Tus TAGs» (lo pone Inicio).
 */
export function LoQueDebes({ adeudo, tags, variante, pagar }: { adeudo: Adeudo; tags: TagResidente[]; variante: 'xs' | 'sm' | 'md'; pagar: ReactNode }) {
  const debe = adeudo.totalCentavos > 0
  const total = (
    <Box>
      {variante !== 'md' && <Subtitulo>Lo que debes hoy</Subtitulo>}
      <Monto sx={{ display: 'block', fontSize: 32, lineHeight: 1.1, mt: variante === 'md' ? 0 : 1, mb: 1, color: debe ? 'text.primary' : VERDE }}>{formatoMoneda(adeudo.totalCentavos)}</Monto>
      <Box sx={textoSutil}>{debe ? resumen(adeudo) : 'Estás al corriente.'}</Box>
      {/* `ComoPagar` puede no pintar nada: sin margen de sobra. */}
      <Box sx={{ mt: 3, '&:empty': { display: 'none' } }}>{pagar}</Box>
    </Box>
  )
  const desglose = debe && (
    <Box component="ul" aria-label={adeudo.conceptos.some((c) => c.tipo === 'cuota_unidad') ? 'Desglose por casa' : 'Desglose por TAG'} sx={{ listStyle: 'none', m: 0, mt: variante === 'sm' ? 0 : 3, p: 0, borderTop: 1, borderColor: 'hairline' }}>
      {adeudo.conceptos.map((c) => (
        <Box component="li" key={`${c.tipo}-${c.tagId ?? c.unidad}`} sx={fila}>
          <span>{etiquetaDeConcepto(c, tags)}</span>
          <Box component="span" sx={{ ...textoSutil, gridColumn: 1 }}>{mesesDelConcepto(c)}</Box>
          <Monto sx={{ gridRow: '1 / span 2', gridColumn: 2, alignSelf: 'center', textAlign: 'right' }}>{formatoMoneda(c.importeCentavos)}</Monto>
        </Box>
      ))}
      {adeudo.ivaCentavos > 0 && (
        <Box component="li" sx={fila}>
          <span>IVA</span>
          <Monto sx={{ gridColumn: 2, textAlign: 'right' }}>{formatoMoneda(adeudo.ivaCentavos)}</Monto>
        </Box>
      )}
      <Box component="li" sx={{ ...fila, borderBottom: 0, borderTop: '2px solid', borderTopColor: 'text.primary', fontWeight: 700 }}>
        <span>Total</span>
        <Monto sx={{ gridColumn: 2, textAlign: 'right' }}>{formatoMoneda(adeudo.totalCentavos)}</Monto>
      </Box>
    </Box>
  )
  return (
    <Tarjeta etiqueta={variante === 'md' ? undefined : 'Lo que debes'} sx={{ borderLeft: `4px solid ${debe ? ROJO : VERDE}`, ...(variante === 'md' ? { display: 'grid', alignContent: 'center' } : {}) }}>
      <Box sx={{ p: 4, ...(variante === 'sm' && debe ? { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 6, alignItems: 'start' } : {}) }}>
        {total}
        {desglose}
      </Box>
    </Tarjeta>
  )
}

/**
 * Cómo pagar, en «Lo que debes hoy» (diseño 025, frames 01, 09 y 11). `oferta` nula: la privada no tiene el pago en línea (el bloque de la
 * caja, si debe). El botón ya no lleva monto (D-1) y lleva a Pagar; debajo, el medio y el cargo antes de entrar (LFPC art. 7 Bis).
 */
export function ComoPagar({ oferta, debe }: { oferta: OfertaDeInicio | null; debe: boolean }) {
  if (oferta === null) return debe ? <AvisoCaja /> : null
  const cargo = formatoMoneda(CARGO_SERVICIO_CENTAVOS)
  switch (oferta.tipo) {
    case 'boton':
      return (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <Button component={Link} to={RUTA_PAGAR} variant="contained" size="large" fullWidth startIcon={<AccountBalanceIcon />} sx={{ minHeight: 48 }}>
            Pagar en línea
          </Button>
          <Box sx={{ ...textoSutil, textAlign: 'center' }}>
            Por transferencia SPEI desde tu banco.{oferta.anualidad ? ' Mensualidad o anualidad, tú eliges.' : ''}
            <br />Cargo por servicio en línea: {cargo} por pago. En la caja no se cobra.
          </Box>
        </Box>
      )
    case 'siguiente':
      // Q-3 B (frame 11): el servidor guardó la elección; Pagar ofrece directo el pago que sigue.
      return (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <Button component={Link} to={RUTA_PAGAR} variant="contained" size="large" fullWidth startIcon={<AccountBalanceIcon />} sx={{ minHeight: 48 }}>
            Pago {oferta.numero} de {oferta.de} · {formatoMoneda(oferta.importeCentavos)}
          </Button>
          <Box sx={{ ...textoSutil, textAlign: 'center' }}>Por transferencia SPEI. Incluye el cargo por servicio en línea de {cargo}.</Box>
        </Box>
      )
    case 'transferencia':
      // Frame 09: con SPEI la espera dura horas; el monto, el vencimiento y los datos para transferir.
      return (
        <Box role="status" sx={{ display: 'flex', gap: 2.5, alignItems: 'flex-start', bgcolor: pagoEnLinea.enProceso.bg, borderRadius: 1.5, px: 3, py: 2.5, fontSize: 14 }}>
          <ScheduleIcon aria-hidden="true" sx={{ fontSize: 20, color: pagoEnLinea.enProceso.ink, mt: '1px' }} />
          <Box sx={{ display: 'grid', gap: 1 }}>
            <Box component="strong" sx={{ fontSize: 15 }}>Esperando tu transferencia de {formatoMoneda(oferta.importeCentavos)}</Box>
            <span>Vence el {vencimientoCorto(oferta.expiraEn)}. Cuando llegue, lo aplicamos y te damos tu ticket.</span>
            <Button component={Link} to={rutaDelPago(oferta.id)} variant="contained" sx={{ justifySelf: 'start', minHeight: 44, mt: 1 }}>Ver datos para transferir</Button>
          </Box>
        </Box>
      )
    case 'continuar':
      return (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <Button component={Link} to={RUTA_PAGAR} variant="contained" size="large" fullWidth sx={{ minHeight: 48 }}>
            Continuar con tu pago de {formatoMoneda(oferta.totalCentavos)}
          </Button>
          <Box sx={{ ...textoSutil, textAlign: 'center' }}>Ya empezaste este pago en línea. No se cobra dos veces.</Box>
        </Box>
      )
    case 'caja':
      return debe || oferta.texto ? <AvisoCaja texto={oferta.texto} /> : null
    case 'nada':
      return null
    case 'esperando':
      return <Esqueleto><Hueso ancho="100%" alto={48} /></Esqueleto>
  }
}

/** Estatus de la casa en una privada que cobra por casa (13). Solo sale si la casa debe. */
export function TarjetaCasa({ concepto }: { concepto: ConceptoAdeudo }) {
  const texto = concepto.estadoCobranza === 'SUSPENDER'
    ? 'Tus TAGs no abren la pluma hasta que pagues la cuota de la casa.'
    : concepto.estadoCobranza === 'MOROSO' ? `${avisoDePago(concepto) ?? 'Paga en la caja'}.` : 'Aún no tiene pagos. Acércate a la caja.'
  return (
    <Tarjeta titulo={`Tu casa ${concepto.unidad ?? ''}`} accion={<EstadoCobranza estado={concepto.estadoCobranza} />}>
      <Box sx={{ px: 4, py: 3 }}>{texto}</Box>
    </Tarjeta>
  )
}

/** Tarjeta de un TAG (12): número, estatus, vehículo, qué pasa en la pluma y lo que debe. Toda la tarjeta lleva al detalle. */
export function TarjetaTag({ tag, concepto }: { tag: TagResidente; concepto?: ConceptoAdeudo }) {
  const frase = fraseDelTag(tag, concepto)
  return (
    <Box component="li" sx={{ listStyle: 'none', minWidth: 0 }}>
      <Box
        component={Link}
        to={`${RUTA_BASE}/tags/${tag.id}`}
        sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 24px', columnGap: 2, rowGap: 1.5, alignItems: 'center', p: 3, pl: 4, height: '100%', bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, color: 'text.primary', textDecoration: 'none', '&:hover': { borderColor: 'primary.main' } }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Mono><Box component="span" sx={{ fontSize: 18, fontWeight: 700, letterSpacing: '.02em' }}>{numeroDeTag(tag.numero)}</Box></Mono>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {tag.sinCobro && !tag.suspendido?.vigente ? <CubiertoPorCasa /> : <EstadoCobranza estado={tag.estadoCobranza} suspendido={suspendidoVigente(tag.suspendido)} />}
            <EstadoAdministrativo estado={tag.estadoAdmin} />
          </Box>
        </Box>
        <Box sx={{ fontSize: 14, color: 'text.secondary', gridColumn: 1 }}>{vehiculoDe(tag)}</Box>
        {frase && <Box sx={{ fontSize: 14, gridColumn: 1 }}>{frase}</Box>}
        {!tag.sinCobro && (
          <Box sx={{ gridColumn: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            {concepto ? (
              <>
                <Monto sx={{ fontSize: 15, color: ROJO }}>Debes {formatoMoneda(concepto.importeCentavos)}</Monto>
                <Box component="span" sx={textoSutil}>{mesesDelConcepto(concepto)}</Box>
              </>
            ) : (
              <Box component="span" sx={textoSutil}>No debes nada</Box>
            )}
          </Box>
        )}
        <Box component="span" sx={soloLector}>, ver detalle</Box>
        <ChevronRightIcon aria-hidden="true" sx={{ gridColumn: 2, gridRow: '1 / span 4', color: 'text.secondary' }} />
      </Box>
    </Box>
  )
}
