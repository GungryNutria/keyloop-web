import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import FormControlLabel from '@mui/material/FormControlLabel'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as TeclaPulsada, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate, useParams, type NavigateFunction } from 'react-router-dom'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { useAlTerminar } from '../../componentes/Avisos'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { useDeclararSinGuardar } from '../../componentes/DatosSinGuardar'
import { FaltaEfectivo } from '../../componentes/FaltaEfectivo'
import { Cargando, ErrorConReintento, SinPrecios } from '../../componentes/Estados'
import { EstadoCobranza } from '../../componentes/Indicadores'
import { PromoDelRenglon } from '../../componentes/PromoDelRenglon'
import { Ruta } from '../../componentes/Ruta'
import { Tecla } from '../../componentes/Tecla'
import { TiraDeMeses } from '../../componentes/TiraDeMeses'
import { formatoMes, formatoMoneda } from '../../lib/formato'
import { textoDeCuotas, textoDeRenglon } from '../../lib/renglones'
import { esPadreDeFamilia } from '../../lib/accesoPadres'
import { casaDebe, esPorCasa, textoDeTagNuevoEnCasa } from '../../lib/casa'
import { efectoDeReanudar, leerPorReanudar, minimoParaReanudar, notaDelCobro, pagadoAntesDeSuspender, sigueSuspendido, type Reanuda } from '../../lib/reanudar'
import { etiquetaDeCobranza, textoDeCobranza, type Suspension } from '../../lib/estadoCobranza'
import type { Objetivo } from '../../lib/suspension'
import { CubiertoPorCasa } from '../../componentes/CubiertoPorCasa'
import { MISMO_IMPULSO_MS } from '../../lib/impulso'
import { crearCandado, type Candado } from '../../lib/candado'
import { faltaEfectivo } from '../../lib/efectivo'
import { errorDeAnularYCobrar, errorDeSustituir, NO_SE_ANULO, textoDeAnularYConfirmar, type MetodoDevolucion } from '../../lib/anulacion'
import { cuentaConSaldo, saldoSinDevolver, type CuentaConSaldo } from '../../lib/saldo'
import { vigenciaDelCiclo } from '../../lib/cicloEscolar'
import { actualizarAltaEnCurso, borrarAltaDe, borrarDelHistorial, guardarDelHistorial, hayAltaEnCurso, leerAltaGuardada, leerDelHistorial } from '../../lib/altaEnCurso'
import { useAnchoMinimo, useBajoMd } from '../../lib/medidas'
import { sumarMeses } from '../../lib/meses'
import { exigir, useSesion } from '../../sesion/sesion'
import { abrirSiLoEsperan, borrarDuda, deQuienEs, estadoDelTicket, guardarDuda, leerDuda, porQueSigue, sigueEnDuda, SIN_SABER, type Duda, type Envio } from './duda'
import { DudaPendiente } from './DudaPendiente'
import { SalidaEnDuda } from './SalidaEnDuda'
import { AvisoSuspendido, tituloCasaSuspendida, tituloTagSuspendido } from './AvisoSuspendido'
import { esSinTarifa, mensajeDe, useAccesoPadres, useCicloActual, useConfiguracion, useTarifa, type MetodoPago, type MetodosPromoCaja } from '../configuracion/datos'
import { useAtajo } from '../shell/Shell'
import { NotaDelTitular } from '../../componentes/NotaDelTitular'
import { yaGuardadaEn } from '../alta/documentosDelAlta'
import { faltanAlDarDeAlta, HORAS_PRE_REGISTRO, pasoQueFalta, rechazoDelCobro, VER_AL_TITULAR, YA_SE_GUARDO } from '../alta/reglasDocumentos'
import { faltaVehiculoNuevo, MSG_VEHICULO_NUEVO, NUMERO_DE_TAG, tagsConVehiculos, VEHICULO_NUEVO, type AltaPayload, type BorradorAlta, type TagConVehiculo } from '../alta/datos'
import { CamposVehiculoNuevo, SelectorVehiculo } from '../alta/VehiculoDelTag'
import { CampoNumeroDeTag } from './CampoNumeroDeTag'
import { regresoAlAlta, useClaveDeAlta, type RegresoAlAlta } from '../alta/altaEnCurso'
import { AlSalirSuelta, PerdioElPreRegistro, useSalida } from '../preRegistro/Avisos'
import { siVencio, soltar } from '../preRegistro/datos'
import { perdidaDe, soloDeLaCaja } from '../preRegistro/textos'
import { usePorCobrar, type EstadoDelCobro, type PorCobrar } from './porCobrar'
import { CLAVE_DISPONIBILIDAD, numerosDelEnvio, SeVende, TAG_QUE_NO_SIRVE, useDisponibilidad } from './disponibilidad'
import { useFicha, useTicket, type Borrador, type Ficha, type Propuesta, type VistaPrevia } from './datos'
import { avisoDeExceso, cuerpoDeDescuento, tagsVigentes, totalDeDescuento, type DescuentoAplicado, type TagElegible } from './descuento'
import { conDatosFiscales, estanCompletos, llevaFactura, useFacturacion, type CatalogoFiscal } from '../facturacion/datos'
import { FacturaDelCobro } from '../facturacion/FacturaDelCobro'
import { SinSaberFacturacion } from '../facturacion/SinSaberFacturacion'
import { DialogoDescuento } from './DialogoDescuento'
import { NotaReanudar } from './NotaReanudar'
import { AvisoPorAutorizar, porAutorizar, type PorAutorizar } from './AnulacionPorAutorizar'
import { cobraComo, type TipoTitular } from './cambioDeTipo'
import { rechazoPorCelular, TELEFONO_EN_USO } from './celularEnUso'
import { filaDeFicha, puntoDePartida, textoDePortaTags, textoSinRearmar } from './cobrarDeNuevo'
import { AvisoAnularYCobrar, AvisoDeSustituir, ComoSeDevuelve, CuentaDelSaldo, ErrorDeAnularYCobrar, SePuedeUsar, type Sustitucion } from './Sustituir'
import { periodoDe, SelectorMeses, TOPE_MESES } from './SelectorMeses'
import { CantidadPortaTag } from './CantidadPortaTag'
import { aceptaMetodo, avisoDePromos, metodoParaCalcular, type PromoDeCaja } from './promosDelMetodo'
import { CuotaCasaCobro, type CasaDelCobro } from './CuotaCasaCobro'
import { renglonesVencidos } from './vencidosDelCobro'
import { casaDePropuesta, casaDeUnidad } from './casaDelCobro'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const AYUDA_NUMERO = 'Escribe el número del TAG nuevo para confirmar'
// Spec 034 (R1): el método no viene elegido. Lo dice junto a los botones del método y junto a Confirmar.
const FALTA_METODO = 'Falta elegir el método de pago.'
const AYUDA_METODO = 'Elige el método de pago para confirmar'
const AYUDA_DEVOLVER = 'Elige cómo se devuelve para confirmar'
const REGISTRAR = 'Registrar entrega'
const METODO: Record<MetodoPago, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' }

export interface Fila {
  /** Clave estable de la fila: el id del TAG, o `alta-N` si el TAG es nuevo. */
  clave: string
  tagId: string | null
  altaIndice: number | null
  numero: string
  estadoActual: string
  /** Dato de la API con `estadoActual` en SUSPENDER (spec 017); la etiqueta siempre es "Moroso" (R2). `null` en los TAGs nuevos. */
  suspensionActual: Suspension | null
  original: 'mensual' | 'ciclo'
  esquema: 'mensual' | 'ciclo' | 'anual'
  desdeMes: string | null
  meses: number
  vigenteHasta: string
  /** Solo residentes (REQ-59): la API la manda nula para los demás tipos de titular y entonces no se ofrece "Anualidad". */
  anualidad: { desde: string; hasta: string } | null
  /** Meses vencidos que van antes de la anualidad (REQ-59); sin ellos la API responde 422 ADEUDO_PENDIENTE. */
  vencidas: { desde: string; meses: number } | null
  /** Spec 036: el TAG está suspendido y este ticket lo reactiva. `estadoActual` y `desdeMes` ya vienen como si no lo estuviera. */
  reanuda: Reanuda | null
  /** Solo en la tarjeta de un TAG nuevo de un titular existente (FX-4): el número se escribe en la tarjeta. El vehículo es
   * vacío, el id de uno del titular o `VEHICULO_NUEVO` con su marca y placas (SPEC 004): se crea con el ticket. */
  nuevo?: Omit<TagConVehiculo, 'numero'> & {
    /** Spec 033: `null` = la cajera no la tocó y vale lo que diga la promo; `true` o `false` es lo que ella decidió y ya no cambia solo. */
    porta: boolean | null
  }
}

// `tipos.ts` la declara no nula porque el openapi.json pierde el `| null` del objeto inline, pero la API la manda nula
// para todo titular que no es residente (cobro.dto.ts): se ensancha aquí hasta que el contrato lo diga.
type AnualidadPropuesta = Propuesta['renglones'][number]['anualidad'] | null

const filaDe = (r: Propuesta['renglones'][number]): Fila => {
  const a: AnualidadPropuesta = r.anualidad
  return {
    clave: r.tagId,
    tagId: r.tagId,
    altaIndice: null,
    numero: r.numero,
    estadoActual: r.estadoActual,
    suspensionActual: r.suspensionActual,
    original: r.esquema,
    esquema: r.esquema,
    desdeMes: r.desdeMes,
    meses: r.meses,
    vigenteHasta: r.vigenteHastaSugerida ?? '',
    anualidad: a ? { desde: a.desde, hasta: a.hasta } : null,
    vencidas: a?.vencidas?.desde && a.vencidas.meses ? { desde: a.vencidas.desde, meses: a.vencidas.meses } : null,
    reanuda: r.reanuda ?? null,
  }
}

/** Spec 024 (D-9): con anualidad, la tira raya también los meses vencidos que el ticket cobra antes de ella (frame 10). */
const porCobrarAnual = (f: Pick<Fila, 'anualidad' | 'vencidas'>) =>
  f.anualidad && f.vencidas ? { desde: f.vencidas.desde, hasta: f.anualidad.hasta } : f.anualidad

/** Spec 040 (A2): sin meses vencidos, 12 mensualidades y la anualidad cubren los mismos meses, y solo la anualidad lleva la promo. */
const doceEsAnual = (f: Fila, tipo: string | undefined) => tipo === 'residente' && !!f.anualidad && !f.vencidas && f.anualidad.desde === f.desdeMes

/**
 * La fila de un TAG nuevo: un mes o, si el titular es escolar, su ciclo (la API no le cobra por mes: 422 ESQUEMA_INVALIDO). Sin ciclo en
 * curso `vigencia` llega vacía y la cajera escribe «Vigente hasta».
 */
const filaNueva = (f: Pick<Fila, 'clave' | 'altaIndice' | 'numero'>, tipo: string | undefined, hoy: string, vigencia: string): Fila => ({
  ...f, tagId: null, estadoActual: 'SIN_PAGO', suspensionActual: null, vencidas: null, reanuda: null,
  ...(tipo === 'escolar' ? { original: 'ciclo', esquema: 'ciclo', desdeMes: null, meses: 0, vigenteHasta: vigencia, anualidad: null }
    : { original: 'mensual', esquema: 'mensual', desdeMes: hoy, meses: 1, vigenteHasta: '', anualidad: tipo === 'residente' ? { desde: hoy, hasta: sumarMeses(hoy, 11) } : null }),
})

const DEBEN = ['MOROSO', 'SUSPENDER', 'SIN_PAGO']
// REQ-49: desde "Reponer" el ticket trae solo los TAGs que deben. El TAG que se repone conserva su tarjeta (ahí se escribe el
// número nuevo), con 0 meses si está al corriente: sin meses no genera renglón.
const filasDe = (renglones: Propuesta['renglones'], reponer?: string): Fila[] =>
  !reponer ? renglones.map(filaDe)
    : renglones.filter((r) => r.tagId === reponer || DEBEN.includes(r.estadoActual)).map((r) => {
      const fila = filaDe(r)
      return DEBEN.includes(r.estadoActual) ? fila : { ...fila, esquema: 'mensual', meses: 0 }
    })

/** En duda, dentro del cobro. `porQue`: ya se reintentó y sigue igual. */
const enDudaPor = (porQue: string | null) => `${SIN_SABER} Mientras tanto no se puede cambiar nada.${porQue ? ` ${porQue}` : ''}`
/** Spec 050: 422 `DOCUMENTOS_REQUERIDOS`, con lo que falta; `null` si es otro error. */
const textoDeDocumentos = (e: Error, horas?: number) => { const f = faltanAlDarDeAlta(e); return f ? rechazoDelCobro(f, horas) : yaGuardadaEn(e) !== null ? YA_SE_GUARDO : null }

// Talón del cobro (DESIGN.md): banda con guilloché solo en pantalla, renglones por TAG y el total como la cifra más grande.
function Talon({ enDuda, porReintentar, vista, cargando, error, metodo, onConfirmar, confirmando, onCancelar, onAtras, accionDelError, errorConfirmar, compacto, numerosNuevos, numerosReposicion, ayudaNumero, efectos, puedeIntentar, descuento, sinTotal, enCasa, vacio, onActualizar, actualizando, cuenta, folioAnulado, anula, ayuda, decir, registrar, conFactura, idAyuda }: {
  /** El ticket va en camino o no se supo si se guardó: nada se cambia. */
  enDuda: boolean
  /** No se supo: solo queda «Reintentar» o «Cancelar». El texto del aviso. */
  porReintentar: string | null
  vista: VistaPrevia | undefined; cargando: boolean; error: ReactNode; metodo: MetodoPago | null; onConfirmar: () => void
  confirmando: boolean; onCancelar: () => void; errorConfirmar: ErrorDeApi | null
  /** Solo en el alta: regresa al alta con lo capturado. */
  onAtras: (() => void) | null
  /** Spec 050: lo que sigue tras ciertos rechazos del alta («Volver a Documentos», «Volver a Titular», «Ver al titular»). */
  accionDelError: { texto: string; onClick: () => void } | null
  /** Los números de los TAGs nuevos de un renglón, que no los trae. */
  numerosNuevos: (r: VistaPrevia['renglones'][number]) => string
  /** Falta el número del TAG nuevo de una reposición: no hay total todavía. */
  ayudaNumero?: string | null
  /** Números de los TAGs que se reponen, en el orden de los renglones de reposición. */
  numerosReposicion?: string[]
  /** Lo que pasará con cada TAG que se repone, dicho antes de confirmar (FX-5 paso 2). */
  efectos: string[]
  /** Faltan o fallan números de TAG: Confirmar sigue activo para llevar el foco al primer campo pendiente (FX-4 paso 4). */
  puedeIntentar: boolean
  /** Por debajo de 1024 px: sin Confirmar ni Cancelar (van en la barra de abajo) y sin región viva (la barra anuncia el total). */
  compacto: boolean
  /** Descuento libre aplicado (spec 006, mockup 05): se edita o se quita desde el talón. */
  descuento: { etiqueta: string; montoCentavos: number; nota: string; onEditar: () => void; onQuitar: () => void } | null
  /** Hay renglones pero no un total válido (el descuento ya no cabe): el total se muestra "—". */
  sinTotal: boolean
  /** Spec 008: el titular paga la cuota de su casa; sus TAGs nuevos son solo el plástico. */
  enCasa: boolean
  /** No hay nada que cobrar: sin total y sin poder confirmar. */
  vacio: boolean
  /** Spec 036 (15 y 16): lo que se ve ya no vale; hay que volver a leerlo antes de confirmar. */
  onActualizar: (() => void) | null
  actualizando: boolean
  /** Spec 043: el cobro sustituye a un anulado con saldo; `null` en uno normal. */
  cuenta: CuentaConSaldo | null
  folioAnulado: number | null
  /** Spec 052: el cobro también anula el ticket: el botón y el error lo dicen. */
  anula: boolean
  /** Qué falta elegir para confirmar; `null` si nada. */
  ayuda: string | null
  decir: (e: ErrorDeApi) => ReactNode
  /** Spec 042: una entrega en $0.00 no se cobra, se registra. */
  registrar: boolean
  /** Spec 044: «con factura» o «sin factura»; vacío mientras no se elige. */
  conFactura: string
  /** Lo que describe a Confirmar mientras está apagado. */
  idAyuda: string
}) {
  const total = sinTotal ? undefined : vista?.totalCentavos
  let reposicion = 0
  return (
    <Box component="section" aria-label="Vista previa del cobro" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, overflow: 'hidden', position: compacto ? 'static' : 'sticky', top: 0 }}>
      <Box aria-hidden="true" sx={{ height: 8, bgcolor: 'rgba(32, 56, 96, 0.12)', backgroundImage: 'repeating-linear-gradient(45deg, rgba(32,56,96,0.25) 0 1px, transparent 1px 4px)' }} />
      <Box sx={{ p: 4 }} aria-busy={cargando}>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>Vista previa del cobro</Typography>
        {error && <Typography role={compacto ? undefined : 'alert'} color="error" sx={{ mb: 2 }}>{error}</Typography>}
        {error && accionDelError && !errorConfirmar && !compacto && <Button variant="contained" fullWidth onClick={accionDelError.onClick} sx={{ mb: 3, minHeight: 44 }}>{accionDelError.texto}</Button>}
        {vista?.renglones.map((r, i) => (
          <Box key={i} sx={{ mb: 2 }}>
            {/* El importe nunca se parte (360 px): la descripción es la que pasa a otra línea, como en la Confirmación. */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <span>{r.tipo === 'cuota_unidad' ? textoDeCuotas(r) : textoDeRenglon(r, r.tipo === 'nuevo_tag' ? numerosNuevos(r) : r.tipo === 'reposicion' ? numerosReposicion?.[reposicion++] : undefined)}</span>
              <span style={{ ...MONO, whiteSpace: 'nowrap' }}>{formatoMoneda(r.importeCentavos)}</span>
            </Box>
            {r.tipo === 'cuota_unidad' && vista.casa && (() => {
              const c = vista.casa
              const n = c.tagsCubiertos.length
              const conTags = n > 0 && !casaDebe(c.estadoNuevo) ? ` · ${n} ${n === 1 ? 'TAG' : 'TAGs'} al corriente` : ''
              return <Typography variant="body2" sx={{ color: 'text.secondary' }}>Casa pagada hasta {c.pagadoHastaNuevo ? formatoMes(c.pagadoHastaNuevo) : '—'} · {textoDeCobranza(c.estadoNuevo, c.suspensionNueva)}{conTags}</Typography>
            })()}
            {r.tipo === 'nuevo_tag' && enCasa && <Typography variant="body2" sx={{ color: 'text.secondary' }}>Plástico · cubierto por la casa</Typography>}
            <PromoDelRenglon renglon={r} />
            {r.numero && vista.renglones.findLastIndex((x) => x.numero === r.numero) === i && (() => {
              const t = vista.tags.find((x) => x.numero === r.numero)
              return t ? <Typography variant="body2" sx={{ color: 'text.secondary' }}>Pagado hasta {formatoMes(t.pagadoHastaNuevo)} · {textoDeCobranza(t.estadoNuevo, t.suspensionNueva)}</Typography> : null
            })()}
          </Box>
        ))}
        {efectos.map((e) => <Typography key={e} variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>{e}</Typography>)}
        {descuento && (
          <Box sx={{ borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2 }}>
            <Linea k={descuento.etiqueta} v={`−${formatoMoneda(descuento.montoCentavos)}`} />
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>{descuento.nota}</Typography>
            <Box sx={{ display: 'flex', gap: 1, ml: -2, '& .MuiButton-root': { minHeight: compacto ? 44 : undefined } }}>
              <Button variant="text" size="small" disabled={enDuda} onClick={descuento.onEditar}>Editar</Button>
              <Button variant="text" size="small" disabled={enDuda} onClick={descuento.onQuitar} aria-label="Quitar el descuento">Quitar</Button>
            </Box>
          </Box>
        )}
        {vista && !sinTotal && (vista.ajusteCentavos > 0 || vista.ivaCentavos > 0) && (
          <Box sx={{ borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2 }}>
            {vista.ajusteCentavos > 0 && <Linea k="Ajuste" v={formatoMoneda(vista.ajusteCentavos)} />}
            {vista.ivaCentavos > 0 && <Linea k="Subtotal" v={formatoMoneda(vista.totalSinIvaCentavos)} />}
            {vista.ivaCentavos > 0 && <Linea k={`IVA ${vista.ivaBp / 100} %`} v={formatoMoneda(vista.ivaCentavos)} />}
          </Box>
        )}
        {cuenta && total !== undefined && <CuentaDelSaldo total={total} cuenta={cuenta} folio={folioAnulado} />}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2 }}>
          <Typography sx={{ fontWeight: cuenta ? 700 : undefined }}>{alFinal(total, cuenta).etiqueta}</Typography>
          <Typography variant="cifra" component="span" {...(compacto ? {} : { role: 'status', 'aria-live': 'polite' as const, 'aria-label': etiquetaDelTotal(total, vacio, cuenta) })}>
            {alFinal(total, cuenta).cifra}
          </Typography>
        </Box>
        {ayudaNumero && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>{ayudaNumero}</Typography>}
        {ayuda ? !compacto && <Typography id="cobro-ayuda" variant="body2" sx={{ mt: 1, mb: 3, fontWeight: 600 }}>{ayuda}</Typography>
          : <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1, mb: 3 }}>{metodo && `${METODO[metodo] ?? metodo}${conFactura}`}</Typography>}
        {(errorConfirmar || porReintentar) && !compacto && (
          <Box sx={{ border: 1, borderColor: 'error.main', borderRadius: 1.5, p: 3, mb: 3 }}>
            <Box role="alert">
              <Typography variant="subtitle2" color="error">{anula && !porReintentar ? NO_SE_ANULO : 'Error'}</Typography>
              <Typography component="div">
                {porReintentar ?? (errorConfirmar && decir(errorConfirmar))}
              </Typography>
            </Box>
            {onActualizar && <BotonActualizar onActualizar={onActualizar} actualizando={actualizando} />}
            {accionDelError && <Button variant="contained" fullWidth onClick={accionDelError.onClick} sx={{ mt: 2, minHeight: 44 }}>{accionDelError.texto}</Button>}
          </Box>
        )}
        {!compacto && (
          <>
            <Button variant="contained" fullWidth aria-describedby={ayuda ? idAyuda : undefined} disabled={confirmando || (!porReintentar && (!!ayuda || (!vista && !puedeIntentar) || cargando || !!error || !!onActualizar))} onClick={onConfirmar} sx={{ gap: 2, height: 40 }}>
              {confirmando ? <CircularProgress size={18} color="inherit" aria-label="Guardando el ticket" /> : porReintentar ? 'Reintentar' : anula ? textoDeAnularYConfirmar(cuenta) : cuenta?.porDevolver ? `Confirmar y devolver ${formatoMoneda(cuenta.porDevolver)}` : registrar ? REGISTRAR : 'Confirmar'}
              <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
            </Button>
            {onAtras && <Button variant="text" fullWidth onClick={onAtras} sx={{ mt: 1 }}>Atrás</Button>}
            <Button variant="text" fullWidth onClick={onCancelar} sx={{ mt: 1, gap: 2 }}>
              Cancelar <Tecla>Esc</Tecla>
            </Button>
          </>
        )}
      </Box>
    </Box>
  )
}

