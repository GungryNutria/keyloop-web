import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import InfoIcon from '@mui/icons-material/InfoOutlined'
import LockIcon from '@mui/icons-material/Lock'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatoMoneda } from '../../lib/formato'
import { useBajoMd } from '../../lib/medidas'
import { claves, pagos } from '../api'
import { EnlaceAvisoPrivacidad, EnlaceEnOtraPestana } from '../aviso-privacidad/EnlaceAvisoPrivacidad'
import { useAdeudo, useInicio } from '../inicio/Inicio'
import { type Adeudo } from '../inicio/piezasInicio'
import { Alerta, Encabezado, ErrorDeBloque, Esqueleto, Hueso, Monto, Mono, Subtitulo, Tarjeta, textoSutil } from '../piezas'
import { RUTA_BASE, RUTA_REEMBOLSOS, RUTA_TERMINOS, rutaDelPago } from '../Shell'
import { mesesDelConcepto, numeroDeTag, type ConceptoAdeudo, type TagResidente } from '../textos'
import { errorDelPagar, siguienteTrasCrear, type ErrorDelPagar } from './pago'
import { DatosDelComercio } from './piezasPago'

// Pagar en línea (spec 020 F2, T-6; diseño 020-f2, frames 02, 03 y 08). La API y Openpay se tocan solo con «Ir a pagar». El desglose sale
// de `GET /residente/adeudo` (la API aún no expone la vista previa de `borradorAPagar`); el total que cobra la API manda: si no es el que
// se ve, se pide confirmarlo antes de navegar. md: desglose | «Confirma y paga» (400 px, fija). xs: una columna.

/** Navegación a Openpay en la misma pestaña (aparte para poder simularla en las pruebas). */
export const navegador = { abrir: (url: string) => window.location.assign(url) }

const ID_AYUDA = 'ayuda-pago-privacidad'

function etiquetaDe(c: ConceptoAdeudo, tags: TagResidente[]) {
  if (c.tipo === 'cuota_unidad') return <>Cuota de la casa {c.unidad}</>
  const marca = tags.find((t) => t.id === c.tagId)?.vehiculo?.marcaModelo
  return <>TAG <Mono>{numeroDeTag(c.numero ?? '')}</Mono>{marca ? ` · ${marca}` : ''}</>
}

function resumen(a: Adeudo): string {
  const meses = a.conceptos.reduce((s, c) => s + c.meses, 0)
  const tags = a.conceptos.filter((c) => c.tipo === 'mensual').length
  const partes = [`${meses} ${meses === 1 ? 'mensualidad' : 'mensualidades'}`, tags > 0 ? `${tags} ${tags === 1 ? 'TAG' : 'TAGs'}` : null]
  return partes.filter(Boolean).join(' · ')
}

const fila = { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 3, rowGap: 0.5, py: 2.5, borderBottom: 1, borderColor: 'hairline' } as const

