import AccountBalanceIcon from '@mui/icons-material/AccountBalance'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CardGiftcardIcon from '@mui/icons-material/CardGiftcard'
import HomeWorkIcon from '@mui/icons-material/HomeWork'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import { alpha } from '@mui/material/styles'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Fragment, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { EstadoCobranza } from '../../componentes/Indicadores'
import { suspendidoVigente } from '../../lib/estadoCobranza'
import { formatoMoneda } from '../../lib/formato'
import { useBajoMd } from '../../lib/medidas'
import { cobranza, pagoEnLinea } from '../../tema/tokens'
import { claves, pagos, useAPagar } from '../api'
import { EnlaceAvisoPrivacidad, EnlaceEnOtraPestana } from '../aviso-privacidad/EnlaceAvisoPrivacidad'
import { useInicio } from '../inicio/Inicio'
import { Alerta, Encabezado, ErrorDeBloque, Esqueleto, Hueso, Monto, Mono, Subtitulo, Tarjeta, textoSutil } from '../piezas'
import { RUTA_BASE, RUTA_TERMINOS, rutaDelPago } from '../Shell'
import { fechaCorta, mesesDelConcepto, numeroDeTag, type TagResidente } from '../textos'
import { errorDelPagar, renovarLlaveTras, type APagar, type ErrorDelPagar } from './pago'
import { DatosDelComercio } from './piezasPago'
import {
  cambiarOpcion, CARGO_SERVICIO_CENTAVOS, cubre, esPagoDeVarios, lineasDelResumen, ofreceAnualidad, pagosDeLaDivision, seleccionDe, tagsDelPagar,
  TOPE_SPEI_POR_PAGO_CENTAVOS, type LineaResumen, type TagDelPagar,
} from './spei'

// Pagar en línea por SPEI (spec 025, T-8; diseño 025, frames 02 a 06). La API decide montos, meses y la división (`GET a-pagar`, la misma
// cuenta que congela el POST); aquí solo se elige, TAG por TAG, mensualidad o anualidad (D-2), y cada cambio vuelve a pedir la vista
// previa con `?anual=` («Calculando…» mientras llega). md: lo que pagas | «Resumen y pago» (400 px, fija). xs: una columna.

const ID_AYUDA = 'ayuda-pago-privacidad'
const lista = { listStyle: 'none', m: 0, p: 0 } as const
const ROJO = cobranza.suspenderMoroso.bg

/** Una opción del TAG (D-2): tarjeta de 56 px o más con su radio, qué cubre y su monto. */
function Opcion({ valor, marcada, titulo, detalle, centavos }: { valor: 'mensual' | 'anual'; marcada: boolean; titulo: string; detalle: string; centavos: number | null }) {
  return (
    <FormControlLabel
      value={valor}
      control={<Radio sx={{ p: 1 }} />}
      label={
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 2, alignItems: 'center' }}>
          <Box component="strong" sx={{ fontSize: 15 }}>{titulo}</Box>
          <Monto sx={{ gridRow: '1 / span 2', gridColumn: 2, fontSize: 15 }}>{centavos === null ? '…' : formatoMoneda(centavos)}</Monto>
          <Box component="span" sx={{ fontSize: 13, color: 'text.secondary' }}>{detalle}</Box>
        </Box>
      }
      sx={{
        m: 0, minHeight: 56, pr: 3, gap: 1, borderRadius: 1.5, bgcolor: marcada ? 'paper' : 'background.paper',
        border: marcada ? '2px solid' : '1px solid', borderColor: marcada ? 'primary.main' : 'hairline', '& .MuiFormControlLabel-label': { flex: 1, minWidth: 0, py: 1.5 },
      }}
    />
  )
}