const Linea = ({ k, v }: { k: string; v: string }) => (
  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}><span>{k}</span><span style={{ ...MONO, whiteSpace: 'nowrap' }}>{v}</span></Box>
)

/** La última línea: el total o, con saldo del anulado, lo que de verdad se cobra o se devuelve (lo dice la API). */
function alFinal(total: number | undefined, cuenta: CuentaConSaldo | null): { etiqueta: string; cifra: string } {
  if (total === undefined || !cuenta) return { etiqueta: 'Total', cifra: total === undefined ? '—' : formatoMoneda(total) }
  return cuenta.porDevolver ? { etiqueta: 'A devolver', cifra: formatoMoneda(cuenta.porDevolver) } : { etiqueta: 'A cobrar', cifra: formatoMoneda(cuenta.porCobrar) }
}
const etiquetaDelTotal = (total: number | undefined, vacio: boolean, cuenta: CuentaConSaldo | null) =>
  total !== undefined ? `${alFinal(total, cuenta).etiqueta} ${alFinal(total, cuenta).cifra}` : vacio ? 'Sin total: no hay nada que cobrar' : 'Calculando total'

/** El foco llega solo, tras un clic: sin esto el navegador no pinta el anillo (`:focus-visible`) y no se ve a dónde fue. */
const FOCO_MOVIDO = { '&:focus': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 } } as const

const ID_ACTUALIZAR = 'actualizar-cobro'
/** Recibe el foco al salir el aviso: un Enter que se dejó oprimido no lo pulsa. */
function BotonActualizar({ onActualizar, actualizando }: { onActualizar: () => void; actualizando: boolean }) {
  return (
    <Button id={ID_ACTUALIZAR} variant="outlined" aria-disabled={actualizando || undefined} onClick={() => { if (!actualizando) onActualizar() }}
      onKeyDown={(e: TeclaPulsada) => { if (e.key === 'Enter' && e.repeat) e.preventDefault() }}
      sx={{ mt: 2, width: { xs: '100%', md: 'auto' }, minHeight: { xs: 44, md: 36 }, ...FOCO_MOVIDO }}>
      {actualizando ? 'Actualizando…' : 'Actualizar el cobro'}
    </Button>
  )
}

/** Se perdió el pre-registro (spec 051): de lo guardado solo queda `corregida`, lo que se capturó en la caja, y ya no se cobra. */
function dejarLoDeLaCaja(clave: string, ref: string | undefined, corregida: BorradorAlta) {
  if (leerAltaGuardada<BorradorAlta>(clave)?.ref === ref) actualizarAltaEnCurso<BorradorAlta>(clave, corregida)
  guardarDelHistorial<PorCobrar>(clave, { corregida }, ref)
}
/** Con lo capturado guardado es la misma entrada del historial que la flecha del navegador; si caducó, va por la referencia. */
function irAlAlta(navegar: NavigateFunction, claveAlta: string, regreso: RegresoAlAlta) {
  if (hayAltaEnCurso(claveAlta) && (window.history.state as { idx?: number } | null)?.idx) void navegar(-1)
  else void navegar('/alta', { state: regreso })
}
/** El paso del alta en el que se corrige lo que rechazó la API: lo que falta (spec 050) o el teléfono, que es de otro (SCRUM-84). */
const pasoQueSeCorrige = (e: unknown) => {
  const faltan = faltanAlDarDeAlta(e)
  return faltan ? pasoQueFalta(faltan) : rechazoPorCelular(e) ? 'Titular' as const : null
}
function irALoQueFalta(navegar: NavigateFunction, claveAlta: string, regreso: RegresoAlAlta, paso: NonNullable<ReturnType<typeof pasoQueSeCorrige>>) {
  const abre = { aDocumentos: paso === 'Documentos', aFirmas: paso === 'Firmas', aTitular: paso === 'Titular' }
  actualizarAltaEnCurso<BorradorAlta>(claveAlta, abre)
  irAlAlta(navegar, claveAlta, { ...regreso, ...abre })
}

interface EntradaCobro {
  titularId?: string
  nombre: string
  filas: Fila[]
  avisos: Propuesta['avisos']
  alta?: AltaPayload
  /** TAG existente cuya reposición se abre desde la ficha. */
  reponerInicial?: string
  /** Tipo del titular: decide los atajos de meses (residente: Anualidad; los demás: 12). */
  tipo?: string
  /** Vehículos del titular: van en el encabezado de cada TAG y en el selector del TAG nuevo. */
  ficha?: Ficha
  /** Periodo en curso de la privada ("AAAA-MM"), de `config.periodoEnCurso`: ancla los meses al día de inicio, no al reloj de la caja (spec 007, R-7). */
  hoy: string
  /** «Vigente hasta» que se propone a un TAG nuevo de un escolar (`vigenciaDelCiclo`). */
  vigencia: string
  /** La propuesta se está releyendo o no se pudo releer: hasta saber si cambió (otra caja ya cobró) no se confirma. */
  porReleer: boolean
  /** Lo pagado cambió desde que se armó el ticket (otra caja cobró o se anuló): se avisa y se relee. */
  onPagadoCambio: (e: ErrorDeApi) => void
  /** Ya se avisó: el método se elige otra vez, aunque la privada tenga uno solo, para que nadie confirme sin ver lo que queda. */
  avisado: boolean
  /** Se está enviando o no se sabe si se guardó: lo que se muestra no debe cambiar. */
  onDuda: (enDuda: boolean) => void
  /** Uno por pantalla, no por formulario: si el ticket se rearma con un envío en camino, el nuevo tampoco manda otro. */
  candado: Candado
  /** El último envío del que no se supo nada. Se conserva aunque la cajera cambie algo, hasta que la API conteste. */
  dudoso: Envio | null
  /** Contestó la API o no se supo (`sinSaber`): solo la respuesta a ese mismo envío quita el aviso. */
  onDudoso: (envio: Envio, sinSaber: boolean) => void
  /** Se manda un envío: lo que dijo el anterior ya no aplica. */
  alMandar: () => void
  /** De la pantalla y no de este formulario, que se puede rearmar con el envío en camino. */
  alTerminar: ReturnType<typeof useAlTerminar>
  /** Spec 008: la casa del residente en una privada por casa (su cuota en lugar de las tarjetas de sus TAGs). */
  casa?: CasaDelCobro
  /** Spec 036: por qué se reanuda lo que trae `reanuda` (una fila o la casa); sin él no se reactiva nada. */
  motivoReanudar?: string
  /** Spec 028: es de un padre de familia y el acceso está suspendido. */
  sinAcceso?: boolean
  /** Spec 043: lo que no se cobra hasta que se autorice o rechace la anulación de su ticket. */
  pendientes?: PorAutorizar[]
  /** Su casa está en ese caso: un TAG nuevo tampoco se puede vender, porque va en su cuota. */
  casaPendiente?: boolean
  /** Spec 043: el ticket anulado al que sustituye este cobro, y las reposiciones que ya vienen puestas. */
  sustitucion?: Sustitucion
  reponiendoInicial?: Record<string, string>
  /** Spec 042: no paga mensualidad. Sus TAGs salen en $0.00 y cobrarlos es opcional; no hay meses, descuento ni ajuste. */
  entrega?: boolean
  /** Lo que ya viene marcado para cobrarse: la clave de un TAG nuevo, o `repone-` y el id del que se repone. */
  cobradosInicial?: Record<string, boolean>
  /** Spec 044: a este titular se le puede facturar; nulo si no, o si la API todavía no factura. */
  catalogo?: CatalogoFiscal | null
  /** No se pudo saber si hay facturación: se dice, y se puede cobrar sin factura o volver a preguntar. */
  onSaberFacturacion?: (() => Promise<boolean>) | null
  /** Spec 036: vuelve a leer la ficha, la configuración y la propuesta después de un aviso de que cambiaron. */
  onActualizar?: (e: ErrorDeApi) => void
  actualizando?: boolean
}

const vehiculoDeTag = (v: { descripcion: string | null; placas: string | null } | null | undefined) => [v?.descripcion, v?.placas].filter(Boolean).join(' · ')

/** El primer mes por cobrar ya no es el que se ve: otra caja lo cobró, o se anuló un ticket y quedó un hueco. */
const NO_COINCIDE = new Set(['MES_YA_PAGADO', 'MESES_CAMBIARON', 'ESQUEMA_INVALIDO'])
const yaNoCoincide = (e: unknown): e is ErrorDeApi => e instanceof ErrorDeApi && NO_COINCIDE.has(e.error.codigo)
/** Un TAG de este ticket no se puede entregar; `detalles.numero` dice cuál. */
const esDeSusTags = (e: unknown): e is ErrorDeApi => e instanceof ErrorDeApi && (e.error.codigo === 'TAG_DUPLICADO' || e.error.codigo === 'TAG_NO_DISPONIBLE')
/** Spec 036: con algo por reactivar, lo que cambió no se relee solo: se avisa y la cajera pulsa «Actualizar el cobro» (15 y 16). */
const pideActualizar = (e: unknown): e is ErrorDeApi => e instanceof ErrorDeApi && (e.error.codigo === 'YA_REANUDADO' || NO_COINCIDE.has(e.error.codigo))
/** Dependen de lo que se mandó: al cambiar los meses o el descuento dejan de ser ciertos. */
const DE_LO_ENVIADO = new Set(['REANUDAR_SIN_MES', 'REANUDAR_EN_CERO'])
const enCero = (e: unknown) => e instanceof ErrorDeApi && e.error.codigo === 'REANUDAR_EN_CERO'
const enfocarId = (id: string) => setTimeout(() => document.getElementById(id)?.focus(), 0)
const idTarjeta = (clave: string) => `tarjeta-${clave}`

const OTRA_CAJA = 'Otra caja ya cobró esos meses. Revisa lo que queda por cobrar antes de confirmar.'

const CAMBIO_DE_CASA = new Set(['MODALIDAD_CAMBIO', 'TAG_CUBIERTO_POR_CASA', 'CUOTA_CASA_NO_APLICA'])
const MARCO ={ display: 'inline-flex', alignItems: 'center', height: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: 'text.secondary', bgcolor: 'action.hover' } as const

