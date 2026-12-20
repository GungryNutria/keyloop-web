import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import InfoIcon from '@mui/icons-material/InfoOutlined'
import LockIcon from '@mui/icons-material/Lock'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatoHora, formatoMoneda } from '../../lib/formato'
import { useBajoMd } from '../../lib/medidas'
import { claves, pagos, useAPagar } from '../api'
import { EnlaceAvisoPrivacidad, EnlaceEnOtraPestana } from '../aviso-privacidad/EnlaceAvisoPrivacidad'
import { useInicio } from '../inicio/Inicio'
import { Alerta, Encabezado, ErrorDeBloque, Esqueleto, Hueso, Monto, Mono, Subtitulo, Tarjeta, textoSutil } from '../piezas'
import { RUTA_BASE, RUTA_REEMBOLSOS, RUTA_TERMINOS, rutaDelPago } from '../Shell'
import { mesesDelConcepto, numeroDeTag, type TagResidente } from '../textos'
import { errorDelPagar, gruposAPagar, renovarLlaveTras, resumenAPagar, siguienteTrasCrear, type APagar, type ErrorDelPagar, type RenglonAPagar } from './pago'
import { DatosDelComercio } from './piezasPago'

// Pagar en línea (spec 020 F2, T-6; diseño 020-f2, frames 02, 03 y 08). Openpay se toca solo con «Ir a pagar». El desglose «Debes» +
// «Por vencer» sale de `GET /residente/pagos/a-pagar` (T-2b: la misma cuenta que congela el POST); si aun así el total congelado no es
// el que se ve, se pide confirmarlo antes de navegar. md: desglose | «Confirma y paga» (400 px, fija). xs: una columna.

/** Navegación a Openpay en la misma pestaña (aparte para poder simularla en las pruebas). */
export const navegador = { abrir: (url: string) => window.location.assign(url), recargar: () => window.location.reload() }

const ID_AYUDA = 'ayuda-pago-privacidad'

function etiquetaDe(c: Pick<RenglonAPagar, 'tipo' | 'tagId' | 'numero' | 'unidad'>, tags: TagResidente[]) {
  if (c.tipo === 'cuota_unidad') return <>Cuota de la casa {c.unidad}</>
  const marca = tags.find((t) => t.id === c.tagId)?.vehiculo?.marcaModelo
  return <>TAG <Mono>{numeroDeTag(c.numero ?? '')}</Mono>{marca ? ` · ${marca}` : ''}</>
}

const fila = { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 3, rowGap: 0.5, py: 2.5, borderBottom: 1, borderColor: 'hairline' } as const
const lista = { listStyle: 'none', m: 0, p: 0 } as const
const tituloDeGrupo = { m: 0, pt: 3, pb: 0.5, fontSize: 13, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: 'text.secondary' } as const

function LoQuePagas({ aPagar, tags }: { aPagar: APagar; tags: TagResidente[] }) {
  return (
    <Tarjeta titulo="Lo que pagas" accion={<Box component="span" sx={textoSutil}>{resumenAPagar(aPagar.renglones)}</Box>} etiqueta="Lo que pagas">
      <Box sx={{ px: 4, pb: 4 }}>
        {gruposAPagar(aPagar.renglones).map((g) => (
          <Box key={g.situacion}>
            <Box component="h3" sx={tituloDeGrupo}>{g.titulo}</Box>
            <Box component="ul" aria-label={g.titulo} sx={lista}>
              {g.renglones.map((c) => (
                <Box component="li" key={`${c.tipo}-${c.tagId ?? c.unidad}-${c.desdeMes}`} sx={fila}>
                  <span>{etiquetaDe(c, tags)}</span>
                  <Box component="span" sx={{ ...textoSutil, gridColumn: 1 }}>
                    Mensualidad {mesesDelConcepto(c)}{c.meses > 1 ? ` · ${c.meses} × ${formatoMoneda(c.precioUnitarioCentavos)}` : ''}
                  </Box>
                  <Monto sx={{ gridRow: '1 / span 2', gridColumn: 2, alignSelf: 'center', textAlign: 'right' }}>{formatoMoneda(c.importeCentavos)}</Monto>
                </Box>
              ))}
            </Box>
          </Box>
        ))}
        <Box component="ul" sx={lista}>
          {aPagar.ivaCentavos > 0 && (
            <Box component="li" sx={fila}>
              <span>IVA</span>
              <Monto sx={{ gridColumn: 2, textAlign: 'right' }}>{formatoMoneda(aPagar.ivaCentavos)}</Monto>
            </Box>
          )}
          <Box component="li" sx={{ ...fila, borderBottom: 0, borderTop: '2px solid', borderTopColor: 'text.primary', fontWeight: 700 }}>
            <span>Total a pagar</span>
            <Monto sx={{ gridColumn: 2, textAlign: 'right' }}>{formatoMoneda(aPagar.totalCentavos)}</Monto>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', borderTop: 1, borderColor: 'hairline', pt: 3, fontSize: 14 }}>
          <InfoIcon aria-hidden="true" sx={{ fontSize: 20, color: 'text.secondary' }} />
          <span>Aquí pagas lo que debes y lo del mes. <strong>Anualidades y pagos parciales, en la caja.</strong></span>
        </Box>
      </Box>
    </Tarjeta>
  )
}