function BloqueTag({ t, tag, adelanto, elegida, onCambio }: { t: TagDelPagar; tag?: TagResidente; adelanto: boolean; elegida: 'mensual' | 'anual'; onCambio: (anual: boolean) => void }) {
  const numero = numeroDeTag(t.numero)
  const marca = tag?.vehiculo?.marcaModelo
  const limite = adelanto ? 'adelanto' : t.mensual.fechaLimite ? `a más tardar el ${fechaCorta(t.mensual.fechaLimite)}` : null
  const detalleMensual = [t.mensual.meses, limite].filter(Boolean).join(' · ')
  return (
    <Box sx={{ py: 3, borderTop: 1, borderColor: 'hairline', '&:first-of-type': { borderTop: 0, pt: 1 }, display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Box component="h3" sx={{ m: 0, fontSize: 15 }}>TAG <Mono>{numero}</Mono>{marca ? ` · ${marca}` : ''}</Box>
        <EstadoCobranza estado={t.estadoCobranza} suspendido={suspendidoVigente(tag?.suspendido ?? null)} />
      </Box>
      {t.vencidas && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 3, rowGap: 0.5, bgcolor: alpha(ROJO, 0.06), borderLeft: `3px solid ${ROJO}`, borderRadius: 1, px: 2.5, py: 2, fontSize: 14 }}>
          <strong>Debes {t.vencidas.meses}</strong>
          <Monto sx={{ gridRow: '1 / span 2', gridColumn: 2, alignSelf: 'center' }}>{formatoMoneda(t.vencidas.centavos)}</Monto>
          <Box component="span" sx={{ fontSize: 13, color: 'text.secondary' }}>{t.vencidas.detalle} · va en las dos opciones</Box>
        </Box>
      )}
      {t.anual ? (
        <RadioGroup
          aria-label={`Qué pagas del TAG ${numero}`}
          value={elegida}
          onChange={(_, v) => onCambio(v === 'anual')}
          sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'minmax(0,1fr) minmax(0,1fr)' } }}
        >
          <Opcion valor="mensual" marcada={elegida === 'mensual'} titulo="Mensualidad" detalle={detalleMensual} centavos={t.mensual.centavos} />
          <Opcion valor="anual" marcada={elegida === 'anual'} titulo="Anualidad" detalle={`Cubre ${cubre(t.anual.desde, t.anual.hasta)} · 12 meses`} centavos={t.anual.centavos} />
        </RadioGroup>
      ) : (
        // Q-5: un TAG sin anualidad en línea (titular que no es residente): renglón fijo de mensualidad con su nota.
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 3, rowGap: 0.5, alignItems: 'center' }}>
          <strong>Mensualidad</strong>
          <Monto sx={{ gridRow: '1 / span 2', gridColumn: 2 }}>{t.mensual.centavos === null ? '…' : formatoMoneda(t.mensual.centavos)}</Monto>
          <Box component="span" sx={textoSutil}>{detalleMensual}</Box>
          <Box sx={{ ...textoSutil, gridColumn: '1 / span 2', mt: 1 }}>La anualidad en línea es solo para TAGs de residentes; este se paga mes a mes.</Box>
        </Box>
      )}
    </Box>
  )
}

/**
 * Frames 02 a 04 y 06: un bloque por TAG con su elección. La opción marcada es la de `seleccion` (lo que tocó el residente) aunque la vista
 * previa siga calculando; los montos son los de la API.
 */
function EligeQuePagas({ a, base, tags, seleccion, onCambio }: { a: APagar; base?: APagar; tags: TagResidente[]; seleccion: readonly string[]; onCambio: (tagId: string, anual: boolean) => void }) {
  const bloques = tagsDelPagar(a, base)
  return (
    <Tarjeta titulo="Elige qué pagas de cada TAG" accion={<Box component="span" sx={textoSutil}>{bloques.length} {bloques.length === 1 ? 'TAG' : 'TAGs'}</Box>} etiqueta="Elige qué pagas de cada TAG">
      <Box sx={{ px: 4, pb: 2 }}>
        {bloques.map((t) => (
          <BloqueTag key={t.tagId} t={t} tag={tags.find((x) => x.id === t.tagId)} adelanto={a.variante === 'al_corriente'} elegida={seleccion.includes(t.tagId) ? 'anual' : 'mensual'} onCambio={(anual) => onCambio(t.tagId, anual)} />
        ))}
      </Box>
    </Tarjeta>
  )
}

