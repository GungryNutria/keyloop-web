import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { Tecla } from '../../componentes/Tecla'
import { formatoFecha, formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import { textoDeReembolsosDelDia } from '../../lib/suspension'
import {
  diferenciaDe, errorAlCerrar, esperadoDe, LARGO_OBSERVACIONES, MSG_RETIRO, origenDelSaldo, saldoAContinuarDe, textoDeDiaSinCerrar,
  textoDeGastosDelCierre, textoDeTickets, validarCierre, cifrasQueCambiaron, type CampoCierre, type CierreDia, type CifraDelFlujo,
  type ErroresCierre,
} from './cierre'
import { ConfirmarCierre } from './ConfirmarCierre'
import { useCerrarDia } from './datos'
import { Cuadra, MONO } from './Etiquetas'
import { Flujo, type FilaDelFlujo } from './Flujo'

const ORDEN: CampoCierre[] = ['saldoInicial', 'contado', 'retiro', 'observaciones']
const ID: Record<CampoCierre, string> = { saldoInicial: 'cierre-saldo-inicial', contado: 'cierre-contado', retiro: 'cierre-retiro', observaciones: 'cierre-observaciones' }

const nota = { border: 1, borderColor: 'text.primary', borderRadius: 1, px: 2, py: 1.5, mb: 3 } as const

/** D-2, UX-D8: el arrastre con días sin cerrar, desglosado (abierto: se ve sin pedirlo). */
function ComoSeCalculo({ d }: { d: CierreDia }) {
  const s = d.saldoInicial!
  return (
    <Box component="details" open sx={{ mt: 1, '& summary': { cursor: 'pointer', color: 'primary.main', fontWeight: 600, py: 0.5 } }}>
      <summary>Cómo se calculó</summary>
      <Box component="table" sx={{ width: 1, borderCollapse: 'collapse', mt: 1, fontSize: 13, color: 'text.secondary', '& td': { py: 1, borderBottom: 1, borderColor: 'hairline' }, '& td:first-of-type': { pr: 2 } }}>
        <tbody>
          <tr>
            <td>Cierre del {formatoFechaConDia(s.desdeCierre!)}</td>
            <Box component="td" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{formatoMoneda(s.centavos - s.diasSinCerrar.reduce((t, x) => t + x.netoCentavos, 0))}</Box>
          </tr>
          {s.diasSinCerrar.map((x) => (
            <tr key={x.fecha}>
              <td>{textoDeDiaSinCerrar(x)}</td>
              <Box component="td" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{x.netoCentavos >= 0 ? '+' : ''}{formatoMoneda(x.netoCentavos)}</Box>
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
  )
}

/** Las filas del flujo de un día sin cierre propio (abierto o fuera de orden). */
export function filasDelFlujo(d: CierreDia, saldoCapturado: number | null): FilaDelFlujo[] {
  const origen = origenDelSaldo(d)
  const conDias = !!d.saldoInicial?.diasSinCerrar.length
  return [
    {
      clave: 'saldoInicial', concepto: 'Saldo inicial', monto: d.requiereSaldoInicial ? saldoCapturado ?? 0 : d.saldoInicial?.centavos ?? null,
      sub: origen ?? undefined, detalle: conDias ? <ComoSeCalculo d={d} /> : undefined,
    },
    { clave: 'efectivo', operador: '+', concepto: 'Efectivo cobrado', sub: textoDeTickets(d.ticketsEfectivo), monto: d.efectivoCobradoCentavos },
    { clave: 'gastos', operador: '−', concepto: 'Gastos en efectivo', sub: textoDeGastosDelCierre(d.gastosRegistrados, d.gastosCancelados), monto: d.gastosEfectivoCentavos },
    // Spec 019 (UX-7): siempre visible, también con $0.00; solo el efectivo resta (la transferencia no sale de la caja).
    {
      clave: 'reembolsos', operador: '−', concepto: 'Reembolsos en efectivo', monto: d.reembolsosEfectivoCentavos,
      sub: textoDeReembolsosDelDia(d.reembolsos.filter((r) => r.metodo === 'efectivo').map((r) => r.concepto)),
    },
    { clave: 'esperado', operador: '=', concepto: 'Esperado en caja', monto: esperadoDe(d, saldoCapturado) },
  ]
}

function Diferencia({ contado, esperado }: { contado: number | null; esperado: number | null }) {
  const dif = diferenciaDe(contado, esperado)
  if (dif.tipo === 'vacia') return <Typography sx={{ color: 'text.secondary' }}>Escribe lo contado.</Typography>
  if (dif.tipo === 'cuadra') return <Cuadra />
  return <Typography sx={{ ...MONO, fontWeight: 700 }}>{dif.texto}</Typography>
}

/**
 * Captura del cierre de un día abierto (frames 06, 10, 11 y 12): contado, retiro y observaciones, con la vista previa de la
 * diferencia y del saldo a continuar; "Revisar cierre" valida y abre la confirmación (07). `rol` decide el primer cierre: solo un
 * administrador captura el saldo inicial (R-3).
 */
export function CapturaDelCierre({ d, privada, privadaId, admin, onRefrescar, onCerrado }: {
  d: CierreDia
  privada: string
  privadaId: string | undefined
  admin: boolean
  onRefrescar: () => Promise<CierreDia | undefined>
  /** Después de cerrar: el foco va al h2 del panel. */
  onCerrado: () => void
}) {
  const avisar = useAviso()
  const cerrarDia = useCerrarDia(privadaId)
  const [saldoInicial, setSaldoInicial] = useState<number | null>(null)
  const [contado, setContado] = useState<number | null>(null)
  const [retiro, setRetiro] = useState<number | null>(null)
  const [observaciones, setObservaciones] = useState('')
  const [errores, setErrores] = useState<ErroresCierre>({})
  const [revisando, setRevisando] = useState<CierreDia | null>(null)
  const [errorDialogo, setErrorDialogo] = useState<string | null>(null)
  const [cambio, setCambio] = useState<{ mensaje: string; cifras: CifraDelFlujo[] } | null>(null)

  const primerCierre = d.requiereSaldoInicial
  // El supervisor no hace el primer cierre (R-3, D-14: 403 con `rolRequerido`): ve la nota y el flujo, sin captura.
  const sinCaptura = primerCierre && !admin
  const esperado = esperadoDe(d, saldoInicial)
  const saldo = esperado === null ? null : saldoAContinuarDe({ esperado, contado, retiro })
  const bloqueo = d.ajustePendiente
  const retiroExcede = retiro !== null && contado !== null && retiro > contado

  const editar = (campo: CampoCierre) => {
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }))
  }
  const marcar = (e: ErroresCierre) => {
    setErrores(e)
    const primero = ORDEN.find((c) => e[c])
    if (primero) document.getElementById(ID[primero])?.focus()
  }

  const revisar = (ev?: FormEvent) => {
    ev?.preventDefault()
    if (bloqueo || sinCaptura) return
    const e = validarCierre({ requiereSaldoInicial: primerCierre, saldoInicial, contado, retiro, observaciones, esperado })
    if (Object.keys(e).length) return marcar(e)
    setErrores({})
    setErrorDialogo(null)
    setRevisando(d)
  }

  // D-11: con la confirmación abierta, lo que se ve y lo que se manda sale de lo congelado al pulsar "Revisar cierre", no de las
  // cifras en vivo (un refresco al volver el foco las cambiaría sin aviso y el 409 `CIFRAS_CAMBIARON` nunca saltaría).
  const esperadoRevisado = revisando ? esperadoDe(revisando, saldoInicial) : null
  const saldoRevisado = esperadoRevisado === null ? null : saldoAContinuarDe({ esperado: esperadoRevisado, contado, retiro })

  const confirmar = async () => {
    if (!revisando || esperadoRevisado === null || contado === null) return
    const obs = observaciones.trim()
    try {
      const r = await cerrarDia.mutateAsync({
        fecha: revisando.fecha, esperadoCentavos: esperadoRevisado, contadoCentavos: contado, retiroBancoCentavos: retiro ?? 0,
        ...(obs ? { observaciones: obs } : {}), ...(primerCierre ? { saldoInicialCentavos: saldoInicial ?? 0 } : {}),
      })
      avisar(`Día ${formatoFecha(d.fecha)} cerrado. Saldo a continuar: ${formatoMoneda(r.cierre?.saldoAContinuarCentavos ?? saldoRevisado ?? 0)}.`)
      onCerrado()
    } catch (err) {
      const r = errorAlCerrar(err)
      if (r.tipo === 'diaCerrado') {
        setRevisando(null)
        avisar('Este día ya quedó cerrado.')
        await onRefrescar()
      } else if (r.tipo === 'cifras') {
        // D-11: entró un movimiento entre la vista y el clic. Se refresca y se resalta lo que cambió antes de volver a revisar.
        const antes = revisando
        setRevisando(null)
        const nuevo = await onRefrescar()
        setCambio({ mensaje: r.mensaje, cifras: nuevo ? cifrasQueCambiaron(antes, nuevo, saldoInicial) : [] })
      } else if (r.tipo === 'campos') {
        setRevisando(null)
        marcar(r.errores)
      } else {
        setErrorDialogo(r.mensaje)
        if (r.tipo === 'refrescar') void onRefrescar()
      }
    }
  }

  // Enter en cualquier campo equivale a "Revisar cierre" (también en Observaciones; Mayús+Enter da salto de línea).
  const enterEnObservaciones = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); revisar() }
  }

  const filas = filasDelFlujo(d, saldoInicial)

  return (
    <>
      {primerCierre && (
        <Box role="note" sx={nota}>
          {admin
            ? <Typography><b>Primer cierre de {privada}.</b> No hay un cierre anterior del que arrastrar el saldo: captura una sola vez el efectivo con el que arrancó la caja.</Typography>
            : <Typography><b>Primer cierre de {privada}:</b> lo hace un administrador, porque hay que capturar el saldo inicial.</Typography>}
        </Box>
      )}
      {cambio && (
        <Box role="alert" sx={{ ...nota, borderColor: 'error.main' }}>
          <Typography sx={{ fontWeight: 700 }}>{cambio.mensaje}</Typography>
        </Box>
      )}
      <Box component="form" noValidate onSubmit={revisar}>
        {primerCierre && admin && (
          // Texto de ux-lead (review T-3): el nombre interno no sale en la interfaz (verificar-textos-dist).
          <Box sx={{ mb: 2 }}>
            <CampoMonto
              id={ID.saldoInicial} etiqueta="Saldo inicial (solo en el primer cierre)" placeholder="$0.00" autoFocus valor={saldoInicial}
              onCambio={(c) => { setSaldoInicial(c); editar('saldoInicial') }}
              error={!!errores.saldoInicial} helperText={errores.saldoInicial ?? 'El efectivo que había en la caja al empezar este día.'}
            />
          </Box>
        )}
        <Flujo filas={filas} resaltadas={cambio?.cifras} />
        {!sinCaptura && (
          <>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 3, rowGap: 2, borderTop: 1, borderColor: 'hairline', pt: 3 }}>
              <CampoMonto
                id={ID.contado} etiqueta="Contado antes de retirar" placeholder="$0.00" autoFocus={!primerCierre} valor={contado}
                onCambio={(c) => { setContado(c); editar('contado'); editar('observaciones'); if (cambio) setCambio(null) }}
                error={!!errores.contado}
                helperText={errores.contado ?? (contado === null ? 'Cuenta el efectivo de la caja antes de sacar el retiro.' : undefined)}
              />
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>Diferencia (contado − esperado)</Typography>
                <Box aria-live="polite" sx={{ minHeight: 40, display: 'flex', alignItems: 'center' }}>
                  <Diferencia contado={contado} esperado={esperado} />
                </Box>
              </Box>
              <CampoMonto
                id={ID.retiro} etiqueta="Retiro al banco" placeholder="$0.00" valor={retiro}
                onCambio={(c) => { setRetiro(c); editar('retiro') }}
                error={retiroExcede || !!errores.retiro} helperText={errores.retiro ?? MSG_RETIRO}
              />
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>Saldo a continuar</Typography>
                <Typography sx={{ ...MONO, fontSize: 22, fontWeight: 700, minHeight: 40, display: 'flex', alignItems: 'center' }}>
                  {saldo === null ? '—' : formatoMoneda(saldo)}
                </Typography>
              </Box>
            </Box>
            <Typography id="nota-saldo" variant="body2" sx={{ my: 2, color: 'text.secondary' }}>
              Saldo a continuar = esperado − retiro. Parte del esperado, no de lo contado: si falta o sobra dinero, se corrige después con un ajuste de saldo.
            </Typography>
            <Campo
              id={ID.observaciones} etiqueta="Observaciones (obligatorias si hay diferencia)" multiline minRows={2} value={observaciones}
              placeholder="Qué pasó con la diferencia"
              onChange={(e) => { setObservaciones(e.target.value.slice(0, LARGO_OBSERVACIONES)); editar('observaciones') }}
              onKeyDown={enterEnObservaciones}
              slotProps={{ htmlInput: { maxLength: LARGO_OBSERVACIONES } }}
              error={!!errores.observaciones}
              helperText={
                <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                  <span>{errores.observaciones}</span>
                  <span>{observaciones.length}/{LARGO_OBSERVACIONES}</span>
                </Box>
              }
            />
            {bloqueo && (
              <Box role="note" id="bloqueo" sx={{ ...nota, mt: 3, mb: 0 }}>
                <Typography sx={{ fontWeight: 700 }}>No se puede cerrar este día todavía.</Typography>
                <Typography>
                  El ajuste de saldo del cierre del {formatoFechaConDia(bloqueo.cierreFecha)} espera la autorización de un administrador.{' '}
                  <Link component={RouterLink} to="/solicitudes">Ver en Solicitudes</Link>
                </Typography>
              </Box>
            )}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 3 }}>
              <Button type="submit" variant="contained" disabled={!!bloqueo} aria-describedby={bloqueo ? 'bloqueo' : 'nota-saldo'} sx={{ gap: 2, minHeight: 44 }}>
                Revisar cierre
                <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
              </Button>
            </Box>
          </>
        )}
      </Box>
      {revisando && esperadoRevisado !== null && contado !== null && saldoRevisado !== null && (
        <ConfirmarCierre
          dia={revisando.fecha}
          r={{
            saldoInicial: primerCierre ? saldoInicial ?? 0 : revisando.saldoInicial?.centavos ?? 0, efectivo: revisando.efectivoCobradoCentavos,
            gastos: revisando.gastosEfectivoCentavos, reembolsos: revisando.reembolsosEfectivoCentavos, esperado: esperadoRevisado, contado,
            diferencia: <Diferencia contado={contado} esperado={esperadoRevisado} />, retiro: retiro ?? 0, saldoAContinuar: saldoRevisado,
            observaciones: observaciones.trim(),
          }}
          cargando={cerrarDia.isPending}
          error={errorDialogo}
          onVolver={() => setRevisando(null)}
          onConfirmar={() => void confirmar()}
        />
      )}
    </>
  )
}
