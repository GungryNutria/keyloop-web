import { describe, expect, it } from 'vitest'
import conf from '../nginx.conf?raw'

// Spec 045: subir hasta 20 fotos sin pasar por el disco del proxy, y solo en esa ruta. Que nginx acepte el archivo y se porte así lo prueba la CI
// con la imagen real (`scripts/probar-nginx.mjs`).
const bloques = [...conf.matchAll(/^ {2}location (.+?) \{\n([\s\S]*?)^ {2}\}/gm)].map((m) => ({ ruta: m[1]!, cuerpo: m[2]!.replace(/#.*$/gm, '') }))
/** Como elige nginx: primero la expresión regular que case; si no, el prefijo más largo. */
const para = (uri: string) => bloques.find((b) => b.ruta.startsWith('~ ') && new RegExp(b.ruta.slice(2)).test(uri))
  ?? bloques.filter((b) => !b.ruta.startsWith('~') && uri.startsWith(b.ruta)).sort((a, b) => b.ruta.length - a.ruta.length)[0]!
const lineas = (uri: string) => para(uri).cuerpo.split('\n').map((l) => l.trim()).filter(Boolean)
const ID = '0b5e2c1a-1111-4222-8333-444455556666'
const PROXY = ['set $api_interna ${API_INTERNA};', 'proxy_pass $api_interna;', 'proxy_http_version 1.1;', 'proxy_set_header Host $host;', 'proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;', 'proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;']

describe('nginx.conf', () => {
  it('la subida de documentos: 100 MB, sin guardarla en el proxy y con tiempo para armar el PDF', () => {
    for (const ruta of [`titulares/${ID}/documentos`, `titulares/${ID}/firmas/papel`, `altas-en-espera/${ID}/documentos`, `altas-en-espera/${ID}/firmas/papel`, 'registro/documentos']) {
      expect(lineas(`/api/v1/${ruta}`), ruta).toEqual([...PROXY, 'client_max_body_size 100m;', 'proxy_buffering off;', 'proxy_request_buffering off;', 'proxy_read_timeout 120s;'])
    }
  })
  it('lo que lleva datos de la persona, de ida o de vuelta: sin copias temporales', () => {
    for (const ruta of [`documentos/${ID}/archivo`, `titulares/${ID}/firmas`, `titulares/${ID}/firmas/impresion`, `titulares/${ID}/firmas/reglamento/texto`,
      `altas-en-espera/${ID}/firmas`, `altas-en-espera/${ID}/firmas/impresion`, `altas-en-espera/${ID}/firmas/aviso_privacidad/texto`, `titulares/${ID}/enlaces-firma`, `altas-en-espera/${ID}/enlaces-firma`, 'firma/abrir', 'firma/texto', 'firma/firmar',
      'registro/abrir', 'registro/datos', 'registro/vehiculos', 'registro/aviso', 'registro/firma', 'registro/terminar',
      'pre-registros', 'pre-registros/retomar', `pre-registros/${ID}`, `pre-registros/${ID}/enlace`, `pre-registros/${ID}/correo`, `pre-registros/${ID}/toma`, `pre-registros/${ID}/documentos/${ID}/archivo`]) {
      expect(lineas(`/api/v1/${ruta}`), ruta).toEqual([...PROXY, 'client_max_body_size 5m;', 'proxy_buffering off;', 'proxy_request_buffering off;', 'proxy_read_timeout 120s;'])
    }
  })
  it('las demás rutas siguen igual, también las que se le parecen', () => {
    for (const uri of ['/api/v1/tickets', `/api/v1/titulares/${ID}`, `/api/v1/documentos/${ID}`, `/api/v1/titulares/${ID}/documentos/otra`, '/api/v1/importaciones', '/api/v1/titulares/a/b/documentos', `/api/v1/titulares/${ID}/firmas/papel/otra`, `/api/v1/titulares/${ID}/firmas/otra`,
      `/api/v1/altas-en-espera/${ID}`, `/api/v1/altas-en-espera/${ID}/documentos/${ID}`, `/api/v1/altas-en-espera/${ID}/firmas/papel/otra`, `/api/v1/altas-en-espera/${ID}/firmas/otra`,
      '/api/v1/registro/otra', '/api/v1/registro/documentos/otra', '/api/v1/registro', '/api/v1/pre-registros-otra']) {
      expect(para(uri).ruta, uri).toBe('/api/')
    }
    expect(lineas('/api/v1/tickets')).toEqual([...PROXY, 'client_max_body_size 5m;'])
  })
  it('ningún otro bloque agrega cabeceras propias: así heredan las de seguridad', () => {
    for (const b of bloques) if (!['= /firma', '= /registro'].includes(b.ruta)) expect(b.cuerpo, b.ruta).not.toContain('add_header')
  })
  // El pre-registro (spec 051) enseña las miniaturas de las fotos: por eso `blob:`.
  it.each([['firma', "'self' data:"], ['registro', "'self' data: blob:"]])('la página pública /%s: otro HTML, sin guardarse, sin buscadores, sin `Referer` y con una política más cerrada', (pagina, imagenes) => {
    const b = bloques.find((x) => x.ruta === `= /${pagina}`)!
    expect(b.cuerpo).toContain(`try_files /${pagina}.html =404;`)
    // Por su nombre no se abre: saldría sin estas cabeceras.
    expect(bloques.find((x) => x.ruta === `= /${pagina}.html`)?.cuerpo.trim()).toBe('internal;')
    // Con una cabecera propia, nginx ya no hereda ninguna: tienen que estar todas.
    const cabeceras = Object.fromEntries([...b.cuerpo.matchAll(/add_header (\S+) "([^"]+)" always;/g)].map((m) => [m[1], m[2]]))
    expect(cabeceras).toEqual({
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Cache-Control': 'no-store',
      'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src ${imagenes}; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    })
  })
  it('el enlace del pre-registro no llega a los registros: nginx no escribe cabeceras si no se le pide', () => {
    expect(conf.replace(/#.*$/gm, '')).not.toMatch(/log_format|access_log|error_log|\$http_x_registro/)
  })
})