/** Frame 05: sin anualidad que elegir (privada por casa o TAGs sin `opcionAnual`): lo que pagas, fijo. */
/** El grupo de un renglón fijo: «Debes» o «Lo del mes · a más tardar el 25 dic» (sin fecha límite, «Lo del mes»). */
function tituloDeGrupo(r: APagar['renglones'][number]): string {
  if (r.situacion === 'debe') return 'Debes'
  return r.fechaLimite ? `Lo del mes · a más tardar el ${fechaCorta(r.fechaLimite)}` : 'Lo del mes'
}

function LoQuePagas({ a, tags }: { a: APagar; tags: TagResidente[] }) {
  const porCasa = a.renglones.some((r) => r.tipo === 'cuota_unidad')
  const meses = a.renglones.reduce((n, r) => n + r.meses, 0)
  return (
    <Tarjeta titulo="Lo que pagas" accion={<Box component="span" sx={textoSutil}>{meses} {meses === 1 ? 'mensualidad' : 'mensualidades'}</Box>} etiqueta="Lo que pagas">
      <Box sx={{ px: 4, pb: 4 }}>
        <Box component="ul" sx={lista}>
          {a.renglones.map((r, i) => {
            const grupo = tituloDeGrupo(r)
            const encabezado = grupo !== null && (i === 0 || tituloDeGrupo(a.renglones[i - 1]!) !== grupo)
            const marca = tags.find((t) => t.id === r.tagId)?.vehiculo?.marcaModelo
            return (
              <Fragment key={`${r.tipo}-${r.tagId ?? r.unidad}-${r.desdeMes}`}>
              {encabezado && (
                // Frame 05: el grupo del renglón («Lo del mes · a más tardar el 25 dic» o «Debes»), como en el Pagar de la 020.
                <Box component="li" sx={{ fontSize: 13, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '.04em', pt: 3, pb: 0.5 }}>{grupo}</Box>
              )}
              <Box component="li" sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 3, rowGap: 0.5, py: 2.5, borderBottom: 1, borderColor: 'hairline' }}>
                <span>{r.tipo === 'cuota_unidad' ? <>Cuota de la casa · Casa {r.unidad}</> : <>TAG <Mono>{numeroDeTag(r.numero ?? '')}</Mono>{marca ? ` · ${marca}` : ''}</>}</span>
                <Box component="span" sx={{ ...textoSutil, gridColumn: 1 }}>
                  Mensualidad {mesesDelConcepto(r)}{r.meses > 1 ? ` · ${r.meses} × ${formatoMoneda(r.precioUnitarioCentavos)}` : ''}
                  {r.tagsIncluidos ? ` · ${r.tagsIncluidos} ${r.tagsIncluidos === 1 ? 'TAG incluido' : 'TAGs incluidos'}` : ''}
                </Box>
                <Monto sx={{ gridRow: '1 / span 2', gridColumn: 2, alignSelf: 'center' }}>{formatoMoneda(r.importeCentavos)}</Monto>
              </Box>
              </Fragment>
            )
          })}
        </Box>
        {porCasa && (
          <Box sx={{ display: 'flex', gap: 2.5, alignItems: 'flex-start', bgcolor: 'paper', borderRadius: 1.5, px: 3, py: 2.5, mt: 3, fontSize: 14 }}>
            <HomeWorkIcon aria-hidden="true" sx={{ fontSize: 20, color: 'primary.main', mt: '1px' }} />
            <span><strong>En tu privada la cuota es por casa y se paga mes a mes.</strong> No hay anualidad, ni en línea ni en la caja.</span>
          </Box>
        )}
      </Box>
    </Tarjeta>
  )
}

function Renglon({ l, cargo = false }: { l: LineaResumen; cargo?: boolean }) {
  return (
    <Box component="li" sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 3, py: 1.5, ...(cargo ? { borderTop: '1px dashed', borderTopColor: 'hairline' } : {}) }}>
      <span>{l.concepto}</span>
      <Monto sx={{ gridRow: '1 / span 2', gridColumn: 2, alignSelf: 'center', fontWeight: 600 }}>{formatoMoneda(l.centavos)}</Monto>
      {l.detalle && <Box component="span" sx={textoSutil}>{l.detalle}</Box>}
    </Box>
  )
}

