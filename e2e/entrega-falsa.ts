import type { Page, Route } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { fichaDeMaria, type ApiFalsa } from './api-falsa'

// La API de la spec 042 encima de `ApiFalsa`: lo que cambia para quien no paga mensualidad. El total, los renglones en $0.00, la leyenda y el
// 403 del cajero los pone ella, como keyloop-api. Personas y números ficticios.

type Cuerpo = components['schemas']['CrearTicketDto']
type Detalle = components['schemas']['TicketDetalleDto']
const PRECIO = { nuevoTag: 20000, reposicion: 15000, portaTag: 3000 }
const NOMBRE: Record<string, string> = { personal_especial: 'Personal especial', visita_programada: 'Visita programada' }

const renglon = (tipo: string, cantidad: number, unitario: number, x: object = {}) => ({
  tipo, tagId: null, numero: null, sinNumero: false, desdeMes: null, hastaMes: null, mesesCubiertos: null, mesesCobrados: null, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad,
  precioUnitarioCentavos: unitario, importeCentavos: cantidad * unitario, ...x,
})
const persona = (id: string, tipo: string, nombre: string, numero: string) => ({
  ...fichaDeMaria(), id, tipo, nombre, celular: '5555550140', tenencia: null, unidad: null, correo: null, vehiculos: [], ultimosTickets: [], dependenciaMotivo: tipo === 'personal_especial' ? 'Bomberos' : null,
  tags: [{ ...(fichaDeMaria().tags as object[])[0]!, id: `t-${id}`, numero, pagadoHasta: null, estadoCobranza: 'OK', suspension: null, mesesAtraso: 0, sinCobro: true, vehiculo: null }],
})

export class EntregaFalsa {
  /** Cuerpos de `POST /tickets` que sí se guardaron. */
  tickets: Cuerpo[] = []
  /** `POST /tickets` guarda, pero la respuesta se pierde. */
  pierde = false
  private hechos = new Map<string, Detalle>()
  constructor(private api: ApiFalsa) {
    api.titulares.set('pedro', persona('pedro', 'personal_especial', 'Pedro Prueba', '10000100') as never)
    api.titulares.set('vera', persona('vera', 'visita_programada', 'Vera Muestra', '10000110') as never)
  }

  private tipoDe = (b: Cuerpo) => b.alta?.titular?.tipo ?? String(this.api.titulares.get(b.titularId ?? '')?.tipo)

  private vista(b: Cuerpo) {
    const e = b.extras ?? {}
    const [cobrados, tags] = [e.nuevoTag ?? 0, b.alta?.tags.length ?? 0]
    const renglones = [
      ...(cobrados ? [renglon('nuevo_tag', cobrados, PRECIO.nuevoTag)] : []), ...(tags > cobrados ? [renglon('nuevo_tag', tags - cobrados, 0)] : []),
      ...(e.portaTag ? [renglon('porta_tag', e.portaTag, PRECIO.portaTag)] : []),
      ...(e.reposicion ?? []).map((r) => renglon('reposicion', 1, r.cobrar ? PRECIO.reposicion : 0, { numero: /^\d{8}$/.test(r.numeroNuevo) ? r.numeroNuevo : null, sinNumero: !/^\d{8}$/.test(r.numeroNuevo) })),
    ]
    const total = renglones.reduce((t, r) => t + r.importeCentavos, 0)
    const saldo = (b.sustituyeTicketId && this.api.detalles[b.sustituyeTicketId]?.saldoSinDevolver?.centavos) || 0
    const tipo = this.tipoDe(b)
    return {
      renglones, tags: [], subtotalCentavos: total, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: total, totalSinIvaCentavos: total, ivaBp: 0, ivaCentavos: 0, totalCentavos: total, portaTagGratis: false,
      ...(saldo ? { saldoAFavorCentavos: saldo, porCobrarCentavos: Math.max(0, total - saldo), porDevolverCentavos: Math.max(0, saldo - total) } : {}),
      entrega: { tipo, leyenda: `${NOMBRE[tipo]}, sin ${total === 0 ? 'cobro' : 'mensualidad'}`, deTag: tags > 0 || !!e.reposicion?.length },
    }
  }