function FormCobro({ titularId, nombre, filas: filasIniciales, avisos, alta, reponerInicial, tipo, ficha, hoy, vigencia, porReleer, onPagadoCambio, avisado, onDuda, candado, dudoso, onDudoso, alMandar, alTerminar, casa, motivoReanudar, sinAcceso, onActualizar, actualizando = false, pendientes = [], casaPendiente = false, sustitucion, reponiendoInicial, entrega = false, cobradosInicial, catalogo = null, onSaberFacturacion = null }: EntradaCobro) {
  const navegar = useNavigate()
  const bajoMd = useBajoMd()
  // Spec 036: por debajo de 1280 px, el TAG que se reactiva lleva el vehículo y «Suspendido › Al corriente» (sin el mes) bajo el número.
  const suspendidoCorto = !useAnchoMinimo(1280)
  const clientes = useQueryClient()
  const tarifa = useTarifa()
  const config = useConfiguracion()
  const [filas, setFilas] = useState(filasIniciales)
  // El alta cobra el TAG nuevo por omisión (P2-11); el cajero lo puede quitar. En el cobro de un titular existente los
  // TAGs nuevos son tarjetas (`fila.nuevo`) y esta casilla no existe.
  const [nuevoTag, setNuevoTag] = useState(!!alta)
  const nuevos = filas.filter((f) => f.nuevo)
  const [cobrados, setCobrados] = useState<Record<string, boolean>>(cobradosInicial ?? {})
  // Los TAGs nuevos de una entrega, por su clave: los del alta no tienen fila.
  const porEntregar = useMemo(() => (!entrega ? [] : alta ? alta.tags.map((t, i) => ({ clave: `alta-${i}`, numero: t.numero })) : filas.filter((f) => f.nuevo).map((f) => ({ clave: f.clave, numero: f.numero }))), [entrega, alta, filas])
  const deben = filas.filter((f) => f.tagId && DEBEN.includes(f.estadoActual) && !f.reanuda).length
  const contadorNuevos = useRef(0)
  // La casilla del alta solo decide si se cobra el cargo: dice qué cobra (los números se capturaron en el alta).
  const botonAgregar = useRef<HTMLButtonElement>(null)
  const numerosAlta = alta?.tags.map((t) => t.numero) ?? []
  const textoCargoAlta = `Cargo de TAG nuevo${numerosAlta.length > 1 ? ` × ${numerosAlta.length}` : ''}: ${numerosAlta.join(', ')}${tarifa.data ? ` (${formatoMoneda(tarifa.data.nuevoTag * Math.max(numerosAlta.length, 1))})` : ''}`
  const [intento, setIntento] = useState(false)
  // Reposiciones: id del TAG que se repone -> número del TAG nuevo que se está escribiendo.
  const [reponiendo, setReponiendo] = useState<Record<string, string>>(() => reponiendoInicial ?? (reponerInicial ? { [reponerInicial]: '' } : {}))
  const [portaTag, setPortaTag] = useState(0)
  // Spec 033 (D-4): si la promo «Porta TAG gratis» está vigente lo decide la API. La última vista previa recibida manda sobre la
  // configuración, que puede ser vieja, y se conserva aunque la siguiente vista previa falle. La vista previa ya la cruza con su método:
  // un «no» con un método que la promo no acepta no dice si está vigente, y entonces vale la configuración.
  const [portaGratisVista, setPortaGratisVista] = useState<{ gratis: boolean; metodo: MetodoPago } | null>(null)
  const portaMetodos = (config.data as { portaTagGratisMetodos?: MetodosPromoCaja } | undefined)?.portaTagGratisMetodos ?? null
  const promoPorta: PromoDeCaja = {
    metodos: portaMetodos,
    vigente: portaGratisVista && (portaGratisVista.gratis || aceptaMetodo({ vigente: true, metodos: portaMetodos }, portaGratisVista.metodo))
      ? portaGratisVista.gratis : config.data?.portaTagGratis ?? false,
  }
  // El mes de regalo: con qué métodos aplica hoy sale de `mesRegaloMetodos` (GET /configuracion). Una API anterior no lo manda: entonces
  // se aprende de la vista previa (con qué métodos salió una anualidad con regalo y con cuáles sin él). Solo para el aviso y para
  // calcular antes de elegir con un método que lo lleve; los meses los decide la API.
  const [regalo, setRegalo] = useState<{ con: MetodoPago[]; sin: MetodoPago[] }>({ con: [], sin: [] })
  // En el alta es una sola casilla para todos sus TAGs, y solo existe con la promo vigente. `null` = sin tocar: marcada.
  const [portaAlta, setPortaAlta] = useState<boolean | null>(null)
  // Spec 008: meses de la cuota de la casa (0 = no se cobra en este ticket). P-6: una casa sin pagos que compra un TAG paga al menos 1.
  const [mesesCuota, setMesesCuota] = useState(casa?.meses ?? 0)
  // Spec 036: lo que este ticket reactiva. «Quitar» lo saca del ticket y lo deja suspendido; el motivo se conserva para volver a agregarlo.
  const [quitado, setQuitado] = useState<{ fila: Fila; lugar: number } | null>(null)
  const porReanudar = filas.find((f) => f.reanuda) ?? null
  const reanudaCasa = casa?.reanuda ?? null
  const casaQuitada = !!reanudaCasa && mesesCuota === 0
  const tagAReanudar = porReanudar ?? quitado?.fila ?? null
  const aReanudar: Objetivo | null = tagAReanudar ? { tipo: 'tag', numero: tagAReanudar.numero } : casa && reanudaCasa ? { tipo: 'casa', clave: casa.clave, tags: casa.tagsCubiertos.length } : null
  const enElTicket = !!porReanudar || (!!reanudaCasa && !casaQuitada)
  const plasticos = alta ? alta.tags.length : nuevos.length
  const exigeCuota = !!casa && casa.pagadoHasta === null && plasticos > 0
  // Título y ruta salen de lo que lleva el ticket, no de cómo se llegó (REQ-23).
  const llevaReposicion = Object.keys(reponiendo).length > 0
  const llevaNuevo = alta ? nuevoTag : nuevos.length > 0
  const deTag = entrega && (llevaNuevo || llevaReposicion)
  const operacion = entrega ? (deTag ? 'Entrega' : 'Cobro') : llevaReposicion ? (llevaNuevo ? 'Reposición y TAG nuevo' : 'Reposición de TAG') : llevaNuevo ? 'Venta de TAG nuevo' : 'Cobro'
  const [ajuste, setAjuste] = useState<number | null>(null)
  const [motivo, setMotivo] = useState('')
  const [metodoElegido, setMetodoElegido] = useState<MetodoPago | null>(null)
  // Spec 043: cómo se entrega lo que sobra del saldo. Viene elegida la forma en que se pagó el anulado; lo entrega quien cobra, sin otra autorización.
  const [formaDevolucion, setFormaDevolucion] = useState<MetodoDevolucion | null>(sustitucion?.forma ?? null)
  const grupoDevolucion = useRef<HTMLDivElement>(null)
  const reusable = (n: string) => !!sustitucion?.numeros.includes(n)
  const contenedor = useRef<HTMLDivElement>(null)
  // Spec 044: `null` = sin contestar. Con datos guardados hay que elegir; sin ellos abre en No, para no sumar un clic a cada cobro.
  const [respuesta, setRespuesta] = useState<boolean | null>(null)
  // Lo capturado en el alta queda guardado mientras se cobra (`altaEnCurso`): la facturación que se agregue aquí también regresa y, al
  // recargar el cobro, se lee de ahí. `ref`: lo que se cobra, por la referencia del historial; se actualiza igual, para la ruta («Alta de titular»).
  const claveAlta = useClaveDeAlta()
  const ref = (useLocation().state as EstadoDelCobro | null)?.ref
  const enAlta = !!alta?.titular
  const deLaDuda = deQuienEs(titularId, ref)
  // Spec 051: el alta de un pre-registro retomado.
  const pre = enAlta ? alta?.borrador?.preRegistro ?? null : null
  const { libre, liberar } = useSalida()
  // Lo guardado es de esta alta si coincide el nombre y los TAGs; si es de otra, ni se lee ni se le escribe encima.
  const [guardada] = useState(() => {
    const g = enAlta && alta?.borrador ? leerAltaGuardada<BorradorAlta>(claveAlta) : null
    return g && g.d.nombre === alta?.borrador?.d.nombre && JSON.stringify(g.tags) === JSON.stringify(alta?.borrador?.tags) ? g : null
  })
  const [fiscalesDelAlta, setFiscalesDelAlta] = useState(() => [guardada?.fiscales, alta?.borrador?.fiscales, alta?.titular?.datosFiscales].find((x) => x !== undefined) ?? null)
  const fiscales = alta?.titular ? fiscalesDelAlta : ficha?.datosFiscales?.[0] ?? null
  const esLaGuardada = !!guardada
  useEffect(() => { if (esLaGuardada) actualizarAltaEnCurso<BorradorAlta>(claveAlta, { fiscales: fiscalesDelAlta }) }, [esLaGuardada, claveAlta, fiscalesDelAlta])
  useEffect(() => {
    if (enAlta && alta?.borrador && leerDelHistorial(claveAlta, ref)) guardarDelHistorial<PorCobrar>(claveAlta, { alta: { ...alta, borrador: { ...alta.borrador, fiscales: fiscalesDelAlta } } }, ref)
  }, [enAlta, alta, claveAlta, ref, fiscalesDelAlta])
  // Sin saber si hay facturación vale igual: con datos guardados no se cobra sin factura hasta que alguien lo decida.
  const quiereFactura = catalogo || onSaberFacturacion ? respuesta ?? (estanCompletos(fiscales) ? null : false) : false
  // Sin los datos la API no calcula con factura: hasta tenerlos se sigue viendo el total sin IVA, y no se confirma.
  const conFactura = quiereFactura === true && estanCompletos(fiscales)
  const ayudaFactura = quiereFactura === null ? (catalogo ? 'Elige si requiere factura para confirmar' : 'Reintenta o elige cobrar sin factura para confirmar') : quiereFactura && !conFactura ? 'Agrega los datos de facturación para confirmar' : null
  const grupoFactura = useRef<HTMLDivElement>(null)
  const sinSaberFactura = useRef<HTMLDivElement>(null)
  const rol = useSesion().data?.usuario.rol
  // Un cajero no entrega sin cobro a un personal especial (403 de la API): su TAG nuevo no lo vende, y la reposición la cobra.
  const soloCobrando = entrega && tipo === 'personal_especial' && rol === 'cajero'
  const casaSuspendida = !reanudaCasa && ficha?.casa?.suspendido?.vigente ? ficha.casa.suspendido : null

  const metodos = config.data?.metodosPago.activos ?? []
  // Vigente si alguna vista previa lo trajo; no lo acepta un método con el que una anualidad salió sin él.
  const mesRegaloMetodos = (config.data as { mesRegaloMetodos?: MetodosPromoCaja } | undefined)?.mesRegaloMetodos
  const promoMesRegalo: PromoDeCaja = mesRegaloMetodos
    ? { vigente: mesRegaloMetodos.length > 0, metodos: mesRegaloMetodos }
    : { vigente: regalo.con.length > 0, metodos: metodos.filter((m) => !regalo.sin.includes(m) || regalo.con.includes(m)) }
  // Spec 034 (R1): sin preselección; solo si la privada acepta un único método, ese queda elegido.
  // Si el que eligió la cajera se desactiva a medio cobro, tiene que elegir otra vez: nunca se cambia por otro sin que lo pida.
  const metodo: MetodoPago | null = metodoElegido ? (metodos.includes(metodoElegido) ? metodoElegido : null) : metodos.length === 1 && !avisado ? metodos[0]! : null
  // La vista previa exige un método. Cada promo aplica solo con los métodos que aceptó el administrador: antes de elegir se calcula con
  // uno que las acepte (la promo se ve como hoy). Al elegir se recalcula, sin perder lo capturado, y Confirmar espera ese total.
  const metodoDeCalculo: MetodoPago = metodo ?? metodoParaCalcular(config.data?.metodosPago.porOmision ?? 'efectivo', metodos, [promoMesRegalo, promoPorta])
  const portaGratis = promoPorta.vigente && aceptaMetodo(promoPorta, metodoDeCalculo)
  const portasAlta = alta && portaGratis && (portaAlta ?? true) ? alta.tags.length : 0
  // Por qué no se ve una promo con el método elegido: «El mes de regalo no aplica con tarjeta.»
  const avisoPromos = avisoDePromos(metodo, [
    { nombre: 'el mes de regalo', promo: promoMesRegalo, enElTicket: filas.some((f) => f.esquema === 'anual') },
    { nombre: 'el porta TAG gratis', promo: promoPorta, enElTicket: alta ? alta.tags.length > 0 : filas.some((f) => f.nuevo) },
  ])
  const grupoMetodo = useRef<HTMLDivElement>(null)
  const ultimoEnterDelMetodo = useRef(-Infinity)

  // Los números que se escriben en el ticket: cada TAG nuevo y el que repone a cada TAG (FX-4 paso 3, FX-5).
  const entradas = [
    ...nuevos.map((f) => ({ id: f.clave, numero: f.numero })),
    ...Object.entries(reponiendo).map(([id, numero]) => ({ id: `repone-${id}`, numero })),
  ]
  // Spec 041: manda el inventario. En el cobro que sustituye a un anulado, la API deja usar los TAGs que esa anulación canceló.
  // Los de un envío en camino, o del que no se supo, no se revisan (`numerosDelEnvio`).
  const [enCamino, setEnCamino] = useState<Envio | null>(null)
  const enviados = new Set([...numerosDelEnvio(enCamino?.borrador), ...numerosDelEnvio(dudoso?.borrador)])
  const disponibilidad = useDisponibilidad(entradas.map((e) => e.numero).filter((n) => !enviados.has(n)), !sustitucion ? undefined : sustitucion.anula ? { anulaTicketId: sustitucion.ticketId } : { sustituyeTicketId: sustitucion.ticketId })
  type EstadoDeNumero = 'vacio' | 'parcial' | 'repetido' | 'buscando' | 'noDisponible' | 'ok'
  const estadoDe = (e: { id: string; numero: string }): EstadoDeNumero => {
    if (e.numero === '') return 'vacio'
    if (!NUMERO_DE_TAG.test(e.numero)) return 'parcial'
    if (entradas.some((o) => o.id !== e.id && o.numero === e.numero)) return 'repetido'
    if (enviados.has(e.numero)) return 'ok'
    const d = disponibilidad.get(e.numero)
    return d === undefined ? 'buscando' : d && !d.disponible ? 'noDisponible' : 'ok'
  }
  // Los mensajes de vacío y parcial esperan a que se intente confirmar (si salieran al salir del campo, moverían los botones bajo el cursor);
  // los demás salen al completar los 8 dígitos.
  const textoDeNumero = (e: { id: string; numero: string }): string | null => {
    switch (estadoDe(e)) {
      case 'vacio': return intento ? 'Escriba el número del TAG nuevo: 8 dígitos.' : null
      case 'parcial': return intento ? 'Faltan dígitos: un TAG tiene 8.' : null
      case 'repetido': return 'Este número ya está en este ticket.'
      case 'noDisponible': return disponibilidad.get(e.numero)!.mensaje
      default: return null
    }
  }
  const incompleto = entradas.some((e) => estadoDe(e) !== 'ok')
  // Ya está escrito, pero ese no se vende.
  const ayudaNumero = !incompleto ? null : entradas.some((e) => ['noDisponible', 'repetido'].includes(estadoDe(e))) ? TAG_QUE_NO_SIRVE : AYUDA_NUMERO
  // El número de un TAG que se repone: de su tarjeta o, en una casa, de la lista de TAGs cubiertos.
  const numeroDeTag = (id: string) => filas.find((f) => f.tagId === id)?.numero ?? casa?.tagsCubiertos.find((t) => t.tagId === id)?.numero ?? ''
  const campoDeNumero = (entrada: { id: string; numero: string }, etiqueta: string, onNumero: (n: string) => void) => {
    const errorNumero = textoDeNumero(entrada)
    // Si no se pudo revisar no se dice que esté libre.
    const seVende = estadoDe(entrada) === 'ok' && !enviados.has(entrada.numero) && (reusable(entrada.numero) ? <SePuedeUsar folio={sustitucion!.folio} /> : disponibilidad.get(entrada.numero) && <SeVende />)
    return (
      <CampoNumeroDeTag etiqueta={etiqueta} id={`numero-${entrada.id}`} autoFocus={!reusable(entrada.numero)}
        valor={entrada.numero} excluir={entradas.filter((o) => o.id !== entrada.id).map((o) => o.numero)}
        error={!!errorNumero} helperText={errorNumero ?? (seVende || undefined)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) intentarConfirmar() } }}
        onNumero={onNumero} />
    )
  }
  const conVehiculo = (f: Fila): TagConVehiculo => ({ ...f.nuevo!, numero: f.numero })
  // Vehículo nuevo sin marca ni placas: no viaja en la vista previa y no deja confirmar (mismo mensaje que "Agregar TAG").
  const faltaVehiculo = nuevos.some((f) => faltaVehiculoNuevo(conVehiculo(f)))
  // Vacío o a medias, la vista previa calcula igual y marca el renglón "sin número"; con 8 dígitos el servidor valida dueño y repetido,
  // así que hasta que se sepa que están libres no se pregunta.
  const sinCalculo = entradas.some((e) => { const st = estadoDe(e); return st !== 'ok' && st !== 'vacio' && st !== 'parcial' })

  // Confirmar encendido sin total solo lleva al campo que falta. Con un número que no se puede usar no avanza, así que se apaga.
  const puedeIntentar = !sinCalculo && (incompleto || faltaVehiculo)

  // TAGs que pueden llevar descuento libre: los que pagan mensualidad, anualidad o ciclo en este ticket (spec 006, R-3).
  const elegibles = useMemo<TagElegible[]>(() => {
    const nv = filas.filter((f) => f.nuevo)
    return filas.filter((f) => f.esquema !== 'mensual' || f.meses > 0).map((f) => ({
      clave: f.clave,
      numero: f.numero || 'TAG nuevo',
      ref: f.tagId ? { tagId: f.tagId } : { tagIndiceAlta: f.nuevo ? nv.indexOf(f) : f.altaIndice! },
      detalle: f.esquema === 'anual' ? 'Anualidad' : f.esquema === 'ciclo' ? 'Ciclo escolar' : `Mensualidad, ${f.meses} ${f.meses === 1 ? 'mes' : 'meses'}`,
      importeCentavos: null,
    }))
  }, [filas])
  const [descuento, setDescuento] = useState<DescuentoAplicado | null>(null)
  const cuerpoDescuento = useMemo(() => cuerpoDeDescuento(descuento, elegibles), [descuento, elegibles])

  const sinDescuento = useMemo<Borrador>(() => {
    const nv = filas.filter((f) => f.nuevo)
    // Spec 033 (D-1): el porta TAG de cada TAG nuevo va aparte del suelto; con la promo solo el primero sale en $0.
    const portasNuevos = alta ? portasAlta : nv.filter((f) => f.nuevo!.porta ?? portaGratis).length
    const alAlta = alta
      ? { ...(alta.titular ? { titular: conDatosFiscales(alta.titular, fiscalesDelAlta) } : {}), ...(alta.vehiculos?.length ? { vehiculos: alta.vehiculos } : {}), tags: alta.tags }
      : nv.length ? (() => { const a = tagsConVehiculos(nv.map(conVehiculo)); return { ...(a.vehiculos.length ? { vehiculos: a.vehiculos } : {}), tags: a.tags } })() : null
    const cantidadNuevos = entrega ? porEntregar.filter((t) => cobrados[t.clave]).length : alta ? (nuevoTag ? alta.tags.length : 0) : nv.length
    return {
      ...(titularId ? { titularId } : {}),
      // La API usa `devolucionMetodo` solo si sobra saldo.
      // Spec 052: con `anula`, la API anula el ticket y cobra este en la misma operación.
      ...(sustitucion ? {
        ...(sustitucion.anula ? { anulaTicketId: sustitucion.ticketId, motivoAnulacion: sustitucion.anula.motivo } : { sustituyeTicketId: sustitucion.ticketId }),
        ...(formaDevolucion ? { devolucionMetodo: formaDevolucion } : {}),
      } : {}),
      ...(alAlta ? { alta: alAlta } : {}),
      metodo: metodoDeCalculo,
      ...(conFactura ? { requiereFactura: true } : {}),
      renglones: filas.filter((f) => f.esquema !== 'mensual' || f.meses > 0).flatMap((f) => {
        const tag = f.tagId ? { tagId: f.tagId } : { tagIndiceAlta: f.nuevo ? nv.indexOf(f) : f.altaIndice! }
        // La anualidad lleva primero los meses vencidos como mensualidades (REQ-59).
        const vencidas = f.esquema === 'anual' && f.vencidas ? [{ ...tag, esquema: 'mensual' as const, desde: f.vencidas.desde, meses: f.vencidas.meses }] : []
        return [...vencidas, {
          ...tag,
          esquema: f.esquema,
          // El primer mes que ve la cajera: si otra caja ya lo cobró, la API lo rechaza (409 MES_YA_PAGADO; con la spec 036, MESES_CAMBIARON)
          // en vez de cobrar los que siguen. Un TAG nuevo no lo lleva: nadie más pudo pagarlo, y su mes lo pone la API. La API anterior a la
          // 036 ignora el de la anualidad.
          ...(f.tagId && f.esquema === 'mensual' && f.desdeMes ? { desde: f.desdeMes } : f.tagId && f.esquema === 'anual' && f.anualidad ? { desde: f.anualidad.desde } : {}),
          ...(f.esquema === 'mensual' ? { meses: f.meses } : {}),
          ...(f.esquema === 'ciclo' && f.vigenteHasta ? { vigenteHasta: f.vigenteHasta } : {}),
          ...(f.reanuda && motivoReanudar ? { reanudar: { motivo: motivoReanudar } } : {}),
        }]
      }),
      ...(cantidadNuevos || portasNuevos || portaTag || Object.keys(reponiendo).length > 0
        ? {
            extras: {
              ...(cantidadNuevos ? { nuevoTag: cantidadNuevos } : {}),
              ...(portasNuevos ? { portaTagNuevo: portasNuevos } : {}),
              ...(portaTag ? { portaTag } : {}),
              ...(Object.keys(reponiendo).length > 0
                ? { reposicion: Object.entries(reponiendo).map(([tagAnteriorId, numeroNuevo]) => ({ tagAnteriorId, numeroNuevo, ...(entrega && (soloCobrando || cobrados[`repone-${tagAnteriorId}`]) ? { cobrar: true } : {}) })) }
                : {}),
            },
          }
        : {}),
      ...(ajuste ? { ajuste: { montoCentavos: ajuste, ...(motivo.trim() ? { motivo: motivo.trim() } : {}) } } : {}),
      ...(mesesCuota > 0 ? { cuotaCasa: { ...(casa ? { desde: casa.desdeMes } : {}), meses: mesesCuota, ...(casa?.reanuda && motivoReanudar ? { reanudar: { motivo: motivoReanudar } } : {}) } } : {}),
    }
  }, [titularId, alta, metodoDeCalculo, filas, nuevoTag, portaTag, portaGratis, portasAlta, reponiendo, ajuste, motivo, mesesCuota, casa, motivoReanudar, sustitucion, formaDevolucion, entrega, porEntregar, cobrados, soloCobrando, conFactura, fiscalesDelAlta])
  const borrador = useMemo<Borrador>(() => (cuerpoDescuento ? { ...sinDescuento, descuento: cuerpoDescuento } : sinDescuento), [sinDescuento, cuerpoDescuento])

  // La cuenta la hace siempre el servidor; se pide 150 ms después del último cambio.
  const [pedido, setPedido] = useState(borrador)
  useEffect(() => {
    const t = setTimeout(() => setPedido(borrador), 150)
    return () => clearTimeout(t)
  }, [borrador])
  const actual = JSON.stringify(borrador)
  const pedirVistaPrevia = async (body: Borrador): Promise<VistaPrevia> => {
    const v = await exigir(api.POST('/api/v1/cobro/vista-previa', { body }))
    const gratis = v.portaTagGratis
    if (gratis !== undefined) setPortaGratisVista((x) => (x?.gratis === gratis && x.metodo === body.metodo ? x : { gratis, metodo: body.metodo }))
    const anuales = v.renglones.filter((r) => r.tipo === 'anual')
    if (anuales.length > 0) {
      const lado = anuales.some((r) => r.mesesRegalo > 0) ? 'con' : 'sin'
      const otro = lado === 'con' ? 'sin' : 'con'
      setRegalo((x) => (x[lado].includes(body.metodo) && !x[otro].includes(body.metodo) ? x
        : { ...x, [lado]: [...x[lado].filter((m) => m !== body.metodo), body.metodo], [otro]: x[otro].filter((m) => m !== body.metodo) } as typeof x))
    }
    return v
  }
  const seGuardo = useRef(false) // solo se lee al navegar
  // Spec 008 (P-7): un ticket que solo vende plástico no trae `casa`; la Confirmación necesita cómo queda la casa para decir si el TAG entra en la carga.
  // Si se quitó la casa que se iba a reanudar, el plástico nace suspendido con ella: tampoco entra (como en Moroso).
  const llegada = (): Duda['llegada'] => ({
    casa: vista?.casa ? { estadoNuevo: casaQuitada ? 'SUSPENDER' : vista.casa.estadoNuevo, pagadoHastaNuevo: vista.casa.pagadoHastaNuevo } : null,
    ...(alta?.titular ? { alta: entrega ? 'Entrega' as const : 'Cobro' as const } : {}),
  })
  const [otraVez, setOtraVez] = useState(false)
  const confirmar = useMutation({
    // Sin red también se intenta (y falla): en pausa, TanStack lo mandaría solo al volver la red, aunque la cajera ya hubiera salido.
    networkMode: 'always',
    mutationFn: ({ borrador, total, clave }: Envio) => exigir(api.POST('/api/v1/tickets', {
      body: { ...borrador, totalEsperadoCentavos: total },
      headers: { 'Idempotency-Key': clave },
    })).catch(siVencio(pre?.id)),
    onSuccess: (t, envio) => {
      liberar()
      seGuardo.current = true
      if (enAlta) borrarAltaDe(claveAlta, ref)
      borrarDelHistorial(claveAlta, ref)
      borrarDuda(claveAlta, deLaDuda, envio.clave)
      if (titularId) void clientes.invalidateQueries({ queryKey: ['titular', titularId] })
      void clientes.invalidateQueries({ queryKey: ['busqueda'] })
      if (casa) void clientes.invalidateQueries({ queryKey: ['unidad'] })
      if (sustitucion) void clientes.invalidateQueries({ queryKey: ['ticket', sustitucion.ticketId] })
      if (!abrirSiLoEsperan(envio.clave, t)) alTerminar(() => navegar(`/ticket/${t.id}`, { replace: true, state: estadoDelTicket(t, llegada()) }), `El ticket ${t.folio} de ${nombre} se guardó`, { a: `/ticket/${t.id}`, texto: 'Abrir' })
    },
    // Si salió bien no se suelta: la pantalla ya va al ticket y otro clic no debe mandar nada.
    onSettled: (_, e) => { if (e) candado.soltar() },
    onError: (e, envio) => {
      setEnCamino(null)
      // Spec 052: quién pidió la anulación que lo impide lo dice el ticket releído.
      if (sustitucion?.anula && e instanceof ErrorDeApi && e.error.codigo === 'SOLICITUD_PENDIENTE') void clientes.invalidateQueries({ queryKey: ['ticket', sustitucion.ticketId] })
      const sigue = sigueEnDuda(e, dudoso?.clave === envio.clave)
      if (!sigue) borrarDuda(claveAlta, deLaDuda, envio.clave)
      onDudoso(envio, sigue)
      setOtraVez(dudoso?.clave === envio.clave)
      if (yaNoCoincide(e) && !aReanudar) onPagadoCambio(e)
      // Otra caja se llevó el número, o lo bloquearon: el campo lo dice.
      if (esDeSusTags(e)) void clientes.invalidateQueries({ queryKey: [CLAVE_DISPONIBILIDAD] })
      // El total cambió mientras se armaba (precio nuevo): se vuelve a calcular y el cajero lo ve antes de confirmar.
      if (e instanceof ErrorDeApi && e.error.codigo === 'TOTAL_CAMBIO') void clientes.invalidateQueries({ queryKey: ['vista-previa', JSON.stringify(pedido)] })
      // Spec 008: la modalidad o la cobertura de la casa cambió desde que se armó el ticket; se vuelven a leer la configuración y la
      // propuesta (el formulario se rearma con la casa vigente) y el mensaje de la API dice qué pasó.
      if (e instanceof ErrorDeApi && CAMBIO_DE_CASA.has(e.error.codigo)) {
        void clientes.invalidateQueries({ queryKey: ['configuracion'] })
        void clientes.invalidateQueries({ queryKey: ['propuesta', titularId] })
      }
    },
  })
  const errorConfirmar = confirmar.error instanceof ErrorDeApi ? confirmar.error : null
  const perdida = pre && perdidaDe(errorConfirmar)
  // Si se perdió, de lo guardado solo queda lo que se capturó en la caja.
  const deLaCaja = perdida && alta?.borrador ? JSON.stringify(soloDeLaCaja({ ...alta.borrador, fiscales: fiscalesDelAlta })) : null
  useEffect(() => {
    if (!deLaCaja) return
    dejarLoDeLaCaja(claveAlta, ref, JSON.parse(deLaCaja) as BorradorAlta)
  }, [deLaCaja, ref, claveAlta])
  const enviado = confirmar.variables && JSON.stringify(confirmar.variables.borrador) === actual ? confirmar.variables : null
  // Sin respuesta no se sabe si el ticket se guardó: reintentar manda el mismo cuerpo con la misma llave, y la API devuelve el que ya hizo. Hasta que
  // conteste no se puede cambiar nada ni cobrar con otra llave (SCRUM-76).
  // El segundo intento dice además por qué sigue igual.
  const avisoDeDuda = dudoso && enDudaPor(errorConfirmar && otraVez ? porQueSigue(errorConfirmar) : null)
  const mandar = (envio: Envio) => {
    if (!candado.tomar()) return
    // Antes de mandarlo: si sale o recarga sin respuesta, al regresar se reintenta este mismo (SCRUM-76).
    guardarDuda(claveAlta, deLaDuda, { envio, nombre, llegada: llegada(), ...(pre ? { preRegistro: pre.id } : {}) })
    setEnCamino(envio)
    alMandar()
    confirmar.mutate(envio)
  }
  // Mientras tanto no se recalcula ni se rearma: el propio ticket habría cambiado lo que debe el titular.
  const enDuda = confirmar.isPending || dudoso !== null
  useEffect(() => { onDuda(enDuda) }, [enDuda, onDuda])
  const cancelando = useRef(false)

  // Hasta que los números de los TAGs nuevos estén completos y libres no hay total (la consulta no sale y no se muestra el anterior).
  const hayQueCobrar = filas.length > 0 || nuevoTag || portaTag > 0 || portasAlta > 0 || Object.keys(reponiendo).length > 0 || mesesCuota > 0
  const vistaPrevia = useQuery({
    queryKey: ['vista-previa', JSON.stringify(pedido)],
    queryFn: () => pedirVistaPrevia(pedido),
    placeholderData: keepPreviousData,
    // Ya cobrado tampoco: mientras se abre el ticket, la API contestaría que esos meses ya se pagaron (con este mismo ticket).
    enabled: hayQueCobrar && !sinCalculo && !enDuda && !confirmar.isSuccess,
    retry: false,
  })
  const calculando = JSON.stringify(pedido) !== actual || vistaPrevia.isFetching || porReleer
  // Con el ticket vacío la consulta se apaga pero conserva la anterior (`keepPreviousData`): su total ya no es de nadie.
  const vista = sinCalculo || !hayQueCobrar ? undefined : vistaPrevia.data
  const errorDeVista = hayQueCobrar ? vistaPrevia.error : null
  const seReanuda = aReanudar !== null
  useEffect(() => { if (yaNoCoincide(errorDeVista) && !seReanuda) onPagadoCambio(errorDeVista) }, [errorDeVista, onPagadoCambio, seReanuda])
  const porActualizar = seReanuda && !enDuda ? [errorConfirmar, errorDeVista].find(pideActualizar) ?? null : null
  const hayQueActualizar = porActualizar !== null
  useEffect(() => { if (hayQueActualizar) document.getElementById(ID_ACTUALIZAR)?.focus() }, [hayQueActualizar])
  // Mockup 06: si un cambio deja el descuento arriba del tope (422), el talón y las tarjetas siguen mostrando lo que se
  // cobra (vista previa sin el descuento); el total queda en "—" porque la API no acepta este cobro hasta editar o quitar.
  const excede = vistaPrevia.isError && !!pedido.descuento && (avisoDeExceso(vistaPrevia.error) !== null || enCero(vistaPrevia.error))
  const pedidoSinDescuento = { ...pedido, descuento: undefined }
  const vistaSinDescuento = useQuery({
    queryKey: ['vista-previa', JSON.stringify(pedidoSinDescuento)],
    queryFn: () => pedirVistaPrevia(pedidoSinDescuento),
    enabled: excede && !sinCalculo,
    retry: false,
  })
  const vistaRenglones = vista ?? (excede ? vistaSinDescuento.data : undefined)

  const total = vista?.totalCentavos
  // Spec 043: contra el saldo del anulado se cobra la diferencia, nada, o se devuelve lo que sobra. Las tres cifras son de la API.
  const cuenta = sustitucion ? cuentaConSaldo(vista) : null
  // Spec 042: en $0.00 no se elige método; la API no lo usa.
  const pideMetodo = cuenta ? cuenta.porCobrar > 0 : !entrega || (total ?? 0) > 0
  const registrar = deTag && !cuenta && !pideMetodo
  const pideForma = !!cuenta && cuenta.porDevolver > 0
  // Reintentar manda lo mismo que antes: no depende de lo que falte elegir ahora.
  const ayudaMetodo = dudoso ? null : ayudaFactura ? ayudaFactura : pideMetodo ? (metodo ? null : AYUDA_METODO) : pideForma && !formaDevolucion ? AYUDA_DEVOLVER : null
  const alSustituir = (e: Error): ReactNode => {
    // La forma de devolver sigue elegible: se cambia a transferencia y se confirma otra vez.
    if (faltaEfectivo(e, false)) return <><FaltaEfectivo error={e} />{sustitucion?.anula && <div>El ticket {sustitucion.folio} sigue vigente.</div>}</>
    if (!sustitucion?.anula) return errorDeSustituir(e, sustitucion?.folio ?? null, sustitucion?.saldo ?? 0, sustitucion?.venceEn ?? null)
    const x = errorDeAnularYCobrar(e, { folio: sustitucion.folio, porDevolver: cuenta?.porDevolver ?? 0, pidio: sustitucion.anula.pidio })
    return x && <ErrorDeAnularYCobrar {...x} />
  }
  // Al confirmar manda el mensaje de la API, que dice qué hacer («Recarga la página para cobrar»), y no el detalle del campo.
  // En VALIDACION es al revés: su mensaje es general.
  const decir = (e: Error): ReactNode => alSustituir(e) ?? (rechazoPorCelular(e) ? TELEFONO_EN_USO : null) ?? textoDeDocumentos(e, pre ? HORAS_PRE_REGISTRO : undefined) ?? (e instanceof ErrorDeApi && e.error.codigo === 'VALIDACION' ? mensajeDe(e) : null) ?? e.message
  // El Enter que abrió este cobro no lo confirma: puede venir sin nada que elegir.
  const vistaDesde = useRef(Infinity)
  const hayVista = vista !== undefined
  useEffect(() => { if (hayVista && vistaDesde.current === Infinity) vistaDesde.current = performance.now() }, [hayVista])
  // FX-4 paso 7: salir sin confirmar dice que el TAG nuevo no se registrará.
  const noSeRegistra = [
    ...nuevos.map((f) => ` El TAG nuevo${f.numero ? ` ${f.numero}` : ''} no se registrará.`),
    ...Object.entries(reponiendo).map(([id, n]) => ` La reposición de ${numeroDeTag(id)}${n ? ` por ${n}` : ''} no se aplicará.`),
  ].join('')
  // Con solo la cuota de la casa no se habla de "0 TAGs" (review F-6).
  const queLleva = [filas.length > 0 ? `${filas.length} ${filas.length === 1 ? 'TAG' : 'TAGs'}` : '', mesesCuota > 0 ? 'la cuota de la casa' : ''].filter(Boolean).join(' y ')
  useDeclararSinGuardar(enDuda ? `No sabemos si el ticket de ${nombre} se guardó. Si sales, revisa sus tickets antes de volver a cobrar.` : `${alta ? 'El alta en curso' : 'El cobro en curso'} se descarta: ${nombre}${queLleva ? `, ${queLleva}` : ''}${total !== undefined ? `, ${formatoMoneda(total)}` : ''} sin confirmar.${noSeRegistra}${aReanudar ? ` ${sigueSuspendido(aReanudar)}` : ''}`)

  // Con un número vacío o inválido no se guarda: el foco va al primer campo pendiente y el mensaje dice qué falta (FX-4 paso 4).
  const intentarConfirmar = () => {
    // Antes que el candado: lo toma `mandar`, y aquí todavía se puede salir sin enviar nada.
    if (porActualizar) { document.getElementById(ID_ACTUALIZAR)?.focus(); return }
    if (enDuda) { if (dudoso) mandar(dudoso); return }
    if (incompleto || faltaVehiculo) {
      setIntento(true)
      // El primer campo pendiente en el orden de las tarjetas: el número y, después, la marca del vehículo nuevo.
      const cubiertos = (casa?.tagsCubiertos ?? []).flatMap((t) => {
        const entrada = entradas.find((e) => e.id === `repone-${t.tagId}`)
        return entrada && estadoDe(entrada) !== 'ok' && estadoDe(entrada) !== 'buscando' ? [`numero-${entrada.id}`] : []
      })
      const pendientes = [...cubiertos, ...filas.flatMap((f) => {
        const entrada = entradas.find((e) => e.id === (f.nuevo ? f.clave : `repone-${f.tagId}`))
        const numero = entrada && estadoDe(entrada) !== 'ok' && estadoDe(entrada) !== 'buscando' ? [`numero-${entrada.id}`] : []
        return [...numero, ...(f.nuevo && faltaVehiculoNuevo(conVehiculo(f)) ? [`vehiculo-${f.clave}`] : [])]
      })]
      if (pendientes[0]) document.getElementById(pendientes[0])?.focus()
      return
    }
    // El foco va al grupo y no a un botón: un segundo Enter no debe elegir un método sin querer.
    if (ayudaFactura) { (grupoFactura.current ?? sinSaberFactura.current)?.focus(); return }
    if (pideMetodo && !metodo) { grupoMetodo.current?.focus(); return }
    if (pideForma && !formaDevolucion) { grupoDevolucion.current?.focus(); return }
    if (vista && !calculando && !vistaPrevia.isError && !confirmar.isPending) {
      // Una llave de idempotencia por ticket: si se pierde la respuesta, el reintento no duplica (AC-UX-7).
      mandar({ borrador, total: vista.totalCentavos, clave: enviado?.total === vista.totalCentavos ? enviado.clave : crypto.randomUUID() })
    }
  }
  const cancelar = () => {
    // En duda se pregunta antes: el alta en curso se borra solo si de verdad sale. Salir de un pre-registro (spec 051) siempre pregunta.
    cancelando.current = true
    if (enAlta && !pre && !enDuda) { borrarAltaDe(claveAlta, ref); borrarDelHistorial(claveAlta, ref) }
    // Spec 052: el ticket sigue vigente; se vuelve a él.
    navegar(sustitucion?.anula ? `/ticket/${sustitucion.ticketId}` : titularId ? `/titular/${titularId}` : '/')
  }
  // Regresar al alta no pierde nada: con lo guardado es la misma entrada del historial que la flecha del navegador; si caducó,
  // como la ruta, va por la referencia. Lo elegido en el cobro (meses, método) sí se vuelve a elegir. Mientras se envía o no se sabe si el
  // ticket se guardó no se ofrece: otro Confirmar llevaría otra Idempotency-Key y podría cobrar dos veces.
  const regreso: RegresoAlAlta = regresoAlAlta(ref, alta?.borrador)
  const atras = enAlta && alta?.borrador && !enDuda ? () => irAlAlta(navegar, claveAlta, regreso) : null
  // Spec 050 (frame 13; F2, frame 24): como «Atrás», pero el alta abre en «Documentos», en «Firmas» o en «Titular». No se guardó nada: se rechaza antes de crear al titular.
  const pasoFaltante = atras ? pasoQueSeCorrige(errorConfirmar) ?? pasoQueSeCorrige(errorDeVista) : null
  const aLoQueFalta = pasoFaltante ? () => irALoQueFalta(navegar, claveAlta, regreso, pasoFaltante) : null
  // Spec 050: la ancla ya se ligó a un alta guardada (p. ej. se fue la red al confirmar y se volvió a mandar). No se abre otra: se va a su ficha.
  const guardadaEn = enAlta ? yaGuardadaEn(errorConfirmar) : null
  const accionDelError = aLoQueFalta ? { texto: `Volver a ${pasoFaltante}`, onClick: aLoQueFalta }
    : guardadaEn ? { texto: VER_AL_TITULAR, onClick: () => { liberar(); borrarDuda(claveAlta, deLaDuda); borrarAltaDe(claveAlta, ref); borrarDelHistorial(claveAlta, ref); navegar(`/titular/${guardadaEn}`, { replace: true }) } } : null

  // Enter confirma y Esc cancela, salvo que el foco esté en un campo o un botón que ya hace lo suyo.
  // Un Enter que se deja oprimido no cuenta: tras un 409 confirmaría el total nuevo sin que se lea.
  const recienAbierto = (en: number) => (!!sustitucion || entrega) && en - vistaDesde.current < MISMO_IMPULSO_MS
  const teclas = useRef({ intentarConfirmar, cancelar, recienAbierto })
  useEffect(() => { teclas.current = { intentarConfirmar, cancelar, recienAbierto } })
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const destino = e.target as HTMLElement
      if (e.defaultPrevented || document.querySelector('[role="dialog"], [role="listbox"]')) return
      if (e.key === 'Enter' && !destino.closest('input, textarea, select, button, a, [role=combobox]')) { e.preventDefault(); if (!e.repeat && !teclas.current.recienAbierto(e.timeStamp)) teclas.current.intentarConfirmar() }
      else if (e.key === 'Escape' && !destino.closest('input, textarea, select')) { e.preventDefault(); teclas.current.cancelar() }
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [])
  useEffect(() => { if (!reponerInicial) contenedor.current?.focus() }, [reponerInicial])

  // Un TAG nuevo de una casa es solo el plástico: ni lleva anualidad ni cuenta para saber si ya la tienen todos.
  const soloPlastico = (f: Fila) => !!casa && !!f.nuevo
  const pagan = filas.filter((f) => !soloPlastico(f))
  const cuotaSinTags = !!casa && filas.every((f) => f.nuevo)
  const todasAnuales = pagan.length > 0 && pagan.every((f) => f.esquema === 'anual')
  const cambiar = (i: number, cambio: Partial<Fila>) => setFilas((fs) => fs.map((f, k) => (k === i ? { ...f, ...cambio } : f)))
  // Cambiar los meses de un TAG: si estaba en anualidad vuelve a mensual; al llegar a 12 pasa a anualidad (spec 040) y guarda 11 para
  // regresar. Lo anuncia la región `polite` (AC-UX-6).
  const [anuncio, setAnuncio] = useState('')
  const cambiarMeses = (i: number, meses: number) => {
    const f = filas[i]!
    const aAnual = meses === TOPE_MESES && doceEsAnual(f, tipo)
    cambiar(i, aAnual ? { meses: TOPE_MESES - 1, esquema: 'anual' } : { meses, esquema: 'mensual' })
    const cuenta = aAnual ? 'Anualidad' : `${meses} ${meses === 1 ? 'mes' : 'meses'}`
    const cual = filas.length > 1 ? `${f.numero || 'TAG nuevo'}, ` : ''
    setAnuncio(f.desdeMes && meses > 0 ? `${cual}${cuenta}, ${periodoDe(f.desdeMes, sumarMeses(f.desdeMes, meses - 1))}` : `${cual}${cuenta}`)
  }
  // Spec 008: la cuota de la casa se anuncia con su importe (meses × cuota mensual).
  const cambiarCuota = (meses: number) => {
    setMesesCuota(meses)
    if (casa && meses > 0) setAnuncio(`Cuota de la casa: ${meses} ${meses === 1 ? 'mes' : 'meses'}, ${formatoMoneda(meses * casa.precioUnitarioCentavos)}`)
  }
  const cambiarPortaTag = (n: number) => {
    setPortaTag(n)
    setAnuncio(`Porta tag suelto: ${n}${tarifa.data ? `, ${formatoMoneda(n * tarifa.data.portaTag)}` : ''}`)
  }
  useAtajo('cobro-anualidad', () => !enDuda && !entrega && setFilas((fs) => fs.map((f) => (soloPlastico(f) ? f : { ...f, esquema: todasAnuales || !f.anualidad ? f.original : 'anual' }))))
  // Alt M sin método elige el primero; después pasa al siguiente. Si el foco estaba en un botón del método pasa al grupo: ahí, Enter
  // regresaría al método de ese botón en lugar de confirmar el que se ve elegido.
  useAtajo('cobro-metodo', () => {
    if (enDuda || !pideMetodo || metodos.length === 0 || (metodos.length === 1 && metodo)) return
    const siguiente = metodos[metodo ? (metodos.indexOf(metodo) + 1) % metodos.length : 0]!
    setMetodoElegido(siguiente)
    if (grupoMetodo.current?.contains(document.activeElement)) grupoMetodo.current.focus()
  })
  // Spec 006: Alt S abre "Agregar descuento" (o "Editar descuento" si ya hay uno).
  const [dialogoDescuento, setDialogoDescuento] = useState(false)
  const botonDescuento = useRef<HTMLButtonElement>(null)
  useAtajo('cobro-descuento', () => { if (!enDuda && !entrega) setDialogoDescuento(true) })
  const tagsDescontados = descuento && cuerpoDescuento ? tagsVigentes(descuento, elegibles) : []
  const resumenDescuento = !descuento || !cuerpoDescuento ? null
    : descuento.alcance === 'total' ? { etiqueta: 'Descuento del total', texto: 'del total' }
    : { etiqueta: `Descuento por TAG (${tagsDescontados.length})`, texto: `por TAG: ${tagsDescontados.map((t) => t.numero).join(', ')}` }
  const montoDescuento = descuento && cuerpoDescuento ? totalDeDescuento(descuento, elegibles) : 0
  // Lo que cobra cada TAG elegible, para que el cajero vea de cuánto descuenta (mockup 03).
  const importeDeTag = (t: TagElegible) => {
    const f = filas.find((x) => x.clave === t.clave)
    const suyos = vistaRenglones?.renglones.filter((r) => ['mensual', 'anual', 'ciclo'].includes(r.tipo) && (f?.tagId ? r.tagId === f.tagId : !!r.numero && r.numero === f?.numero)) ?? []
    return suyos.length ? suyos.reduce((s, r) => s + r.importeCentavos, 0) : null
  }
  const probarDescuento = (d: DescuentoAplicado) => pedirVistaPrevia({ ...sinDescuento, descuento: cuerpoDeDescuento(d, elegibles) })
  const quitarDescuento = () => { setDescuento(null); botonDescuento.current?.focus() }

  const porTag = (f: Fila) => {
    const nuevoNumero = f.tagId ? reponiendo[f.tagId] : undefined
    // Un TAG con anualidad y adeudo lleva dos renglones: lo que cobra la tarjeta es la suma. La tarjeta de reposición suma
    // también la reposición, y la de un TAG nuevo, el cargo del TAG.
    const suyos = vistaRenglones?.renglones.filter((r) => (r.numero === f.numero && r.tipo !== 'reposicion') || (!!nuevoNumero && r.tipo === 'reposicion' && r.numero === nuevoNumero)) ?? []
    const cargoNuevo = f.nuevo ? vistaRenglones?.renglones.find((r) => r.tipo === 'nuevo_tag')?.precioUnitarioCentavos ?? 0 : 0
    // El encabezado muestra el importe completo o "—", nunca una parte: una reposición sin número válido no trae su cargo.
    const reposicionIncompleta = nuevoNumero !== undefined && !NUMERO_DE_TAG.test(nuevoNumero)
    return {
      importe: suyos.length > 0 && !reposicionIncompleta ? suyos.reduce((s, r) => s + r.importeCentavos, cargoNuevo) : null,
      tag: vistaRenglones?.tags.find((t) => t.numero === f.numero),
    }
  }
  const agregarNuevo = () => {
    const clave = `nuevo-${contadorNuevos.current++}`
    // En una casa el TAG nuevo es solo el plástico (sin meses propios); si la casa no tiene pagos, el ticket lleva 1 mes de cuota (P-6).
    if (casa && casa.pagadoHasta === null && mesesCuota === 0) cambiarCuota(1)
    setFilas((fs) => [...fs, {
      ...filaNueva({ clave, altaIndice: null, numero: '' }, tipo, hoy, vigencia), ...(casa || entrega ? { meses: 0 } : {}), nuevo: { vehiculo: '', marcaModelo: '', placas: '', porta: null },
    }])
  }
  const cambiarNuevo = (i: number, cambio: Partial<NonNullable<Fila['nuevo']>>) => setFilas((fs) => fs.map((f, k) => (k === i ? { ...f, nuevo: { ...f.nuevo!, ...cambio } } : f)))

  const idAyuda = ayudaFactura ? 'cobro-ayuda' : 'metodo-falta'
  const textoFactura = quiereFactura === null || ayudaFactura ? '' : conFactura ? ' · con factura' : ' · sin factura'
  const metodoYFactura = pideMetodo && metodo && `${METODO[metodo] ?? metodo}${textoFactura}`
  // Arriba ya salen los meses que cambiaron (`onPagadoCambio`).
  const arriba = !!errorConfirmar && NO_COINCIDE.has(errorConfirmar.error.codigo)
  const deLoEnviado = !!errorConfirmar && DE_LO_ENVIADO.has(errorConfirmar.error.codigo)
  // Si la vista previa ya dice lo mismo, no se repite.
  const yaDicho = (deLoEnviado && (!enviado || errorDeVista?.message === errorConfirmar.message)) || (rechazoPorCelular(errorConfirmar) !== null && rechazoPorCelular(errorDeVista) !== null)
  const errorVisible = porActualizar ?? (errorConfirmar && (arriba || yaDicho) ? null : errorConfirmar)
  // Spec 052 (12): si la vista previa dice lo mismo que el rechazo del cobro, se dice una vez, en el recuadro de «No se anuló ni se cobró».
  const repiteAlAnular = !!sustitucion?.anula && errorDeVista instanceof ErrorDeApi && errorVisible?.error.codigo === errorDeVista.error.codigo
  const textoDeVista = errorDeVista && !porActualizar && !repiteAlAnular ? (rechazoPorCelular(errorDeVista) ? TELEFONO_EN_USO : null) ?? (cuerpoDescuento ? avisoDeExceso(errorDeVista) : null) ?? alSustituir(errorDeVista) ?? mensajeDe(errorDeVista) : null
  const actualizar = porActualizar && onActualizar ? () => onActualizar(porActualizar) : null
  const quitar = (f: Fila, i: number) => {
    setFilas((fs) => fs.filter((_, k) => k !== i))
    // Sin su tarjeta, la reposición se quedaba en el ticket sin verse.
    setReponiendo((r) => Object.fromEntries(Object.entries(r).filter(([id]) => id !== f.tagId)))
    if (!f.reanuda) return
    setQuitado({ fila: f, lugar: i })
    enfocarId('volver-a-agregar')
  }
  const volverAAgregar = () => {
    if (casaQuitada) { cambiarCuota(casa!.meses); enfocarId(idTarjeta('casa')); return }
    if (!quitado) return
    setFilas((fs) => fs.toSpliced(quitado.lugar, 0, quitado.fila))
    setQuitado(null)
    enfocarId(idTarjeta(quitado.fila.clave))
  }
  // Spec 042: cobrar lo que se entrega es opcional. Con una sola pieza no hace falta decir cuál.
  const precioPlastico = tarifa.data ? ` ${formatoMoneda(tarifa.data.nuevoTag)}` : ''
  const precioReposicion = tarifa.data ? ` ${formatoMoneda(tarifa.data.reposicion)}` : ''
  const repuestos = Object.keys(reponiendo)
  const opcionesDeCobro = !entrega ? [] : [
    ...porEntregar.map((t, i) => ({ clave: t.clave, fija: false, texto: `Cobrar el TAG${porEntregar.length > 1 ? ` ${t.numero || `nuevo ${i + 1}`}` : ''}${precioPlastico}` })),
    ...repuestos.map((id) => ({ clave: `repone-${id}`, fija: soloCobrando, texto: `Cobrar la reposición${repuestos.length > 1 ? ` del ${numeroDeTag(id)}` : ''}${precioReposicion}` })),
  ]
  /** Lo que cuesta un TAG nuevo de la entrega, según la API. */
  const importeDeEntrega = (clave: string) => (!vistaRenglones ? null : cobrados[clave] ? vistaRenglones.renglones.find((r) => r.tipo === 'nuevo_tag' && r.precioUnitarioCentavos > 0)?.precioUnitarioCentavos ?? null : 0)
  const leyenda = vistaRenglones?.entrega && <Typography sx={{ mt: 2, fontWeight: 700 }}>{vistaRenglones.entrega.leyenda}</Typography>
  const botonVolver = <Button id="volver-a-agregar" variant="outlined" onClick={volverAAgregar} sx={{ mt: 2, minHeight: { xs: 44, md: 36 }, ...FOCO_MOVIDO }}>Volver a agregar</Button>
  const pantalla = (
    <>
    <SalidaEnDuda activa={enDuda} enviando={confirmar.isPending} nombre={nombre} pasa={() => seGuardo.current}
      onSalir={(delAlta) => {
        if (cancelando.current) borrarDuda(claveAlta, deLaDuda)
        if (delAlta || (enAlta && cancelando.current)) { borrarAltaDe(claveAlta, ref); borrarDelHistorial(claveAlta, ref) }
      }} onSeguir={() => { cancelando.current = false }} />
    <Box ref={contenedor} tabIndex={-1} sx={{ outline: 'none', display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 360px', lg: 'minmax(0, 1fr) 420px' }, gap: 4, alignItems: 'start' }}>
      <Box sx={{ minWidth: 0 }}>
        <Box id="anuncio-meses" role="status" aria-live="polite" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{anuncio}</Box>
        {/* Región propia: ni los meses tapan lo que falta ni queda dicho un método anterior. */}
        <Box id="anuncio-metodo" role="status" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>
          {!pideMetodo ? '' : metodo ? (metodoElegido ? `Método de pago: ${METODO[metodo]}` : '') : vista ? FALTA_METODO : ''}
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
          <Box>
            <Ruta tramos={alta?.titular ? [{ etiqueta: 'Caja', a: '/' }, { etiqueta: 'Alta de titular', a: '/alta', estado: regreso }, { etiqueta: deTag ? 'Entrega' : 'Cobro' }] : [{ etiqueta: 'Caja', a: '/' }, { etiqueta: nombre, a: `/titular/${titularId}` }, { etiqueta: operacion }]} />
            <Typography variant="h1" component="h1">{deTag ? `Entrega de TAG a ${nombre}` : entrega ? `Cobro a ${nombre}` : alta?.titular ? `Alta y cobro de ${nombre}` : operacion}</Typography>
          </Box>
          {bajoMd && (
            <Box sx={{ display: 'flex', gap: 1, flexShrink: 0, alignSelf: 'flex-start' }}>
              {atras && <Button variant="text" onClick={atras} sx={{ whiteSpace: 'nowrap' }}>Atrás</Button>}
              {!dudoso && <Button variant="text" onClick={cancelar} sx={{ whiteSpace: 'nowrap' }}>Cancelar</Button>}
            </Box>
          )}
        </Box>
        {/* En duda no se cambia lo que se mandó. Se atenúa hasta que falla: al confirmar, un parpadeo no dice nada. */}
        <Box inert={enDuda} sx={{ transition: 'opacity 150ms', ...(dudoso ? { opacity: 0.55 } : {}) }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
          {deTag ? 'El ticket deja el registro de quién recibió el TAG.' : entrega ? 'No paga mensualidad. Agrega lo que se le vende o entrega.' : 'Un ticket es de un solo titular.'}
          {sustitucion || entrega ? '' : enElTicket && aReanudar ? (aReanudar.tipo === 'casa' ? ' Trae la cuota de la casa que se va a reanudar.'
            : ` Trae el TAG que se va a reanudar${deben > 0 ? ` y ${deben === 1 ? 'su TAG que debe' : `sus ${deben} TAGs que deben`}, con los meses propuestos` : ''}.`)
            : casaQuitada ? ''
            : casa && mesesCuota > 0 ? ' Ya trae la cuota de su casa con los meses propuestos.'
            : casa && !casaDebe(casa.estadoActual) ? ' Su casa está al corriente: este ticket cobra solo lo que agregues.'
            : !casa && deben > 0 ? ` Ya trae ${deben === 1 ? 'su TAG que debe' : `sus ${deben} TAGs que deben`}, con los meses propuestos.` : ''}
        </Typography>
        {ficha?.nota && <Box sx={{ mb: 3 }}><NotaDelTitular nota={ficha.nota} /></Box>}
        {(sustitucion || pendientes.length > 0) && (
          <Box sx={{ display: 'grid', gap: 2, mb: 2 }}>
            {sustitucion && (sustitucion.anula ? <AvisoAnularYCobrar x={sustitucion} anula={sustitucion.anula} /> : <AvisoDeSustituir x={sustitucion} />)}
            {pendientes.map((x) => <AvisoPorAutorizar key={x.folio} x={x} />)}
          </Box>
        )}
        {/* Spec 019 (UX-8, frames 13 a 15): lo suspendido va en un aviso violeta; con la casa suspendida, sus TAGs no se repiten. */}
        {casaSuspendida && ficha?.casa && (
          <Box sx={{ display: 'grid', gap: 2, mb: 2 }}>
            <AvisoSuspendido objetivo="casa" titulo={tituloCasaSuspendida(ficha.casa.clave, casaSuspendida.desde)} titularId={titularId} />
            <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, px: 3, py: 2 }}>
              <Typography sx={{ color: 'text.secondary' }}>Cuota de la casa {ficha.casa.clave} · no se cobra en este ticket</Typography>
            </Box>
          </Box>
        )}
        {!casaSuspendida && avisos.filter((a) => a.motivo === 'SUSPENDIDO').map((a) => {
          const t = ficha?.tags.find((x) => x.id === a.tagId)
          return (
            <Box key={a.tagId} sx={{ mb: 2 }}>
              <AvisoSuspendido objetivo="tag" titulo={tituloTagSuspendido(a.numero, t?.vehiculo?.descripcion, t?.suspendido?.desde)} titularId={titularId} />
            </Box>
          )
        })}
        {/* Los TAGs cubiertos por la casa se listan en su tarjeta, no como aviso. */}
        {avisos.filter((a) => a.motivo !== 'CUBIERTO_POR_CASA' && a.motivo !== 'SUSPENDIDO' && a.motivo !== 'ANULACION_PENDIENTE' && !(entrega && a.motivo === 'SIN_COBRO')).map((a) => (
          <Typography key={a.tagId} role="note" variant="body2" sx={{ color: 'text.secondary' }}>
            {/* Spec 017 (D-8, N4): un cancelado (también un sacado migrado) no se cobra ni se repone hasta que se reactiva. */}
            El TAG {a.numero} no se cobra: {{ SIN_COBRO: 'es sin cobro', CANCELADO: `está cancelado. Para cobrarlo o reponerlo, primero ${rol === 'cajero' ? 'un supervisor lo reactiva' : 'reactívalo'} en la ficha`, PENDIENTE_ACTIVAR: 'está sin activar', CUBIERTO_POR_CASA: 'lo cubre su casa', SUSPENDIDO: 'está suspendido', ANULACION_PENDIENTE: '' }[a.motivo]}.
          </Typography>
        ))}

        <Box sx={{ display: 'grid', gap: 3, mt: 2 }}>
          {casa && reanudaCasa && casaQuitada && <AvisoSuspendido objetivo="casa" titulo={tituloCasaSuspendida(casa.clave, reanudaCasa.desde)}>{botonVolver}</AvisoSuspendido>}
          {quitado?.fila.reanuda && (
            <AvisoSuspendido objetivo="tag" titulo={tituloTagSuspendido(quitado.fila.numero, ficha?.tags.find((t) => t.id === quitado.fila.tagId)?.vehiculo?.descripcion, quitado.fila.reanuda.desde)}>{botonVolver}</AvisoSuspendido>
          )}
          {casa && !casaQuitada && (
            <CuotaCasaCobro id={idTarjeta('casa')} casa={casa} meses={mesesCuota} hoy={hoy} despues={vistaRenglones?.casa}
              importe={vistaRenglones?.renglones.find((r) => r.tipo === 'cuota_unidad')?.importeCentavos ?? null}
              exigeCuota={exigeCuota}
              propios={new Set(ficha?.tags.filter((t) => t.estadoAdmin === 'activo' && !t.sinCobro).map((t) => t.id) ?? [])}
              reponiendo={reponiendo}
              campoReposicion={(tagId, numero) => campoDeNumero({ id: `repone-${tagId}`, numero: reponiendo[tagId] ?? '' }, `Número del TAG nuevo que repone al ${numero} (8 dígitos)`, (n) => setReponiendo((r) => ({ ...r, [tagId]: n })))}
              onMeses={(n) => { cambiarCuota(n); if (n === 0 && reanudaCasa) enfocarId('volver-a-agregar') }}
              onReponer={(tagId) => setReponiendo((r) => (tagId in r ? Object.fromEntries(Object.entries(r).filter(([k]) => k !== tagId)) : { ...r, [tagId]: '' }))}
            />
          )}
          {/* Los TAGs del alta no tienen fila: en una entrega se ve cada uno, con lo que cuesta. */}
          {entrega && alta?.tags.map((t, i) => {
            const importe = importeDeEntrega(`alta-${i}`)
            const v = t.vehiculoIndice !== undefined ? alta.vehiculos?.[t.vehiculoIndice] : ficha?.vehiculos.find((x) => x.id === t.vehiculoId)
            const vehiculo = vehiculoDeTag(v && { descripcion: v.marcaModelo ?? null, placas: v.placas ?? null })
            return (
              <Box key={t.numero} role="group" aria-label={`TAG ${t.numero}`} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3 }}>
                <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                  <span style={MONO}>{t.numero}</span>
                  <Box component="span" sx={MARCO}>Nuevo</Box>
                  <Typography variant="body2" noWrap title={vehiculo} sx={{ minWidth: 0, flex: 1 }}>{vehiculo}</Typography>
                  <span style={{ ...MONO, whiteSpace: 'nowrap' }}>{importe === null ? '—' : formatoMoneda(importe)}</span>
                </Box>
                {leyenda}
              </Box>
            )
          })}
          {filas.length === 0 && !casa && !entrega && pendientes.length === 0 && <Typography sx={{ color: 'text.secondary' }}>No hay TAGs por cobrar en este ticket.</Typography>}
          {filas.map((f, i) => {
            const { importe: importeTag, tag } = porTag(f)
            // Spec 008: el TAG nuevo de una casa cobra solo el plástico; no lleva meses propios.
            const plastico = !!casa && !!f.nuevo
            const sinMeses = plastico || entrega
            const importe = entrega && f.nuevo ? importeDeEntrega(f.clave) : plastico ? vistaRenglones?.renglones.find((r) => r.tipo === 'nuevo_tag')?.precioUnitarioCentavos ?? null : importeTag
            const repone = !!f.tagId && f.tagId in reponiendo
            const entrada = f.nuevo ? { id: f.clave, numero: f.numero } : repone ? { id: `repone-${f.tagId}`, numero: reponiendo[f.tagId!]! } : null
            const posicionNuevo = f.nuevo ? nuevos.indexOf(f) + 1 : 0
            const elegido = !f.nuevo ? undefined
              : f.nuevo.vehiculo === VEHICULO_NUEVO ? { marcaModelo: f.nuevo.marcaModelo.trim(), placas: f.nuevo.placas.trim() }
              : ficha?.vehiculos.find((v) => v.id === f.nuevo!.vehiculo)
            const vehiculo = f.nuevo ? vehiculoDeTag(elegido && { descripcion: elegido.marcaModelo, placas: elegido.placas }) : vehiculoDeTag(ficha?.tags.find((t) => t.id === f.tagId)?.vehiculo)
            const errorVehiculo = f.nuevo && intento && faltaVehiculoNuevo(conVehiculo(f)) ? MSG_VEHICULO_NUEVO : undefined
            const hasta = f.esquema === 'mensual' && f.desdeMes && f.meses > 0 ? sumarMeses(f.desdeMes, f.meses - 1) : null
            const { reanuda } = f
            const minimo = reanuda && f.desdeMes ? minimoParaReanudar(f.desdeMes, hoy) : 1
            const enDosRenglones = !!reanuda && suspendidoCorto
            const idNota = `nota-reanudar-${f.clave}`
            // Lo que debía antes de suspenderse se ve como atraso, aunque la API ya calcule el estado sin la suspensión.
            const tira = <TiraDeMeses pagadoHasta={reanuda ? pagadoAntesDeSuspender(reanuda) : tag?.pagadoHastaAnterior ?? null} hoy={hoy} estado={reanuda ? 'SUSPENDER' : f.estadoActual} suspension={f.suspensionActual} suspendido={reanuda} porCobrar={f.desdeMes && hasta ? { desde: f.desdeMes, hasta } : f.esquema === 'anual' ? porCobrarAnual(f) : reanuda && f.esquema === 'ciclo' && f.vigenteHasta.slice(0, 7) >= hoy ? { desde: hoy, hasta: f.vigenteHasta.slice(0, 7) } : null} crecer={f.esquema === 'anual'} />
            // El campo del número: el de un TAG nuevo y el de la reposición son el mismo (FX-4 y FX-5). Enter sin número no guarda.
            const campoNumero = entrada && campoDeNumero(entrada, f.nuevo ? 'Número del TAG nuevo (8 dígitos)' : `Número del TAG nuevo que repone al ${f.numero} (8 dígitos)`, (n) => {
              if (f.nuevo) setFilas((fs) => fs.map((x, k) => (k === i ? { ...x, numero: n } : x)))
              else setReponiendo((r) => ({ ...r, [f.tagId!]: n }))
            })
            return (
              <Box
                key={f.clave}
                id={idTarjeta(f.clave)}
                role="group"
                aria-label={f.nuevo ? `TAG nuevo ${posicionNuevo}` : `TAG ${f.numero}`}
                tabIndex={0}
                onKeyDown={(e) => {
                  // El TAG de solo plástico no lleva meses: los paga la casa.
                  if (sinMeses || f.esquema === 'ciclo' || (e.target as HTMLElement).closest('input, textarea, select, [role=combobox]')) return
                  if (f.esquema === 'anual') {
                    if (e.key === 'ArrowDown' && doceEsAnual(f, tipo)) { e.preventDefault(); cambiarMeses(i, TOPE_MESES - 1) }
                  } else if (e.key === 'ArrowUp' && f.meses < TOPE_MESES) { e.preventDefault(); cambiarMeses(i, f.meses + 1) }
                  else if (e.key === 'ArrowDown' && f.meses > minimo) { e.preventDefault(); cambiarMeses(i, f.meses - 1) }
                }}
                // Que ni la barra fija ni el teclado tapen el campo cuando el navegador lo lleva a la vista (AC-UX-8).
                sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, scrollMarginBottom: '200px' }}
              >
                {/* Encabezado de la tarjeta: el importe cambia con los meses y no debe hacer que algo salte de renglón (REQ-17). */}
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', md: enDosRenglones ? 'minmax(0, 1fr) auto' : 'auto minmax(0, 1fr) auto' }, columnGap: 2, rowGap: 1, alignItems: 'center' }}>
                  {f.nuevo ? <span>TAG nuevo</span> : repone ? <span>Reposición de <span style={MONO}>{f.numero}</span></span> : <span style={MONO}>{f.numero}</span>}
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', minWidth: 0, ...(reanuda ? { '& .MuiChip-root': { flexShrink: 0 }, ...(enDosRenglones ? { flexWrap: 'wrap', rowGap: 1 } : {}) } : {}), gridRow: { xs: 2, md: enDosRenglones ? 2 : 1 }, gridColumn: { xs: '1 / -1', md: enDosRenglones ? '1 / -1' : 2 } }}>
                    {f.nuevo && <Box component="span" sx={MARCO}>Nuevo</Box>}
                    {vehiculo && <Typography variant="body2" noWrap title={vehiculo} sx={{ minWidth: 0, flex: enDosRenglones ? '1 0 100%' : '0 1 auto' }}>{vehiculo}</Typography>}
                    {!f.nuevo && !entrega && (repone
                      ? <Typography variant="body2" noWrap sx={{ color: 'text.secondary', flex: '0 0 auto' }}>{tag?.pagadoHastaAnterior ? `Pagado hasta ${formatoMes(tag.pagadoHastaAnterior)}` : 'Sin pago'}</Typography>
                      : <>
                          <EstadoCobranza estado={f.estadoActual} suspension={f.suspensionActual} suspendido={reanuda && { desde: suspendidoCorto ? null : reanuda.desde }} />
                          {/* Spec 019: con "Por pagar" y "Por vencer" fuera, antes y después suelen decir "Al corriente": la flecha solo si la etiqueta cambia. */}
                          {tag && (reanuda || etiquetaDeCobranza(tag.estadoNuevo, tag.suspensionNueva).texto !== etiquetaDeCobranza(f.estadoActual, f.suspensionActual).texto)
                            && <><span aria-hidden="true">›</span><EstadoCobranza estado={tag.estadoNuevo} suspension={tag.suspensionNueva} /></>}
                        </>)}
                  </Box>
                  <span style={{ ...MONO, whiteSpace: 'nowrap', gridRow: 1, gridColumn: -2 }}>{importe != null ? formatoMoneda(importe) : '—'}</span>
                </Box>
                {f.nuevo && (
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr) auto' }, gap: 2, alignItems: 'start', mt: 2 }}>
                    {campoNumero}
                    <SelectorVehiculo etiqueta="Vehículo (opcional)" valor={f.nuevo.vehiculo} vehiculos={ficha?.vehiculos ?? []} onCambio={(vehiculo) => cambiarNuevo(i, { vehiculo })} />
                    <Button variant="text" size="small" onClick={() => { setFilas((fs) => fs.filter((_, k) => k !== i)); botonAgregar.current?.focus({ preventScroll: true }) }} aria-label={`Quitar el TAG nuevo ${posicionNuevo} del ticket`} sx={{ mt: { md: 3.5 } }}>Quitar</Button>
                    {/* Marca bajo Número y Placas bajo Vehículo: misma rejilla, mismo gap y mismo corte en md que la fila de arriba.
                        Quitar va antes en el DOM para que el orden de tabulación siga al visual. */}
                    {f.nuevo.vehiculo === VEHICULO_NUEVO && (
                      <CamposVehiculoNuevo enRejillaDelPadre id={`vehiculo-${f.clave}`} marcaModelo={f.nuevo.marcaModelo} placas={f.nuevo.placas} error={errorVehiculo} onCambio={(c) => cambiarNuevo(i, c)} />
                    )}
                  </Box>
                )}
                {repone && <Box sx={{ mt: 2, maxWidth: { md: 360 } }}>{campoNumero}</Box>}
                {f.nuevo && (
                  <FormControlLabel sx={{ mt: 1, display: 'flex' }} label={portaGratis ? 'Porta tag gratis (promo)' : `Porta tag ${tarifa.data ? formatoMoneda(tarifa.data.portaTag) : ''}`}
                    control={<Checkbox checked={f.nuevo.porta ?? portaGratis} onChange={(e) => cambiarNuevo(i, { porta: e.target.checked })} />} />
                )}
                {entrega ? leyenda : plastico ? (
                  <Box sx={{ mt: 1 }}>
                    <CubiertoPorCasa />
                    <Typography variant="body2" sx={{ mt: 1 }}>
                      {casaQuitada ? 'Se cobra solo el plástico. Su casa sigue suspendida: no entra en la carga hasta que se reanude.' : textoDeTagNuevoEnCasa(vistaRenglones?.casa?.estadoNuevo ?? casa.estadoActual, vistaRenglones?.casa ? vistaRenglones.casa.pagadoHastaNuevo : casa.pagadoHasta)}
                    </Typography>
                  </Box>
                ) : f.esquema === 'ciclo' ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 2, flexWrap: 'wrap' }}>
                    {tira}
                    <Box sx={{ width: { xs: '100%', md: 200 } }}>
                      <Campo etiqueta="Vigente hasta" type="date" value={f.vigenteHasta} onChange={(e) => cambiar(i, { vigenteHasta: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
                    </Box>
                  </Box>
                ) : (
                  <SelectorMeses
                    numero={f.numero || 'TAG nuevo'}
                    conAnualidad={tipo === 'residente' && !!f.anualidad}
                    meses={f.meses}
                    anual={f.esquema === 'anual'}
                    anualEsDoce={doceEsAnual(f, tipo)}
                    vencidas={f.esquema === 'anual' ? f.vencidas : null}
                    periodo={f.esquema === 'anual' && f.anualidad ? { desde: f.anualidad.desde, hasta: f.anualidad.hasta } : f.desdeMes && hasta ? { desde: f.desdeMes, hasta } : null}
                    tira={tira}
                    minimo={minimo}
                    describeMenos={minimo > 1 ? idNota : undefined}
                    onMeses={(n) => cambiarMeses(i, n)}
                    onAnualidad={() => cambiar(i, f.esquema === 'anual' ? { esquema: f.original } : { esquema: 'anual' })}
                  />
                )}
                {bajoMd && !sinMeses && importe != null && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>{f.esquema === 'anual' ? 'Anualidad' : f.esquema === 'ciclo' ? 'Ciclo escolar' : 'Mensualidad'} {formatoMoneda(importe)}</Typography>}
                {reanuda && <NotaReanudar id={idNota} nota={notaDelCobro({ tipo: 'tag', numero: f.numero }, reanuda.adeudoPrevio, hoy, f.esquema === 'ciclo')} />}
                {!f.nuevo && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 1, flexWrap: 'wrap' }}>
                    {/* En una entrega, la tarjeta es la reposición: se quita, no se deja de reponer. */}
                    {f.tagId && !reanuda && !entrega && (
                      <Button variant="text" size="small" aria-pressed={repone}
                        onClick={() => setReponiendo((r) => (f.tagId! in r ? Object.fromEntries(Object.entries(r).filter(([k]) => k !== f.tagId)) : { ...r, [f.tagId!]: '' }))}>
                        {repone ? 'No reponer' : 'Reponer'}
                      </Button>
                    )}
                    <Button variant="text" size="small" onClick={() => quitar(f, i)} aria-label={`Quitar el TAG ${f.numero} del ticket`}>Quitar</Button>
                  </Box>
                )}
              </Box>
            )
          })}
        </Box>

        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, mt: 3, display: 'grid', gap: 3 }}>
          <Box sx={{ display: 'flex', gap: { xs: 0, md: 4 }, alignItems: { xs: 'flex-start', md: 'center' }, flexDirection: { xs: 'column', md: 'row' }, flexWrap: 'wrap' }} role="group" aria-label="Extras">
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: { xs: 1, md: 0 } }}>Extras</Typography>
            {/* Alta de un titular nuevo: el TAG del alta se cobra por omisión y se puede quitar. Con un titular existente, cada TAG nuevo es una tarjeta. */}
            {opcionesDeCobro.map((o) => (
              <FormControlLabel key={o.clave} label={o.texto} control={<Checkbox checked={o.fija || !!cobrados[o.clave]} disabled={o.fija} slotProps={o.fija ? { input: { 'aria-describedby': 'solo-cobrando' } } : undefined} onChange={(e) => setCobrados((c) => ({ ...c, [o.clave]: e.target.checked }))} />} />
            ))}
            {soloCobrando && <Typography id="solo-cobrando" variant="body2" sx={{ color: 'text.secondary', flexBasis: { md: '100%' } }}>{llevaReposicion ? 'Sin cobro solo la hace un supervisor o un administrador.' : 'Un TAG nuevo lo entrega un supervisor o un administrador.'}</Typography>}
            {alta?.titular && !entrega && <FormControlLabel label={textoCargoAlta} control={<Checkbox checked={nuevoTag} onChange={(e) => setNuevoTag(e.target.checked)} />} />}
            {/* Spec 033: en el alta no hay tarjeta por TAG; con la promo, una casilla para todos los TAGs del alta. */}
            {alta && portaGratis && (
              <FormControlLabel label={`Porta tag ${alta.tags.length === 1 ? 'del TAG nuevo' : `de los ${alta.tags.length} TAGs nuevos`}: gratis (promo)`}
                control={<Checkbox checked={portaAlta ?? true} onChange={(e) => setPortaAlta(e.target.checked)} />} />
            )}
            {!alta && !casaPendiente && !soloCobrando && <Button ref={botonAgregar} variant="outlined" onClick={agregarNuevo} sx={{ minHeight: { xs: 44, md: 36 } }}>Agregar TAG nuevo</Button>}
            {casa && !alta && tarifa.data && <Typography variant="body2" sx={{ color: 'text.secondary' }}>Solo el plástico: {formatoMoneda(tarifa.data.nuevoTag)}</Typography>}
            <CantidadPortaTag cantidad={portaTag} precioCentavos={tarifa.data?.portaTag} onCambio={cambiarPortaTag} />
          </Box>
          {/* Spec 006 (mockups 01, 05 y 07): el descuento libre se arma en un diálogo; aquí queda su resumen. */}
          {!entrega && <Box role="group" aria-label="Descuento" sx={{ display: 'flex', gap: 2, alignItems: { xs: 'stretch', md: 'center' }, flexDirection: { xs: 'column', md: 'row' }, flexWrap: 'wrap' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', width: { md: 72 } }}>Descuento</Typography>
            {resumenDescuento && (
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'baseline', flexWrap: 'wrap', minWidth: 0 }}>
                <Box component="span" sx={{ ...MONO, fontWeight: 700 }}>−{formatoMoneda(montoDescuento)}</Box>
                <Typography variant="body2" component="span">{resumenDescuento.texto}</Typography>
              </Box>
            )}
            <Button ref={botonDescuento} variant="outlined" fullWidth={bajoMd} onClick={() => setDialogoDescuento(true)} sx={{ gap: 2, minHeight: { xs: 44, md: 36 } }}>
              {resumenDescuento ? 'Editar descuento' : 'Agregar descuento'}
              {!bajoMd && <Tecla>Alt S</Tecla>}
            </Button>
            {casa && <Typography variant="body2" sx={{ color: 'text.secondary', flexBasis: { md: '100%' }, ml: { md: 11 }, mt: { md: -1 } }}>A la cuota de la casa solo se le aplica descuento del total.</Typography>}
          </Box>}
          {!entrega && <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '180px minmax(0, 1fr)' }, gap: 3 }}>
            <CampoMonto etiqueta="Ajuste (solo positivo)" valor={ajuste} onCambio={setAjuste} />
            <Box><Campo etiqueta="Motivo del ajuste" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Obligatorio si hay ajuste" error={!!ajuste && !motivo.trim()} helperText={ajuste && !motivo.trim() ? 'Escribe el motivo del ajuste.' : undefined} /></Box>
          </Box>}
          {onSaberFacturacion && (
            <SinSaberFacturacion ref={sinSaberFactura} nombre="Factura" titulo="No se pudo preguntar por la factura" texto={estanCompletos(fiscales) ? 'Reintenta, o cobra sin factura.' : 'Puedes cobrar sin factura, o reintentar.'}
              // Si ahora sí se puede preguntar, se pregunta, aunque ya hubiera elegido cobrar sin factura.
              onReintentar={() => onSaberFacturacion().then((si) => { if (si) setRespuesta(null) })}>
              {estanCompletos(fiscales) && <Button variant={respuesta === false ? 'contained' : 'outlined'} aria-pressed={respuesta === false} onClick={() => setRespuesta(false)} sx={{ minHeight: { xs: 44, md: 36 } }}>Cobrar sin factura</Button>}
            </SinSaberFacturacion>
          )}
          {catalogo && (
            <FacturaDelCobro ref={grupoFactura} valor={quiereFactura} onElegir={setRespuesta} datos={fiscales} catalogo={catalogo} titularId={titularId} onDatosDelAlta={alta?.titular ? setFiscalesDelAlta : null} supervisa={rol === 'supervisor' || rol === 'administrador'} />
          )}
          {!pideMetodo && (pideForma ? <ComoSeDevuelve ref={grupoDevolucion} valor={formaDevolucion} onCambio={setFormaDevolucion} />
            : cuenta && <Typography sx={{ color: 'text.secondary' }}>No se cobra nada: lo cubre el saldo.</Typography>)}
          {pideMetodo && <Box sx={{ display: 'flex', gap: 3, alignItems: { xs: 'stretch', md: 'center' }, flexDirection: { xs: 'column', md: 'row' } }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }} id="metodo-etiqueta">{bajoMd ? 'Método' : 'Método (Alt M)'}</Typography>
            <ToggleButtonGroup ref={grupoMetodo} tabIndex={-1} exclusive size="small" color="primary" fullWidth={bajoMd} value={metodo} aria-labelledby="metodo-etiqueta" aria-describedby={metodo ? undefined : 'metodo-falta'}
              onChange={(_, v: MetodoPago | null) => v && setMetodoElegido(v)}
              // Enter sobre el método ya elegido confirma, como en el resto de la pantalla (el foco se queda ahí al elegir). Si se deja
              // oprimido, o se repite de inmediato, no cuenta: elegir y confirmar son dos decisiones.
              onKeyDown={(e) => {
                const boton = e.key === 'Enter' && (e.target as HTMLElement).closest('[aria-pressed]')
                if (!boton) return
                const seguido = e.repeat || e.timeStamp - ultimoEnterDelMetodo.current < MISMO_IMPULSO_MS
                if (boton.getAttribute('aria-pressed') !== 'true') { ultimoEnterDelMetodo.current = e.timeStamp; return }
                e.preventDefault()
                if (!seguido) intentarConfirmar()
              }}
              sx={{ scrollMarginBottom: '200px' }}>
              {metodos.map((m) => <ToggleButton key={m} value={m} sx={{ textTransform: 'none', whiteSpace: 'nowrap', height: { xs: 44, md: 36 }, px: { xs: 2, md: 4 }, ...(bajoMd ? { width: 'auto', flex: '1 1 auto' } : {}) }}>{METODO[m]}</ToggleButton>)}
            </ToggleButtonGroup>
            {!metodo && <Typography variant="body2" id="metodo-falta" sx={{ fontWeight: 600 }}>{FALTA_METODO}</Typography>}
            {/* Región siempre montada: solo cambia su texto, para que el lector de pantalla lo anuncie. */}
            <Typography variant="body2" role="status" sx={{ color: 'text.secondary', flex: { md: 1 }, minWidth: 0 }}>{avisoPromos ?? ''}</Typography>
          </Box>}
        </Box>
        {!bajoMd && !entrega && (cuotaSinTags || pagan.some((f) => f.anualidad)) && (
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>
            {cuotaSinTags
              ? '↑ ↓ cambian los meses de la cuota cuando la tarjeta tiene el foco.'
              : <>Alt A anualidad para todos los TAGs. {todasAnuales ? 'Activada.' : ''}</>}
          </Typography>
        )}
        </Box>
      </Box>

      <Talon
        enDuda={enDuda}
        porReintentar={avisoDeDuda}
        vista={vistaRenglones}
        sinTotal={!vista}
        ayudaNumero={ayudaNumero}
        cargando={calculando && !dudoso}
        error={dudoso ? null : textoDeVista}
        metodo={pideMetodo ? metodo : null}
        cuenta={cuenta}
        folioAnulado={sustitucion?.folio ?? null}
        anula={!!sustitucion?.anula}
        ayuda={ayudaMetodo}
        decir={decir}
        onConfirmar={intentarConfirmar}
        confirmando={confirmar.isPending}
        onCancelar={cancelar}
        onAtras={atras}
        accionDelError={accionDelError}
        errorConfirmar={errorVisible}
        compacto={bajoMd}
        // Con unos cobrados y otros no, la API manda dos renglones: cada uno dice los suyos.
        numerosNuevos={(r) => (entrega && porEntregar.some((t) => cobrados[t.clave]) ? porEntregar.filter((t) => !!cobrados[t.clave] === r.precioUnitarioCentavos > 0) : alta ? alta.tags : nuevos).map((t) => t.numero).join(', ')}
        registrar={registrar}
        conFactura={textoFactura}
        idAyuda={idAyuda}
        numerosReposicion={Object.keys(reponiendo).map(numeroDeTag)}
        efectos={[...(enElTicket && aReanudar ? [efectoDeReanudar(aReanudar, sinAcceso)] : []), ...Object.entries(reponiendo).filter(([, n]) => NUMERO_DE_TAG.test(n)).map(([id, n]) => `Al confirmar: ${n} queda activo y ${numeroDeTag(id)} se cancela (sale en la siguiente carga; sácalo a mano de los paneles si no se espera a la carga).`)]}
        puedeIntentar={puedeIntentar}
        enCasa={!!casa}
        vacio={!hayQueCobrar}
        onActualizar={actualizar}
        actualizando={actualizando}
        descuento={resumenDescuento && { etiqueta: resumenDescuento.etiqueta, montoCentavos: montoDescuento, nota: rol === 'administrador' ? 'Se aprueba al cobrar.' : 'Al confirmar se envía a revisión.', onEditar: () => setDialogoDescuento(true), onQuitar: quitarDescuento }}
      />
    </Box>
    {perdida && <PerdioElPreRegistro perdida={perdida} onSalir={() => { liberar(); navegar('/') }} />}
    {dialogoDescuento && (
      <DialogoDescuento
        elegibles={elegibles.map((t) => ({ ...t, importeCentavos: importeDeTag(t) }))}
        soloReposicion={filas.filter((f) => f.tagId && f.tagId in reponiendo && !elegibles.some((t) => t.clave === f.clave)).map((f) => f.numero)}
        inicial={cuerpoDescuento ? descuento : null}
        probar={probarDescuento}
        onAplicar={(d) => { setDescuento(d); setDialogoDescuento(false) }}
        onCerrar={() => setDialogoDescuento(false)}
        admin={rol === 'administrador'}
        ayudaPorTag={casa ? 'La cuota de la casa solo admite descuento del total. Por TAG es para TAGs que pagan su propia mensualidad.' : undefined}
      />
    )}
    {bajoMd && (
      <BarraDeAccion aria-label="Total y confirmar">
        {/* También lo de la vista previa: deshabilita Confirmar y el talón queda lejos. Aquí es donde se anuncia. */}
        {(textoDeVista || errorVisible || avisoDeDuda) && (
          <Typography role="alert" color="error" variant="body2" sx={{ mb: 2 }}>
            {avisoDeDuda ?? textoDeVista ?? decir(errorVisible!)}
          </Typography>
        )}
        {actualizar && <Box sx={{ mb: 2, mt: -2 }}><BotonActualizar onActualizar={actualizar} actualizando={actualizando} /></Box>}
        {accionDelError && <Box sx={{ mb: 2 }}><Button variant="outlined" onClick={accionDelError.onClick} sx={{ minHeight: 44, px: 4 }}>{accionDelError.texto}</Button></Box>}
        {ayudaNumero && <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>{ayudaNumero}</Typography>}
        {ayudaMetodo && <Typography id="cobro-ayuda" variant="body2" sx={{ mb: 1, fontWeight: 600 }}>{ayudaMetodo}</Typography>}
        <Box sx={{ display: 'flex', flexWrap: dudoso ? 'wrap' : undefined, alignItems: 'center', justifyContent: 'space-between', gap: 3 }}>
          <Box sx={{ minWidth: 0, ...(dudoso ? { flexBasis: '100%' } : {}) }}>
            <Typography variant="subtitle2" component="span" sx={{ display: 'block' }}>{alFinal(total, cuenta).etiqueta}</Typography>
            <Typography variant="cifra" component="span" role="status" aria-live="polite" aria-label={etiquetaDelTotal(total, !hayQueCobrar, cuenta)} sx={{ fontSize: 24, display: 'block' }}>
              {alFinal(total, cuenta).cifra}
            </Typography>
            {metodoYFactura && <Typography variant="body2" sx={{ color: 'text.secondary', '@media (max-height: 359.95px)': { display: 'none' } }}>{metodoYFactura}</Typography>}
          </Box>
          {/* En duda no hay otra salida: van juntos, debajo del total. */}
          {dudoso && <Button variant="outlined" onClick={cancelar} sx={{ minHeight: { xs: 48 }, flex: 1 }}>Cancelar</Button>}
          <Button variant="contained" aria-describedby={ayudaMetodo ? idAyuda : undefined} disabled={confirmar.isPending || (!dudoso && (!!ayudaMetodo || (!vista && !puedeIntentar) || calculando || !!errorDeVista || !!actualizar))} onClick={intentarConfirmar} sx={{ minHeight: 48, minWidth: 140, flexShrink: 0, ...(dudoso ? { minHeight: { xs: 48 }, flex: 1 } : {}) }}>
            {confirmar.isPending ? <CircularProgress size={18} color="inherit" aria-label="Guardando el ticket" /> : dudoso ? 'Reintentar' : sustitucion?.anula ? textoDeAnularYConfirmar(cuenta, true) : pideForma ? 'Confirmar y devolver' : registrar ? REGISTRAR : 'Confirmar'}
          </Button>
        </Box>
      </BarraDeAccion>
    )}
    </>
  )
  // Sin saber si se cobró no se suelta: pudo quedar registrado, y lo pregunta `SalidaEnDuda`.
  return pre ? (
    <AlSalirSuelta id={pre.id} venceEn={pre.venceEn} zona={config.data?.zonaHoraria} referencia={ref ?? ''} libre={libre} perdido={!!perdida}
      callada={guardadaEn !== null} onSalir={() => { borrarAltaDe(claveAlta, ref); borrarDelHistorial(claveAlta, ref) }}>{pantalla}</AlSalirSuelta>
  ) : pantalla
}