/** `enCurso`: el POST devolverá el pago abierto del titular (`pagoEnCurso`), con su total congelado: «Continuar con tu pago de $X». */
function ConfirmaYPaga({ totalCentavos, enCurso = false }: { totalCentavos: number; enCurso?: boolean }) {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  // La casilla llega desmarcada y no se recuerda entre intentos (023 Q7).
  const [acepta, setAcepta] = useState(false)
  const [aviso, setAviso] = useState<ErrorDelPagar | null>(null)
  // El total que cobra la API cuando no es el que se mostraba: hay que confirmarlo (otra vez «Ir a pagar»).
  const [totalNuevo, setTotalNuevo] = useState<number | null>(null)
  const [abriendo, setAbriendo] = useState(false)
  const total = totalNuevo ?? totalCentavos
  // R2 (review de #80): candado síncrono contra el doble clic (TanStack v5 publica `isPending` en un `setTimeout(0)`, así que un segundo
  // clic en el mismo tick todavía ve el botón habilitado) y una `Idempotency-Key` por intención de pago (`renovarLlaveTras`).
  const enVuelo = useRef(false)
  const llave = useRef<string | null>(null)

  // R4: al volver con «Atrás» desde Openpay, el navegador puede restaurar esta página del bfcache con «Abriendo Openpay…» puesto.
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => {
      if (e.persisted) setAbriendo(false)
    }
    window.addEventListener('pageshow', alVolver)
    return () => window.removeEventListener('pageshow', alVolver)
  }, [])

  const crear = useMutation({
    // La API devuelve el pago abierto del titular si ya hay uno, así que ni una llave nueva crea otro cargo.
    mutationFn: () => pagos.crear((llave.current ??= crypto.randomUUID())),
    onSettled: (_pago, error) => {
      enVuelo.current = false
      if (renovarLlaveTras(error ?? null)) llave.current = null
    },
    onSuccess: (pago) => {
      setAviso(null)
      const s = siguienteTrasCrear(pago, total)
      if (s.a === 'reconfirmar') {
        setTotalNuevo(s.totalCentavos)
        // El desglose se relee para que diga lo mismo que el total nuevo.
        void clientes.invalidateQueries({ queryKey: claves.aPagar })
      } else if (s.a === 'openpay') {
        setAbriendo(true)
        navegador.abrir(s.url)
      } else {
        navegar(rutaDelPago(s.id))
      }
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

  return (
    <Tarjeta etiqueta="Confirma y paga" sx={{ p: 4, display: 'grid', gap: 3, alignContent: 'start' }}>
      <Subtitulo>Confirma y paga</Subtitulo>
      {aviso?.tipo === 'bloqueo' && (
        <Alerta tipo="info" titulo={aviso.titulo}>
          {aviso.texto}
          {aviso.recargar && <Box sx={{ mt: 2 }}><Button variant="outlined" onClick={() => navegador.recargar()}>Recargar</Button></Box>}
        </Alerta>
      )}
      {aviso?.tipo === 'nada' && <Alerta tipo="info" titulo={aviso.texto} />}
      {aviso?.tipo === 'error' && <Alerta tipo="error" titulo="No pudimos iniciar tu pago.">{aviso.texto}</Alerta>}
      {totalNuevo !== null && (
        <Alerta tipo="info" titulo={`El total a pagar es ${formatoMoneda(totalNuevo)}.`}>
          Cambió mientras revisabas (por ejemplo, un pago en la caja). Revisa lo que pagas y, si estás de acuerdo, toca «Ir a pagar».
        </Alerta>
      )}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', bgcolor: 'paper', borderRadius: 1.5, px: 3, py: 2.5 }}>
        <span>Total</span>
        <Monto sx={{ fontSize: 26 }}>{formatoMoneda(total)}</Monto>
      </Box>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
        <LockIcon aria-hidden="true" sx={{ fontSize: 20, color: 'primary.main', mt: '1px' }} />
        <Box>
          <Box component="strong" sx={{ display: 'block' }}>Pagas en Openpay</Box>
          <Box sx={{ ...textoSutil, fontSize: 14 }}>Te llevamos a la página de pago de Openpay. Ahí escribes tu tarjeta; InnovAccess no la ve ni la guarda.</Box>
        </Box>
      </Box>
      <Box sx={{ ...textoSutil, fontSize: 14, display: 'grid', gap: 1 }}>
        <span>Sin comisión: la absorbe InnovAccess.</span>
        <span>Un solo cargo. Sin cargos recurrentes ni domiciliación.</span>
        <span>Si al confirmarse tu pago ya no aplica (por ejemplo, lo pagaste en la caja), te lo devolvemos completo a la misma tarjeta.</span>
      </Box>
      <FormControlLabel
        sx={{ m: 0, alignItems: 'flex-start', gap: 1 }}
        control={<Checkbox checked={acepta} onChange={(e) => setAcepta(e.target.checked)} sx={{ mt: -1 }} slotProps={{ input: { 'aria-describedby': ID_AYUDA } }} />}
        label={
          <Box>
            <Box sx={{ fontWeight: 600 }}>
              Acepto los <EnlaceEnOtraPestana href={RUTA_TERMINOS}>términos y condiciones</EnlaceEnOtraPestana> y la{' '}
              <EnlaceEnOtraPestana href={RUTA_REEMBOLSOS}>política de reembolsos</EnlaceEnOtraPestana> del pago en línea
            </Box>
            {/* Aviso simplificado (patrón de la 023) con la liga al integral. */}
            <Box id={ID_AYUDA} sx={{ fontSize: 13, color: 'text.secondary', borderLeft: 3, borderColor: 'hairline', pl: 2.5, py: 0.5, mt: 1.5 }}>
              Para procesar el pago, aplicarlo y, si hace falta, devolverlo, InnovAccess usa tu nombre, tu correo, la IP de tu dispositivo y los datos del pago. Más en el <EnlaceAvisoPrivacidad />.
            </Box>
          </Box>
        }
      />
      <Button
        variant="contained"
        size="large"
        fullWidth
        disabled={!acepta || bloqueado || abriendo}
        loading={crear.isPending || abriendo}
        loadingPosition="end"
        endIcon={<OpenInNewIcon />}
        onClick={() => {
          if (enVuelo.current) return
          enVuelo.current = true
          crear.mutate()
        }}
        sx={{ minHeight: 48 }}
      >
        {abriendo ? 'Abriendo Openpay…' : `${enCurso && totalNuevo === null ? 'Continuar con tu pago de' : 'Ir a pagar'} ${formatoMoneda(total)}`}
      </Button>
      <DatosDelComercio />
    </Tarjeta>
  )
}

/** md: desglose | «Confirma y paga» (400 px, fija al hacer scroll). xs: una columna, la tarjeta después del desglose. */
function dosColumnas(bajoMd: boolean, izquierda: ReactNode, confirma: ReactNode) {
  if (bajoMd) return <>{izquierda}{confirma}</>
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 400px', gap: 6, alignItems: 'start' }}>
      {izquierda}
      <Box sx={{ position: 'sticky', top: 16 }}>{confirma}</Box>
    </Box>
  )
}

/**
 * T-2b (review de keyloop-api#93): el titular ya tiene un pago abierto vigente; el POST devuelve ESE pago con su total congelado (aunque
 * la caja haya cobrado después), así que no hay desglose nuevo que mostrar. La confirmación del total sigue como defensa.
 */
function PagoEnCurso({ pago }: { pago: NonNullable<APagar['pagoEnCurso']> }) {
  return (
    <Tarjeta etiqueta="Pago en curso">
      <Box sx={{ p: 4, display: 'grid', gap: 2 }}>
        <Subtitulo>Tienes un pago en curso de <Monto>{formatoMoneda(pago.totalCentavos)}</Monto> (vence {formatoHora(pago.expiraEn)})</Subtitulo>
        <Box component="p" sx={{ m: 0 }}>
          Todavía no se confirma. Si lo continúas, te llevamos a Openpay con ese mismo pago: no se cobra dos veces.
        </Box>
        <Box component={Link} to={rutaDelPago(pago.id)} sx={{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', minHeight: 44, color: 'primary.main', fontWeight: 600 }}>
          Ver estado del pago
        </Box>
      </Box>
    </Tarjeta>
  )
}

export function Pagar() {
  const aPagar = useAPagar()
  const inicio = useInicio()
  const bajoMd = useBajoMd()

  const volver = (
    <Box component={Link} to={RUTA_BASE} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, minHeight: 44, color: 'primary.main', fontWeight: 600, textDecoration: 'none', justifySelf: 'start' }}>
      <ArrowBackIcon aria-hidden="true" sx={{ fontSize: 20 }} />Inicio
    </Box>
  )
  const encabezado = <Encabezado titulo="Pagar en línea" apoyo="Revisa lo que pagas. Después te llevamos a Openpay para pagar con tarjeta." />
  const conMarco = (contenido: ReactNode) => <>{volver}{encabezado}{contenido}</>

  if (aPagar.isPending) {
    return conMarco(
      <Esqueleto><Tarjeta><Box sx={{ p: 4, display: 'grid', gap: 2.5 }}><Hueso ancho="40%" /><Hueso ancho="100%" /><Hueso ancho="100%" /><Hueso ancho="60%" /></Box></Tarjeta></Esqueleto>,
    )
  }
  if (aPagar.isError) {
    // Los 422 de la vista previa son respuestas: nada que pagar, tope («paga en la caja») o sin pago en línea en la privada.
    const r = errorDelPagar(aPagar.error)
    if (r.tipo === 'nada') return conMarco(<Tarjeta><Box sx={{ p: 4 }} role="status">{r.texto}</Box></Tarjeta>)
    if (r.tipo === 'bloqueo') return conMarco(<Alerta tipo="info" titulo={r.titulo}>{r.texto}</Alerta>)
    return conMarco(<ErrorDeBloque error={aPagar.error} texto="No pudimos cargar lo que pagas. Revisa tu conexión y reintenta." onReintentar={() => void aPagar.refetch()} />)
  }
  const a = aPagar.data
  const tags = inicio.data?.tags ?? []
  if (a.pagoEnCurso) {
    const p = a.pagoEnCurso
    return conMarco(dosColumnas(bajoMd, <PagoEnCurso pago={p} />, <ConfirmaYPaga totalCentavos={p.totalCentavos} enCurso />))
  }
  if (a.totalCentavos <= 0) return conMarco(<Tarjeta><Box sx={{ p: 4 }} role="status">No tienes nada que pagar en este momento.</Box></Tarjeta>)
  return conMarco(dosColumnas(bajoMd, <LoQuePagas aPagar={a} tags={tags} />, <ConfirmaYPaga totalCentavos={a.totalCentavos} />))
}