  private rechazo(b: Cuerpo, rol: string): [number, object] | null {
    if (b.renglones.length) return [422, { codigo: 'TAG_SIN_COBRO', mensaje: 'Ese TAG es sin cobro: no lleva mensualidad.' }]
    if (rol === 'cajero' && this.tipoDe(b) === 'personal_especial' && ((b.alta?.tags.length ?? 0) > 0 || b.extras?.reposicion?.some((r) => !r.cobrar))) {
      return [403, { codigo: 'SIN_PERMISO', mensaje: 'Solo un supervisor o un administrador puede hacer esta entrega.' }]
    }
    return null
  }

  /** El detalle de un ticket de entrega; con `anulado`, listo para entregarse de nuevo. */
  detalle(b: Cuerpo, x: Partial<Record<keyof Detalle, unknown>> = {}): Detalle {
    const v = this.vista(b)
    const nombre = b.alta?.titular?.nombre ?? String(this.api.titulares.get(b.titularId!)?.nombre)
    return {
      ...v, id: 't200', folio: 200, estado: 'vigente', fecha: '2026-12-05T17:05:00.000Z', titular: { id: b.titularId ?? 'pedro', nombre }, cajero: { id: 'u3', nombre: 'super.norte' }, autor: 'usuario', metodo: b.metodo ?? 'efectivo',
      referencia: null, observaciones: null, sustituyeA: null, sustituidoPor: null, devolucion: null, saldoSinDevolver: null, anulacionPendiente: null, tagsReutilizables: [], devolucionSobrante: null,
      plazoAnular: { hasta: '2026-12-07T17:05:00.000Z', vencido: false }, plazoCobrarDeNuevo: null, ...x,
    } as unknown as Detalle
  }

  async instalar(page: Page, rol: string) {
    const json = (r: Route, status: number, cuerpo: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) })
    await page.route('**/api/v1/cobro/propuesta?*', (r) => {
      const f = this.api.titulares.get(new URL(r.request().url()).searchParams.get('titularId') ?? '')
      if (!f || !NOMBRE[String(f.tipo)]) return r.fallback()
      return json(r, 200, { titularId: f.id, nombre: f.nombre, renglones: [], avisos: (f.tags as { id: string; numero: string }[]).map((t) => ({ tagId: t.id, numero: t.numero, motivo: 'SIN_COBRO' })) })
    })
    await page.route('**/api/v1/cobro/vista-previa', (r) => {
      const b = r.request().postDataJSON() as Cuerpo
      if (!NOMBRE[this.tipoDe(b)]) return r.fallback()
      const no = this.rechazo(b, rol)
      return no ? json(r, ...no) : json(r, 200, this.vista(b))
    })
    await page.route('**/api/v1/tickets', (r) => {
      if (r.request().method() !== 'POST') return r.fallback()
      const b = r.request().postDataJSON() as Cuerpo
      if (!NOMBRE[this.tipoDe(b)]) return r.fallback()
      const no = this.rechazo(b, rol)
      if (no) return json(r, ...no)
      const llave = r.request().headers()['idempotency-key'] ?? ''
      const previo = this.hechos.get(llave)
      if (previo) return json(r, 201, { ...previo, tagsCreados: [] })
      if (b.totalEsperadoCentavos !== this.vista(b).totalCentavos) return json(r, 409, { codigo: 'TOTAL_CAMBIO', mensaje: 'El total cambió. Revisa el cobro antes de confirmar.' })
      const anterior = b.sustituyeTicketId ? this.api.detalles[b.sustituyeTicketId] : undefined
      const d = this.detalle(b, anterior ? { sustituyeA: { id: anterior.id, folio: anterior.folio, estado: anterior.estado, puedeVerlo: true } } : {})
      this.tickets.push(b)
      this.hechos.set(llave, d)
      this.api.detalles.t200 = d
      if (this.pierde) return r.abort('failed')
      const numeroDe = (id: string) => String((this.api.titulares.get(b.titularId!)!.tags as { id: string; numero: string }[]).find((t) => t.id === id)?.numero)
      return json(r, 201, {
        ...d, descuento: null, solicitudDescuentoId: null, solicitudDescuentoEstado: null,
        tagsCreados: [
          ...(b.alta?.tags ?? []).map((t, i) => ({ tagId: `n${i}`, numero: t.numero, origen: 'nuevo', reemplazaA: null, pagadoHasta: null })),
          ...(b.extras?.reposicion ?? []).map((x, i) => ({ tagId: `r${i}`, numero: x.numeroNuevo, origen: 'reposicion', reemplazaA: { tagId: x.tagAnteriorId, numero: numeroDe(x.tagAnteriorId) }, pagadoHasta: null })),
        ],
      })
    })
  }
}