/** El último dato leído; con `conservar`, el que había aunque llegue otro. `de`: de quién es, para no mostrar el de otro titular. */
function useConservado<T>(dato: T | undefined, de: string | undefined, conservar: boolean): T | undefined {
  const [x, setX] = useState({ dato, de })
  const usar = x.de !== de || (!conservar && x.dato !== dato)
  if (usar) setX({ dato, de })
  return usar ? dato : x.dato
}

/** SCRUM-76: si de este cobro quedó un envío del que no se supo, primero se resuelve; hasta entonces no se arma otro. */
export function Cobro() {
  const { id } = useParams()
  const ref = (useLocation().state as EstadoDelCobro | null)?.ref
  const de = deQuienEs(id, ref)
  return <SinDudas key={de} de={de} historial={ref} />
}

function SinDudas({ de, historial }: { de: string | null; historial: string | undefined }) {
  const clave = useClaveDeAlta()
  const navegar = useNavigate()
  const [duda, setDuda] = useState(() => leerDuda(clave, de))
  const [resuelto, setResuelto] = useState<{ e: ErrorDeApi; pre?: string; borrador: BorradorAlta | undefined } | null>(null)
  const resuelta = (e: ErrorDeApi) => {
    const pre = duda?.preRegistro
    const g = leerAltaGuardada<BorradorAlta>(clave)
    const borrador = (historial && g?.ref === historial ? g : null) ?? leerDelHistorial<PorCobrar>(clave, historial)?.alta?.borrador
    if (pre && borrador && perdidaDe(e)) dejarLoDeLaCaja(clave, historial, soloDeLaCaja(borrador))
    setResuelto({ e, pre, borrador })
    setDuda(null)
  }
  if (de && duda) return <DudaPendiente duda={duda} clave={clave} de={de} historial={historial} onResuelta={resuelta} />
  const { e: rechazo, pre, borrador } = resuelto ?? {}
  const perdida = pre && perdidaDe(rechazo)
  if (perdida) return <PerdioElPreRegistro perdida={perdida} onSalir={() => navegar('/')} />
  const faltan = rechazo && faltanAlDarDeAlta(rechazo)
  const vencio = rechazo?.error.codigo === 'ALTA_VENCIDA'
  // Al salir de un pre-registro en duda se borró lo capturado: aquí ya no hay qué cobrar, y se retoma desde Caja.
  const sinCaptura = !!pre && !borrador
  const paso = !sinCaptura && pasoQueSeCorrige(rechazo)
  const aCaja = () => {
    if (pre && !vencio) void soltar(pre).catch(() => {})
    navegar('/')
  }
  return (
    <>
      {rechazo && (
        <Box sx={{ mb: 3 }}>
          <Typography role="alert" color="error" sx={{ fontWeight: 600 }}>
            {faltan ? rechazoDelCobro(faltan, pre ? HORAS_PRE_REGISTRO : undefined) : rechazoPorCelular(rechazo) ? `El ticket no se guardó. ${TELEFONO_EN_USO}` : vencio ? rechazo.message : `El ticket no se guardó. ${rechazo.error.codigo === 'VALIDACION' ? mensajeDe(rechazo) : rechazo.message}`}
            {sinCaptura && !vencio && ' Para seguir, retoma el pre-registro con su código.'}
          </Typography>
          {paso && <Button variant="outlined" onClick={() => irALoQueFalta(navegar, clave, regresoAlAlta(historial, borrador), paso)} sx={{ mt: 2, minHeight: 44 }}>Volver a {paso}</Button>}
          {sinCaptura && <Button variant="contained" onClick={aCaja} sx={{ mt: 2, minHeight: 44 }}>Volver a Caja</Button>}
        </Box>
      )}
      {!sinCaptura && <CobroPorHacer alMandar={() => setResuelto(null)} />}
    </>
  )
}