/** El resumen del pago (D-3): lo que pagas, el cargo por servicio (LFPC art. 7 Bis) y el total a transferir. */
export function ResumenDelPago({ lineas, ivaCentavos, cargoCentavos, totalCentavos, calculando = false }: {
  lineas: readonly LineaResumen[]
  ivaCentavos: number
  cargoCentavos: number
  totalCentavos: number
  calculando?: boolean
}) {
  return (
    <Box component="ul" aria-label="Resumen del pago" sx={{ ...lista, fontSize: 15, color: calculando ? 'text.secondary' : 'text.primary' }}>
      {lineas.map((l) => <Renglon key={l.concepto} l={l} />)}
      {ivaCentavos > 0 && <Renglon l={{ concepto: 'IVA', detalle: null, centavos: ivaCentavos }} />}
      <Renglon cargo l={{ concepto: 'Cargo por servicio en línea', detalle: 'IVA incluido · en la caja no se cobra', centavos: cargoCentavos }} />
      <Box component="li" sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 3, borderTop: '2px solid', borderTopColor: 'text.primary', mt: 1, pt: 2.5, fontWeight: 700 }}>
        <span>Total a transferir</span>
        {calculando ? <Box component="span" role="status" sx={{ fontWeight: 600 }}>Calculando…</Box> : <Monto sx={{ fontSize: 24 }}>{formatoMoneda(totalCentavos)}</Monto>}
      </Box>
    </Box>
  )
}

/**
 * D-6 (frame 06): la selección pasa del tope por transferencia; qué lleva cada pago. Cuántos pagos son sale de la API (el número del último
 * de `division`, M6): la web no lo calcula.
 */
function Division({ a, calculando }: { a: APagar; calculando: boolean }) {
  const pagosDe = pagosDeLaDivision(a)
  const suma = pagosDe.reduce((n, p) => n + p.importeCentavos, 0)
  const de = a.division.at(-1)?.numero ?? pagosDe.length
  return (
    <Box sx={{ display: 'grid', gap: 2, color: calculando ? 'text.secondary' : 'text.primary' }}>
      <Box component="p" sx={{ m: 0, fontSize: 14 }}>
        <strong>Tu pago se divide en {de}.</strong> Cada transferencia puede ser de hasta {formatoMoneda(TOPE_SPEI_POR_PAGO_CENTAVOS)} y lleva su cargo de{' '}
        {formatoMoneda(pagosDe[0]?.cargoCentavos ?? CARGO_SERVICIO_CENTAVOS)}. Cuando se aplique el pago {pagosDe[0]?.numero ?? 1}, te damos la referencia del {(pagosDe[0]?.numero ?? 1) + 1}.
        {' '}Los {de} suman <Monto>{formatoMoneda(suma)}</Monto>.
      </Box>
      <Box component="ul" aria-label="Pagos" sx={{ ...lista, display: 'grid', gap: 2 }}>
        {pagosDe.map((p, i) => (
          <Box component="li" key={p.numero} sx={{ border: i === 0 ? '2px solid' : '1px solid', borderColor: i === 0 ? 'primary.main' : 'hairline', borderRadius: 1.5, px: 3, py: 2, display: 'grid', gap: 1 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2 }}>
              <Box component="strong" sx={{ fontSize: 15 }}>
                Pago {p.numero} de {p.de}{' '}
                <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 22, px: 2, borderRadius: 999, fontSize: 12, fontWeight: 700, bgcolor: i === 0 ? pagoEnLinea.enProceso.bg : cobranza.sinPago.bg, color: i === 0 ? pagoEnLinea.enProceso.ink : cobranza.sinPago.ink }}>
                  {i === 0 ? 'Ahora' : 'Después'}
                </Box>
              </Box>
              <Monto sx={{ fontSize: 15 }}>{formatoMoneda(p.importeCentavos)}</Monto>
            </Box>
            <Box component="ul" sx={{ ...lista, fontSize: 13, color: 'text.secondary', display: 'grid', gap: 0.5 }}>
              {p.lineas.map((l) => <li key={l}>{l}</li>)}
            </Box>
            <Box sx={textoSutil}>{formatoMoneda(p.cuotasCentavos)} de cuotas + {formatoMoneda(p.cargoCentavos)} de cargo por servicio en línea</Box>
          </Box>
        ))}
      </Box>
      {calculando && <Box role="status" sx={{ fontSize: 14, fontWeight: 600 }}>Calculando…</Box>}
    </Box>
  )
}

