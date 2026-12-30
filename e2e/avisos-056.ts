import type { Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { PRIVADAS, type ApiFalsa } from './api-falsa'

// `/avisos-equipo` de keyloop-api (spec 056, E4), en memoria, sobre la `ApiFalsa`. Datos ficticios, mar 29 dic 2026 a las 17:20 en Monterrey.

type Aviso = components['schemas']['AvisoDto']
type Cuerpo = components['schemas']['CrearAvisoDto']
type Guardado = Omit<Aviso, 'estado'> & { privada: string; vistos: Set<string>; llave?: string }

export const AHORA = '2026-12-29T23:20:00.000Z'
const TODOS: Aviso['roles'] = ['cajero', 'supervisor', 'administrador']
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

export class AvisosFalsos {
  avisos: Guardado[] = []
  /** Lo que se pidió: `GET /mios`, `POST /<id>/entendido`…, y si llevaba `X-Sondeo`. */
  pedidas: { que: string; sondeo: boolean; llave?: string; cuerpo?: Cuerpo }[] = []
  /** Lo que no llega a la API, o cuya respuesta se pierde, por `método ruta`. */
  sinRed: RegExp | null = null
  pierdeRespuesta: RegExp | null = null
  ahora = () => new Date(AHORA).getTime()
  private n = 0
  constructor(private readonly api: ApiFalsa) {}

  publicar(titulo: string, texto: string, x: Partial<Guardado> = {}): Guardado {
    const a: Guardado = { id: uuid(++this.n), titulo, texto, autor: 'admin.demo', roles: TODOS, inicio: `2026-12-29T2${this.n % 4}:00:00.000Z`, fin: '2026-12-30T01:00:00.000Z', retiradoEn: null, privada: 'norte', vistos: new Set(), ...x }
    this.avisos.push(a)
    return a
  }

  private estado(a: Guardado): Aviso['estado'] {
    return a.retiradoEn ? 'retirado' : Date.parse(a.fin) <= this.ahora() ? 'terminado' : Date.parse(a.inicio) > this.ahora() ? 'programado' : 'vigente'
  }
  private dto(a: Guardado): Aviso {
    const { id, titulo, texto, autor, roles, inicio, fin, retiradoEn } = a
    return { id, titulo, texto, autor, roles, inicio, fin, retiradoEn, estado: this.estado(a) }
  }

  async instalar(page: Page) {
    await page.route(/\/api\/v1\/avisos-equipo(\/|\?|$)/, async (ruta) => {
      const req = ruta.request()
      const camino = new URL(req.url()).pathname.replace('/api/v1/avisos-equipo', '') || '/'
      const que = `${req.method()} ${camino}`
      const llave = req.headers()['idempotency-key']
      this.pedidas.push({ que, sondeo: req.headers()['x-sondeo'] === '1', llave, cuerpo: (req.postDataJSON() ?? undefined) as Cuerpo | undefined })
      if (this.sinRed?.test(que)) return ruta.abort('internetdisconnected')
      const json = (status: number, cuerpo?: unknown) => (this.pierdeRespuesta?.test(que) ? ruta.abort('connectionreset')
        : ruta.fulfill({ status, contentType: 'application/json', body: cuerpo === undefined ? '' : JSON.stringify(cuerpo) }))
      const { persona, activa } = this.api
      if (!persona || !activa || this.api.vencida) return ruta.fallback()
      const suyos = this.avisos.filter((a) => a.privada === activa)
      if (que === 'GET /mios') {
        const mios = suyos.filter((a) => this.estado(a) === 'vigente' && a.roles.includes(persona.rol)).sort((a, b) => a.inicio.localeCompare(b.inicio))
        return json(200, { privadaId: PRIVADAS[activa].id, avisos: mios.map((a) => ({ id: a.id, titulo: a.titulo, texto: a.texto, autor: a.autor, roles: a.roles, inicio: a.inicio, fin: a.fin, entendido: a.vistos.has(persona.id) })) })
      }
      const [, id, accion] = camino.split('/')
      const a = suyos.find((x) => x.id === id)
      if (accion === 'entendido') {
        if (!a?.roles.includes(persona.rol)) return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
        a.vistos.add(persona.id)
        return json(204)
      }
      if (persona.rol !== 'administrador') return json(403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      if (accion === 'retirar' && a) {
        a.retiradoEn ??= new Date(this.ahora()).toISOString()
        return json(200, this.dto(a))
      }
      if (que === 'GET /') return json(200, [...suyos].reverse().map((x) => this.dto(x)))
      if (que === 'POST /') {
        const previo = suyos.find((x) => x.llave === llave)
        if (previo) return json(201, this.dto(previo))
        const d = req.postDataJSON() as Cuerpo
        const utc = (local: string) => new Date(`${local}:00-06:00`).toISOString()
        const inicio = d.inicio ? utc(d.inicio) : new Date(this.ahora()).toISOString()
        if (Date.parse(utc(d.fin)) <= this.ahora()) return json(422, { codigo: 'FIN_PASADO', mensaje: 'La hora en que termina ya pasó.' })
        if (utc(d.fin) <= inicio) return json(422, { codigo: 'FIN_ANTES_DE_INICIO', mensaje: 'Termina antes de empezar. Cambia la fecha o la hora.' })
        return json(201, this.dto(this.publicar(d.titulo, d.texto, { roles: d.roles, inicio, fin: utc(d.fin), autor: persona.nombre, llave, privada: activa })))
      }
      return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    })
  }
}