// FX-8 y capturas 13 a 15: un ticket es de un solo titular; ya trae sus TAGs que deben con los meses propuestos.
// También cobra el alta (REQ-54): llega del alta guiada o de "Agregar TAG". Lo que trae datos de una persona llega por referencia (`PorCobrar`).
function CobroPorHacer({ alMandar }: { alMandar: () => void }) {
  const alTerminar = useAlTerminar()
  const { id } = useParams()
  const state = useLocation().state as EstadoDelCobro | null
  const clave = useClaveDeAlta()
  const porCobrar = usePorCobrar()
  const ref = state?.ref
  const dato = useMemo(() => leerDelHistorial<PorCobrar>(clave, ref), [clave, ref])
  // Lo de otro usuario u otra privada (o ya cobrado, cancelado o caducado) no está; y una entrada de antes traía los datos en el historial.
  // En los dos casos no se cobra nada, ni como cobro normal: se va a Caja y la entrada se reemplaza.
  const noEsSuyo = (ref !== undefined && !dato) || (state !== null && ['alta', 'anula', 'reanudar'].some((k) => k in state))
  const alta = dato?.alta
  // Spec 043: «Cobrar de nuevo» en el ticket anulado. Va en el historial del navegador: recargar lo conserva. Para no
  // relacionarlos, se cancela: el cobro normal de la ficha no lo trae.
  const sustituye = !alta && typeof state?.sustituye === 'string' ? state.sustituye : null
  // Spec 052: «Anular y cobrar de nuevo» en el ticket vigente, con su motivo. El ticket se
  // anula al confirmar este cobro: hasta entonces la API arma la propuesta y la vista previa como si ya estuviera anulado.
  const anula = !alta && !sustituye && dato?.anula && dato.motivo?.trim() ? { id: dato.anula, motivo: dato.motivo.trim() } : null
  const ligado = sustituye ?? anula?.id ?? null
  const anulado = useTicket(ligado ?? '', ligado !== null)
  // Spec 036: lo que se eligió reanudar en la ficha, con su motivo. Recargar lo conserva. En una pestaña
  // nueva no está y el cobro es el de «Cobrar»: el TAG sale como suspendido y no se cobra.
  const reanudar = alta ? null : leerPorReanudar(dato?.reanudar)
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const config = useConfiguracion()
  // "Agregar TAG" también pide la propuesta: lo vencido del titular (spec 026) y, en una privada por casa, la cuota de su casa (spec
  // 008). El alta de un residente nuevo lee la casa de su unidad.
  const porCasa = esPorCasa(config.data)
  const quien = !reanudar ? '' : 'casa' in reanudar ? 'casa' : reanudar.tagId
  const propuesta = useQuery({
    queryKey: ['propuesta', id, ...(reanudar ? [quien] : []), ...(anula ? [`anula ${anula.id}`] : [])],
    queryFn: () => exigir(api.GET('/api/v1/cobro/propuesta', {
      params: { query: { titularId: id!, ...(!reanudar ? {} : 'casa' in reanudar ? { reanudarCasa: 'true' as const } : { reanudarTagId: reanudar.tagId }), ...(anula ? { anulaTicketId: anula.id } : {}) } },
    })),
    gcTime: 0,
    enabled: !!id && (!alta || !!alta.titularId),
  })
  const unidadAlta = porCasa && alta?.titular?.tipo === 'residente' ? alta.titular.unidadId : undefined
  const unidad = useQuery({
    queryKey: ['unidad', unidadAlta],
    queryFn: () => exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id: unidadAlta! } } })),
    enabled: !!unidadAlta,
  })
  const tarifa = useTarifa()
  // Los atajos dependen del tipo: el del alta ya lo trae; en los demás casos sale de la ficha.
  const idFicha = alta ? (alta.titular ? undefined : alta.titularId) : id
  const ficha = useFicha(idFicha ?? '', !!idFicha)
  const tipo = alta?.titular?.tipo ?? ficha.data?.tipo
  // Con los TAGs ya capturados se espera antes de armar el ticket: así la fecha que escriba la cajera nunca se pisa. Si falla, la escribe
  // ella. `isFetchedAfterMount` y no `isPending`: tras un fallo, releer regresa a `isPending` y desmontaría lo que ya se capturó. En
  // "Cobrar" no se espera: la fecha solo se usa al pulsar "Agregar TAG nuevo"; si aún no llega, la fila sale vacía.
  const acceso = useAccesoPadres(!!reanudar && tipo === 'escolar')
  const sinAcceso = acceso.data?.suspendido === true && !!ficha.data && esPadreDeFamilia(ficha.data)
  const ciclo = useCicloActual(tipo === 'escolar')
  const esperaCiclo = tipo === 'escolar' && !ciclo.isFetchedAfterMount

  // Al volver la red se relee todo. Solo la primera carga puede dejar la pantalla sin formulario (`isLoadingError`): si falla una relectura,
  // lo capturado se queda, con el error arriba y sin poder confirmar.
  const porReleer = propuesta.isFetching || propuesta.isRefetchError || (!!unidadAlta && (unidad.isFetching || unidad.isRefetchError))
  const [pagadoCambio, setPagadoCambio] = useState<{ de: string | undefined; texto: string | null } | null>(null)
  const de = id ?? unidadAlta
  // El primer mes de una casa sin pagos sale de la configuración: se espera la de ahora, no la guardada (el periodo pudo cambiar).
  const esperaConfig = !!unidadAlta && !config.isFetchedAfterMount
  const avisado = pagadoCambio !== null && pagadoCambio.de === de
  const onPagadoCambio = useCallback((e: ErrorDeApi) => {
    setPagadoCambio({ de, texto: e.error.codigo === 'MES_YA_PAGADO' ? OTRA_CAJA : e.message })
    for (const queryKey of [['propuesta'], ['unidad'], ['configuracion']]) void clientes.invalidateQueries({ queryKey })
  }, [clientes, de])
  const [enDuda, setEnDuda] = useState(false)
  const [candado] = useState(crearCandado)
  const [sinSaber, setSinSaber] = useState<{ de: string | undefined; envio: Envio } | null>(null)
  const dudoso = sinSaber?.de === de ? sinSaber?.envio ?? null : null
  const onDudoso = (envio: Envio, dudo: boolean) => setSinSaber((s) => (dudo ? { de, envio } : s?.envio.clave === envio.clave ? null : s))
  // Spec 036 (15 y 16): se relee todo y el ticket se rearma una sola vez, con el foco al inicio y el método por elegir otra vez. Si ya se
  // había reactivado, sigue sin reanudar; si solo cambiaron los meses, conserva la reactivación y su motivo.
  const [actualizando, setActualizando] = useState(false)
  const [vuelta, setVuelta] = useState(0)
  // Si sale del cobro mientras se relee, no se le regresa.
  const montado = useRef(true)
  useEffect(() => { montado.current = true; return () => { montado.current = false } }, [])
  const actualizar = async (e: ErrorDeApi) => {
    setActualizando(true)
    const yaReanudado = e.error.codigo === 'YA_REANUDADO'
    await Promise.all([['titular', id], ['unidad'], ['configuracion'], ...(yaReanudado ? [] : [['propuesta', id]])].map((queryKey) => clientes.invalidateQueries({ queryKey })))
    if (!montado.current) return
    if (yaReanudado) navegar(`/titular/${id}/cobrar`, { replace: true, state: sustituye ? { sustituye } : anula ? { ref: porCobrar({ anula: anula.id, motivo: anula.motivo }) } : null })
    setPagadoCambio({ de, texto: null })
    setVuelta((v) => v + 1)
    setActualizando(false)
  }
  const propuesto = useConservado(propuesta.data, `${id} ${quien}`, enDuda || actualizando)
  const deLaUnidad = useConservado(unidad.data, unidadAlta, enDuda)
  const avisos = (
    <>
      {/* Con un envío del que no se supo, quien cobró pudo ser esta misma caja: no se culpa a otra. */}
      {avisado && !dudoso && pagadoCambio.texto && <Typography role="alert" color="error" sx={{ mb: 3, fontWeight: 600 }}>{pagadoCambio.texto}</Typography>}
      {propuesta.isRefetchError && <Box sx={{ mb: 3 }}><ErrorConReintento error={propuesta.error} onReintentar={() => void propuesta.refetch()} /></Box>}
      {unidad.isRefetchError && <Box sx={{ mb: 3 }}><ErrorConReintento error={unidad.error} onReintentar={() => void unidad.refetch()} /></Box>}
    </>
  )

  // Se espera a saber si hay facturación: la pregunta no puede aparecer a medio cobro.
  const factura = !!tipo && llevaFactura(tipo)
  const facturacion = useFacturacion(factura)
  const [catalogoAlAbrir, setCatalogoAlAbrir] = useState<CatalogoFiscal | null | 'sin saber'>()
  if (noEsSuyo) return <Navigate to="/" replace />
  // Se corrigió después de llegar aquí: lo de antes no se cobra, se regresa a lo corregido.
  if (dato?.corregida || dato?.tagsCorregidos) return <Navigate to={dato.corregida ? '/alta' : `/titular/${id}/agregar-tag`} state={regresoAlAlta(ref, dato.corregida)} replace />
  if (esSinTarifa(tarifa.error)) return <SinPrecios />
  // Spec 042: si paga mensualidad lo dice su tipo y, en un personal especial, la tarifa. Sin saberlo no se arma nada: serían dos tickets distintos.
  const cobraMeses = tipo ? cobraComo(tipo as TipoTitular, tarifa.data?.mensualPersonalEspecial ?? null) : true
  if (cobraMeses === null) return tarifa.isError ? <ErrorConReintento error={tarifa.error} onReintentar={() => void tarifa.refetch()} /> : <Cargando />
  const entrega = !cobraMeses
  if (facturacion.esperando) return <Cargando />
  // Se decide al abrir: si la API empieza a facturar a medio cobro, la pregunta sale en el siguiente.
  if (factura && catalogoAlAbrir === undefined) setCatalogoAlAbrir(facturacion.fallo ? 'sin saber' : facturacion.catalogo)
  const sinSaberFacturacion = factura && catalogoAlAbrir === 'sin saber'
  const catalogo = factura && catalogoAlAbrir !== 'sin saber' ? catalogoAlAbrir ?? null : null
  // Lo pide la cajera, así que aquí la pregunta sí puede aparecer.
  const onSaberFacturacion = sinSaberFacturacion ? () => facturacion.reintentar().then((c) => { if (c) setCatalogoAlAbrir(c); return c !== null }) : null
  if (alta) {
    const conPropuesta = !!alta.titularId
    if (config.isPending || (idFicha && ficha.isPending) || (conPropuesta && propuesta.isPending) || esperaCiclo || esperaConfig || (unidadAlta && (unidad.isPending || tarifa.isPending))) return <Cargando />
    if (config.isLoadingError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
    if (conPropuesta && propuesta.isLoadingError) return <ErrorConReintento error={propuesta.error} onReintentar={() => void propuesta.refetch()} />
    if (unidadAlta && unidad.isLoadingError) return <ErrorConReintento error={unidad.error} onReintentar={() => void unidad.refetch()} />
    const hoy = config.data.periodoEnCurso
    const vigencia = vigenciaDelCiclo(ciclo.data?.ciclo, config.data.hoy)
    const casa = propuesto?.cuotaCasa ? casaDePropuesta(propuesto.cuotaCasa, true)
      : unidadAlta && deLaUnidad ? casaDeUnidad(deLaUnidad, hoy, tarifa.data?.mensualUnidad ?? 0) : undefined
    // En una casa los TAGs del alta son solo el plástico: no llevan mensualidad propia (422 TAG_CUBIERTO_POR_CASA).
    const nuevas: Fila[] = casa || entrega ? [] : alta.tags.map((t, i) => filaNueva({ clave: `alta-${i}`, altaIndice: i, numero: t.numero }, tipo, hoy, vigencia))
    const vencidas = conPropuesta && propuesto && !entrega ? renglonesVencidos(propuesto.renglones, ficha.data?.tags ?? [], hoy).map(filaDe) : []
    // Si al releer cambia lo que debe (o la privada pasó a cobrar por casa), el ticket se rearma; si no, conserva lo capturado.
    const trae = [entrega, casa?.clave, casa?.desdeMes, casa?.meses, ...vencidas.map((f) => `${f.tagId} ${f.desdeMes} ${f.meses}`)].join('|')
    return (
      <>
        {avisos}
        <FormCobro key={trae} titularId={alta.titularId} nombre={alta.nombre} filas={[...vencidas, ...nuevas]} avisos={[]} pendientes={propuesto ? porAutorizar(propuesto) : []} alta={alta} tipo={tipo} ficha={ficha.data} hoy={hoy} vigencia={vigencia} porReleer={porReleer} onPagadoCambio={onPagadoCambio} avisado={avisado} onDuda={setEnDuda} candado={candado} dudoso={dudoso} onDudoso={onDudoso} alMandar={alMandar} alTerminar={alTerminar} casa={casa} entrega={entrega} catalogo={catalogo} onSaberFacturacion={onSaberFacturacion} />
      </>
    )
  }
  if (!id) return <Navigate to="/" replace />
  if (propuesta.isPending || config.isPending || ficha.isPending || (ligado && !anulado.isFetchedAfterMount)) return <Cargando />
  if (ligado && !anulado.data) return <ErrorConReintento error={anulado.error} onReintentar={() => void anulado.refetch()} />
  if (propuesta.isLoadingError) return <ErrorConReintento error={propuesta.error} onReintentar={() => void propuesta.refetch()} />
  if (config.isLoadingError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  const p = propuesto ?? propuesta.data
  const reactiva = p.renglones.some((r) => r.reanuda) || !!p.cuotaCasa?.reanuda
  const hoy = config.data.periodoEnCurso
  const vigencia = vigenciaDelCiclo(ciclo.data?.ciclo, config.data.hoy)
  const t = ligado ? anulado.data! : null
  const partida = t && ficha.data ? puntoDePartida({
    // Spec 052: los TAGs que cancelaría la anulación los dice la propuesta; el ticket todavía no los trae.
    anulado: anula ? { ...t, tagsReutilizables: p.tagsReutilizables ?? [] } : t, propuestas: entrega ? [] : filasDe(p.renglones), avisos: p.avisos, ficha: ficha.data, tipo: ficha.data.tipo, hoy, enCasa: !!p.cuotaCasa, entrega,
    nueva: (clave, numero) => filaNueva({ clave, altaIndice: null, numero }, tipo, hoy, vigencia),
  }) : null
  // Spec 052: todo lo que pagó cuenta a favor (también en línea) y no vence: se usa en este cobro o no se anula.
  const saldo = t && (anula ? { centavos: t.totalCentavos, venceEn: null } : saldoSinDevolver(t))
  const portas = t && partida ? textoDePortaTags(t.folio, partida.portaTags, config.data.portaTagGratis ? partida.filas.filter((f) => f.nuevo).length : 0) : null
  const sustitucion: Sustitucion | undefined = t && partida ? {
    ticketId: t.id, folio: t.folio, saldo: saldo?.centavos ?? 0, venceEn: saldo?.venceEn ?? null, forma: t.metodo === 'efectivo' || t.metodo === 'transferencia' ? t.metodo : null,
    numeros: partida.numeros, notas: [...(portas ? [portas] : []), ...partida.sinRearmar.map(textoSinRearmar)],
    anula: anula ? { motivo: anula.motivo, metodo: t.metodo, pidio: t.anulacionPendiente?.solicitadaPor.nombre ?? null } : null,
  } : undefined
  const casa = p.cuotaCasa ? casaDePropuesta(p.cuotaCasa, !!state?.reponer || !!partida) : undefined
  // Un TAG con la anulación pendiente tampoco se repone: su tarjeta no viene en la propuesta.
  const reponer = p.avisos.some((a) => a.motivo === 'ANULACION_PENDIENTE' && a.tagId === state?.reponer) ? undefined : state?.reponer
  // En una entrega la propuesta no pone filas: si antes pagaba mensualidad, un TAG de esa época puede venir con meses que la pantalla no
  // enseña y la API rechaza. La del TAG que se repone sale de su ficha.
  const repuesto = entrega && reponer ? ficha.data?.tags.find((x) => x.id === reponer) : undefined
  const deSiempre = entrega ? (repuesto ? [filaDeFicha(repuesto, tipo!, hoy)] : []) : filasDe(p.renglones, reponer)
  // La llave es el contenido y no cuándo se leyó: releer lo mismo conserva lo capturado; si cambió lo que se cobra, el ticket se rearma.
  return (
    <>
      {avisos}
      <FormCobro key={`${vuelta} ${ligado ?? ''} ${entrega} ${JSON.stringify(p)}`} titularId={id} nombre={p.nombre} filas={partida?.filas ?? deSiempre} avisos={partida?.avisos ?? p.avisos} reponerInicial={reponer} tipo={tipo} ficha={ficha.data} hoy={hoy} vigencia={vigencia}
        pendientes={porAutorizar(p)} casaPendiente={!!p.casaPorAutorizar} sustitucion={sustitucion} reponiendoInicial={partida?.reponiendo} entrega={entrega} catalogo={catalogo} onSaberFacturacion={onSaberFacturacion} cobradosInicial={partida?.cobrados} porReleer={porReleer} onPagadoCambio={onPagadoCambio} avisado={avisado} onDuda={setEnDuda} candado={candado} dudoso={dudoso} onDudoso={onDudoso} alMandar={alMandar} alTerminar={alTerminar}
        casa={casa && partida?.mesesCasa ? { ...casa, meses: partida.mesesCasa } : casa}
        motivoReanudar={reactiva ? reanudar?.motivo : undefined} sinAcceso={sinAcceso} onActualizar={(e) => void actualizar(e)} actualizando={actualizando} />
    </>
  )
}