/** «Resumen y pago» (D-3, D-6 y D-16): el resumen o la división, promociones, cómo pagas, la casilla de T&C y «Generar referencia». */
/**
 * `rechazada`: la vista previa de la selección actual falló (p. ej. 422 de la anualidad) y a la vista queda la última que sí calculó. El
 * POST mandaría la selección nueva por un total que nunca se mostró (LFPC 7 Bis), así que no se puede generar la referencia.
 */
function ResumenYPago({ a, seleccion, calculando, rechazada }: { a: APagar; seleccion: readonly string[] | null; calculando: boolean; rechazada: boolean }) {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  // La casilla llega desmarcada y no se recuerda entre intentos (023 Q7).
  const [acepta, setAcepta] = useState(false)
  const [aviso, setAviso] = useState<ErrorDelPagar | null>(null)
  // Candado síncrono contra el doble clic (review de #80, R2) y una `Idempotency-Key` por intención de pago, atada a la selección: la API
  // devuelve el recurso de una llave ya usada sin comparar el cuerpo (AGENTS.md).
  const enVuelo = useRef(false)
  const llave = useRef<{ cuerpo: string; clave: string } | null>(null)
  const cuerpo = JSON.stringify(seleccion)
  const crear = useMutation({
    mutationFn: () => {
      if (llave.current?.cuerpo !== cuerpo) llave.current = { cuerpo, clave: crypto.randomUUID() }
      return pagos.crear(llave.current.clave, seleccion)
    },
    onSettled: (_pago, error) => {
      enVuelo.current = false
      if (renovarLlaveTras(error ?? null)) llave.current = null
    },
    onSuccess: (pago) => {
      setAviso(null)
      void clientes.invalidateQueries({ queryKey: claves.aPagar })
      clientes.setQueryData(claves.pago(pago.id), pago)
      // Con SPEI no se sale a otro sitio: la referencia muestra el monto congelado antes de transferir, y se puede cancelar.
      navegar(rutaDelPago(pago.id))
    },
    onError: (e) => {
      const r = errorDelPagar(e)
      setAviso(r)
      if (r.tipo === 'nada') {
        void clientes.invalidateQueries({ queryKey: claves.aPagar })
        void clientes.invalidateQueries({ queryKey: claves.adeudo })
      }
    },
  })
  const bloqueado = aviso?.tipo === 'bloqueo' || aviso?.tipo === 'nada'
  const numero = a.division[0]?.numero ?? 1

  return (
    <Tarjeta etiqueta="Resumen y pago" sx={{ p: 4, display: 'grid', gap: 2.5, alignContent: 'start' }}>
      <Subtitulo>Resumen y pago</Subtitulo>
      {a.division.length > 1 ? <Division a={a} calculando={calculando} /> : (
        <ResumenDelPago lineas={lineasDelResumen(a)} ivaCentavos={a.ivaCentavos} cargoCentavos={a.cargoServicioCentavos} totalCentavos={a.importeCentavos} calculando={calculando} />
      )}
      {ofreceAnualidad(a) && (
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', bgcolor: 'paper', borderRadius: 1.5, px: 2.5, py: 2, fontSize: 14 }}>
          <CardGiftcardIcon aria-hidden="true" sx={{ fontSize: 18, color: 'primary.main', mt: '2px' }} />
          <Box><strong>Las promociones aplican solo en caja.</strong><Box sx={{ ...textoSutil, display: 'block' }}>En línea, la anualidad cobra los 12 meses.</Box></Box>
        </Box>
      )}
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
        <AccountBalanceIcon aria-hidden="true" sx={{ fontSize: 20, color: 'primary.main', mt: '1px' }} />
        <Box><strong>Pagas por transferencia (SPEI)</strong><Box sx={textoSutil}>Te damos CLABE y referencia, válidas 24 horas.</Box></Box>
      </Box>
      {aviso?.tipo === 'bloqueo' && (
        <Alerta tipo="info" titulo={aviso.titulo}>
          {aviso.texto}
          {aviso.recargar && <Box sx={{ mt: 2 }}><Button variant="outlined" onClick={() => window.location.reload()}>Recargar</Button></Box>}
        </Alerta>
      )}
      {aviso?.tipo === 'nada' && <Alerta tipo="info" titulo={aviso.texto} />}
      {aviso?.tipo === 'error' && <Alerta tipo="error" titulo="No pudimos generar tu referencia.">{aviso.texto}</Alerta>}
      <FormControlLabel
        sx={{ m: 0, alignItems: 'flex-start', gap: 1 }}
        control={<Checkbox checked={acepta} onChange={(e) => setAcepta(e.target.checked)} sx={{ mt: -1 }} slotProps={{ input: { 'aria-describedby': ID_AYUDA } }} />}
        label={
          <Box>
            <Box sx={{ fontWeight: 600 }}>Acepto los <EnlaceEnOtraPestana href={RUTA_TERMINOS}>términos y condiciones</EnlaceEnOtraPestana> del pago en línea</Box>
            {/* Aviso simplificado (patrón de la 023) con la liga al integral. */}
            <Box id={ID_AYUDA} sx={{ fontSize: 13, color: 'text.secondary', borderLeft: 3, borderColor: 'hairline', pl: 2.5, py: 0.5, mt: 1 }}>
              Usamos tus datos para aplicar tu pago. Más en el <EnlaceAvisoPrivacidad />.
            </Box>
          </Box>
        }
      />
      <Button
        variant="contained"
        size="large"
        fullWidth
        disabled={!acepta || bloqueado || calculando || rechazada}
        loading={crear.isPending}
        loadingPosition="start"
        startIcon={<AccountBalanceIcon />}
        onClick={() => {
          if (enVuelo.current) return
          enVuelo.current = true
          crear.mutate()
        }}
        // El texto con «pago N · $X» es largo: alto libre (el tema fija la altura) para que, si se parte en xs, el ícono quede centrado.
        sx={{ minHeight: 48, height: 'auto', py: 1.25, lineHeight: 1.3, whiteSpace: { md: 'nowrap' }, fontSize: esPagoDeVarios(a) ? 14 : undefined }}
      >
        {esPagoDeVarios(a) ? `Generar referencia del pago ${numero} · ${formatoMoneda(a.importeCentavos)}` : 'Generar referencia de pago'}
      </Button>
      <DatosDelComercio />
    </Tarjeta>
  )
}