function LoQuePagas({ adeudo, tags }: { adeudo: Adeudo; tags: TagResidente[] }) {
  return (
    <Tarjeta titulo="Lo que pagas" accion={<Box component="span" sx={textoSutil}>{resumen(adeudo)}</Box>} etiqueta="Lo que pagas">
      <Box sx={{ px: 4, pb: 4 }}>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {adeudo.conceptos.map((c) => (
            <Box component="li" key={`${c.tipo}-${c.tagId ?? c.unidad}`} sx={fila}>
              <span>{etiquetaDe(c, tags)}</span>
              <Box component="span" sx={{ ...textoSutil, gridColumn: 1 }}>
                Mensualidad {mesesDelConcepto(c)}{c.meses > 1 ? ` · ${c.meses} × ${formatoMoneda(c.precioUnitarioCentavos)}` : ''}
              </Box>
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
            <span>Total a pagar</span>
            <Monto sx={{ gridColumn: 2, textAlign: 'right' }}>{formatoMoneda(adeudo.totalCentavos)}</Monto>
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

function ConfirmaYPaga({ totalCentavos }: { totalCentavos: number }) {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  // La casilla llega desmarcada y no se recuerda entre intentos (023 Q7).
  const [acepta, setAcepta] = useState(false)
  const [aviso, setAviso] = useState<ErrorDelPagar | null>(null)
  // El total que cobra la API cuando no es el que se mostraba: hay que confirmarlo (otra vez «Ir a pagar»).
  const [totalNuevo, setTotalNuevo] = useState<number | null>(null)
  const [abriendo, setAbriendo] = useState(false)
  const total = totalNuevo ?? totalCentavos

  const crear = useMutation({
    // Una llave por intento: la API devuelve el pago abierto del titular si ya hay uno, así que un segundo clic no crea otro cargo.
    mutationFn: () => pagos.crear(crypto.randomUUID()),
    onSuccess: (pago) => {
      setAviso(null)
      const s = siguienteTrasCrear(pago, total)
      if (s.a === 'reconfirmar') {
        setTotalNuevo(s.totalCentavos)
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
      if (r.tipo === 'nada') void clientes.invalidateQueries({ queryKey: claves.adeudo })
    },
  })
  const bloqueado = aviso?.tipo === 'bloqueo' || aviso?.tipo === 'nada'

  return (
    <Tarjeta etiqueta="Confirma y paga" sx={{ p: 4, display: 'grid', gap: 3, alignContent: 'start' }}>
      <Subtitulo>Confirma y paga</Subtitulo>
      {aviso?.tipo === 'bloqueo' && <Alerta tipo="info" titulo={aviso.titulo}>{aviso.texto}</Alerta>}
      {aviso?.tipo === 'nada' && <Alerta tipo="info" titulo={aviso.texto} />}
      {aviso?.tipo === 'error' && <Alerta tipo="error" titulo="No pudimos iniciar tu pago.">{aviso.texto}</Alerta>}
      {totalNuevo !== null && (
        <Alerta tipo="info" titulo={`El total a pagar es ${formatoMoneda(totalNuevo)}.`}>
          Incluye lo que vence este periodo, igual que en la caja. Si estás de acuerdo, toca «Ir a pagar».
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
        onClick={() => crear.mutate()}
        sx={{ minHeight: 48 }}
      >
        {abriendo ? 'Abriendo Openpay…' : `Ir a pagar ${formatoMoneda(total)}`}
      </Button>
      <DatosDelComercio />
    </Tarjeta>
  )
}

export function Pagar() {
  const adeudo = useAdeudo()
  const inicio = useInicio()
  const bajoMd = useBajoMd()

  const volver = (
    <Box component={Link} to={RUTA_BASE} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, minHeight: 44, color: 'primary.main', fontWeight: 600, textDecoration: 'none', justifySelf: 'start' }}>
      <ArrowBackIcon aria-hidden="true" sx={{ fontSize: 20 }} />Inicio
    </Box>
  )
  const encabezado = <Encabezado titulo="Pagar en línea" apoyo="Revisa lo que pagas. Después te llevamos a Openpay para pagar con tarjeta." />

  if (adeudo.isPending) {
    return (
      <>
        {volver}
        {encabezado}
        <Esqueleto><Tarjeta><Box sx={{ p: 4, display: 'grid', gap: 2.5 }}><Hueso ancho="40%" /><Hueso ancho="100%" /><Hueso ancho="100%" /><Hueso ancho="60%" /></Box></Tarjeta></Esqueleto>
      </>
    )
  }
  if (adeudo.isError) {
    return (
      <>
        {volver}
        {encabezado}
        <ErrorDeBloque error={adeudo.error} texto="No pudimos cargar lo que debes. Revisa tu conexión y reintenta." onReintentar={() => void adeudo.refetch()} />
      </>
    )
  }
  const a = adeudo.data
  if (a.totalCentavos <= 0) {
    return (
      <>
        {volver}
        {encabezado}
        <Tarjeta><Box sx={{ p: 4 }} role="status">No tienes nada que pagar en este momento.</Box></Tarjeta>
      </>
    )
  }
  const tags = inicio.data?.tags ?? []
  const confirma = <ConfirmaYPaga totalCentavos={a.totalCentavos} />
  return (
    <>
      {volver}
      {encabezado}
      {bajoMd ? (
        <>
          <LoQuePagas adeudo={a} tags={tags} />
          {confirma}
        </>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 400px', gap: 6, alignItems: 'start' }}>
          <LoQuePagas adeudo={a} tags={tags} />
          <Box sx={{ position: 'sticky', top: 16 }}>{confirma}</Box>
        </Box>
      )}
    </>
  )
}