/** md: lo que pagas | «Resumen y pago» (400 px, fija al hacer scroll). xs: una columna, la tarjeta después de los TAGs. */
function dosColumnas(bajoMd: boolean, izquierda: ReactNode, derecha: ReactNode) {
  if (bajoMd) return <>{izquierda}{derecha}</>
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 400px', gap: 6, alignItems: 'start' }}>
      {izquierda}
      <Box sx={{ position: 'sticky', top: 16 }}>{derecha}</Box>
    </Box>
  )
}

export function Pagar() {
  // `null`: la selección del servidor (la mensualidad, o la de una división pendiente, Q-3 B); al cambiar una opción, la de la web.
  // «Generar otra referencia» (frames 12 y 13) vuelve con lo que se había elegido.
  const estado = useLocation().state as { anual?: unknown } | null
  const [seleccion, setSeleccion] = useState<string[] | null>(() =>
    Array.isArray(estado?.anual) && estado.anual.length > 0 ? estado.anual.filter((x): x is string => typeof x === 'string') : null)
  const aPagar = useAPagar(true, seleccion)
  // Si la API rechaza una selección nueva, se queda a la vista la última que sí calculó (para poder volver a elegir).
  const [ultima, setUltima] = useState<APagar | undefined>(undefined)
  if (aPagar.data && aPagar.data !== ultima) setUltima(aPagar.data)
  const a = aPagar.data ?? (seleccion !== null && aPagar.isError ? ultima : undefined)
  // Un TAG que llega en anualidad no trae su mensualidad: su monto sale de la vista sin anualidad.
  const sinAnual = useAPagar(a ? seleccionDe(a).length > 0 : false, [])
  const inicio = useInicio()
  const bajoMd = useBajoMd()
  const tags = inicio.data?.tags ?? []
  const calculando = aPagar.isPlaceholderData

  const volver = (
    <Box component={Link} to={RUTA_BASE} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, minHeight: 44, color: 'primary.main', fontWeight: 600, textDecoration: 'none', justifySelf: 'start' }}>
      <ArrowBackIcon aria-hidden="true" sx={{ fontSize: 20 }} />Inicio
    </Box>
  )
  const porCasa = a?.renglones.some((r) => r.tipo === 'cuota_unidad') ?? false
  const encabezado = a?.variante === 'al_corriente'
    ? <Encabezado titulo="Adelantar tu pago" apoyo={ofreceAnualidad(a) ? 'Estás al corriente. Si quieres, adelanta el mes o paga el año.' : 'Estás al corriente. Si quieres, adelanta el mes.'} />
    : <Encabezado titulo="Pagar en línea" apoyo={`${porCasa ? 'Revisa lo que pagas.' : 'Elige qué pagas.'} Después te damos los datos para transferir desde tu banco.`} />
  const conMarco = (contenido: ReactNode) => <>{volver}{encabezado}{contenido}</>

  // Una vista guardada con un pago abierto puede ser de antes de cancelarlo o de que venciera: con ella no se decide nada hasta que la API la
  // confirme. Si no, «Generar otra referencia» rebota a la referencia cerrada.
  const porConfirmar = Boolean(aPagar.data?.pagoEnCurso) && aPagar.isFetching
  if (aPagar.isPending || porConfirmar) {
    return conMarco(
      <Esqueleto><Tarjeta><Box sx={{ p: 4, display: 'grid', gap: 2.5 }}><Hueso ancho="40%" /><Hueso ancho="100%" /><Hueso ancho="100%" /><Hueso ancho="60%" /></Box></Tarjeta></Esqueleto>,
    )
  }
  if (!a || (a.pagoEnCurso && aPagar.isError)) {
    // Los 422 de la vista previa son respuestas: nada que pagar, tope («paga en la caja») o el pago en línea no disponible.
    const r = errorDelPagar(aPagar.error)
    if (r.tipo === 'nada') return conMarco(<Tarjeta><Box sx={{ p: 4 }} role="status">{r.texto}</Box></Tarjeta>)
    if (r.tipo === 'bloqueo') return conMarco(<Alerta tipo="info" titulo={r.titulo}>{r.texto}</Alerta>)
    return conMarco(<ErrorDeBloque error={aPagar.error} texto="No pudimos cargar lo que pagas. Revisa tu conexión y reintenta." onReintentar={() => void aPagar.refetch()} />)
  }
  // Un pago abierto (la API devolvería ese mismo pago): sus datos y el botón para cancelarlo están en su página.
  if (a.pagoEnCurso) return <Navigate to={rutaDelPago(a.pagoEnCurso.id)} replace />
  if (a.totalCentavos <= 0) return conMarco(<Tarjeta><Box sx={{ p: 4 }} role="status">No tienes nada que pagar en este momento.</Box></Tarjeta>)

  const cambiar = (tagId: string, anual: boolean) => setSeleccion(cambiarOpcion(seleccion ?? seleccionDe(a), tagId, anual))
  // Una selección que la API rechazó (p. ej. 422 de la anualidad): se queda la última que sí calculó y se dice por qué.
  const rechazo = aPagar.isError ? errorDelPagar(aPagar.error) : null
  const izquierda = ofreceAnualidad(a)
    ? <EligeQuePagas a={a} base={sinAnual.data} tags={tags} seleccion={seleccion ?? seleccionDe(a)} onCambio={cambiar} />
    : <LoQuePagas a={a} tags={tags} />
  return conMarco(
    <>
      {rechazo && <Alerta tipo="info" titulo={rechazo.tipo === 'bloqueo' ? rechazo.titulo : rechazo.texto}>{rechazo.tipo === 'bloqueo' ? rechazo.texto : 'Revisa tu elección y reintenta.'}</Alerta>}
      {dosColumnas(bajoMd, izquierda, <ResumenYPago a={a} seleccion={seleccion} calculando={calculando} rechazada={rechazo !== null} />)}
    </>,
  )
}
