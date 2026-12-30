import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'
import { PDF } from '../documentos-falsos'
import { elegirMetodo } from '../metodo'

// Las E2E de e2e/real/ corren contra keyloop-api de verdad (Postgres 17 con F1 sembrado).
// Ver README, "E2E con la API real". La contraseña es la de F1, ficticia.
export const CONTRASENA_F1 = 'demo-f1-no-real'

export async function entrarComo(page: Page, usuario: string, privada?: string) {
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA_F1)
  await page.keyboard.press('Enter')
  if (privada) {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.getByRole('radio', { name: new RegExp(privada) }).click()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
}

export async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves, JSON.stringify(graves.map((v) => ({ id: v.id, nodos: v.nodes.map((n) => [n.html.slice(0, 140), n.any[0]?.message?.slice(0, 160)]) })))).toEqual([])
}

export const unico = (base: string) => `${base} ${Date.now().toString(36)}`

// Ayudas compartidas por las pruebas de T-26 y T-28.
export const sufijo = () => Date.now().toString(36) + Math.floor(Math.random() * 36 ** 2).toString(36)
/** Los prefijos que venden las pruebas: `preparacion.setup.ts` registra un bloque de 1,000 de cada uno en las dos privadas. Los que se importan van con 1. */
export const PREFIJOS = ['3', '4', '5', '6', '7', '8', '9']
/** La misma en toda la corrida (`playwright.config.ts`) y otra en la siguiente: así se puede repetir sin limpiar la base. */
export const primeroDe = (p: string) => `${p}${process.env.TANDA_TAGS}000`
const dados = new Map<string, number>()
/** Un número que nadie ha usado. Cada proceso de Playwright tiene su tramo de 40 por prefijo; al reiniciarse uno, cambia de tramo. */
export function numeroTag(p: string): string {
  const n = dados.get(p) ?? 0
  dados.set(p, n + 1)
  if (n >= 40) throw new Error(`Se acabó el tramo de números con ${p}: sube el tamaño en numeroTag`)
  return String(Number(primeroDe(p)) + ((Number(process.env.TEST_WORKER_INDEX ?? 0) % 25) * 40) + n)
}
export const buscador = (page: Page) => page.getByRole('combobox', { name: 'Buscar' })

// Alta de un residente con unidad nueva y un TAG, cobrada. Termina en la ficha del titular.
/** En el alta el tipo de residente es obligatorio (la API y la importación lo dejan opcional). */
export async function elegirTipoResidente(page: Page, tipo = 'Propietario') {
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: tipo }).click()
}

/** Agrega (o encuentra) una casa en la Calle Uno: escribe la torre en la lista y lo que falte en el diálogo. */
export async function agregarDomicilio(page: Page, torre: string, interior: string) {
  await page.getByLabel('Calle', { exact: true }).fill('Uno')
  await page.getByRole('option', { name: /^Calle Uno/ }).click()
  await page.getByLabel('Edificio o torre').fill(torre)
  const lista = page.getByRole('listbox', { name: 'Edificio o torre' })
  const existe = lista.getByRole('option', { name: new RegExp(`^(Torre |Edificio )?${torre}\\s*\\d+ deptos?$`) })
  await expect(lista.getByRole('option', { name: /^No está en la lista/ })).toBeVisible()
  if (await existe.count()) {
    await existe.click()
    await page.getByRole('combobox', { name: 'Departamento o casa', exact: true }).fill(interior)
    await page.getByRole('listbox', { name: 'Departamento o casa' }).getByRole('option').first().click()
  } else await lista.getByRole('option', { name: /^No está en la lista/ }).click()
  const dialogo = page.getByRole('dialog', { name: /^Agregar un/ })
  if (!(await dialogo.isVisible())) return
  await dialogo.getByLabel('Departamento o casa').fill(interior)
  await dialogo.getByRole('button', { name: 'Agregar y usar' }).click()
}

export async function altaCobrada(page: Page) {
  const nombre = `Bandeja ${sufijo()}`
  const tag = numeroTag('7')
  await page.getByRole('heading', { name: 'Caja', level: 1 }).click()
  await page.keyboard.press('Alt+KeyN')
  await page.getByLabel('Nombre', { exact: true }).fill(nombre)
  await page.getByLabel('Teléfono').fill('5555500301')
  await elegirTipoResidente(page)
  await agregarDomicilio(page, 'T26', sufijo())
  await expect(page.getByRole('status').filter({ hasText: 'Agregado a las listas.' })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Agregar vehículo' }).click()
  await page.getByLabel(/^Marca y modelo del vehículo 1/).fill('Sedán gris')
  await page.getByLabel(/^Placas del vehículo 1/).fill('RDM-326')
  await page.getByRole('button', { name: /^Siguiente/ }).click() // TAGs
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(tag)
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await pasarDocumentos(page)
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await elegirMetodo(page)
  await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
  await page.getByRole('button', { name: /^Confirmar/ }).click()
  await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
  const folio = Number((await page.getByRole('heading', { name: /^Folio \d+/ }).textContent())!.replace(/\D/g, ''))
  await page.keyboard.press('Enter') // Siguiente
  return { nombre, tag, folio }
}

/**
 * Un titular propio de la prueba (proveedor o escolar) con TAGs pagados hasta donde se pida: el alta siempre deja pagado el mes en curso, así que lo vencido
 * solo entra por la importación. Deja la sesión en admin.demo.
 */
export async function importarTitular(page: Page, pagados: string[], tipo: 'proveedor' | 'escolar' | 'residente' = 'proveedor') {
  await entrarComo(page, 'admin.demo', 'Demo Norte')
  const s = sufijo()
  const nombre = `Importado ${s}`
  const tags = pagados.map(() => numeroTag('1'))
  const importar = async (archivo: string, filas: string, n: number) => {
    await page.goto('/configuracion/importar')
    await page.getByTestId('archivo-importacion').setInputFiles({ name: archivo, mimeType: 'text/csv', buffer: Buffer.from(filas) })
    await page.getByRole('button', { name: /^Importar \d+ filas? válidas?/ }).click()
    await page.getByRole('button', { name: 'Importar', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: `Se guardaron ${n} filas nuevas` })).toBeVisible()
  }
  await importar('titulares.csv', `clave_externa,tipo,nombre,celular,razon_social,calle,interior\nM${s},${tipo},${nombre},5555500313,Prueba SA,${tipo === 'residente' ? `Calle Uno,${s}` : ','}\n`, 1)
  await importar('tags.csv', `numero,titular,pagado_hasta,estatus\n${tags.map((t, i) => `${t},M${s},${pagados[i]},OK\n`).join('')}`, tags.length)
  return { nombre, tags }
}

export async function abrirFicha(page: Page, nombre: string) {
  await buscador(page).click()
  await buscador(page).fill(nombre)
  await expect(page.getByRole('listbox', { name: 'Resultados' }).getByRole('option').first()).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('table', { name: 'TAGs del titular' })).toBeVisible()
}

/** «Cancelar TAG» vive en el menú de la fila (spec 019); deja abierto su diálogo. */
export async function abrirCancelar(page: Page, tag: string) {
  await page.getByRole('button', { name: `Más acciones del TAG ${tag}` }).click()
  await page.getByRole('menuitem', { name: 'Cancelar TAG' }).click()
}

export async function cambiarA(page: Page, usuario: string, privada?: string) {
  await page.getByRole('button', { name: 'Salir' }).click()
  await entrarComo(page, usuario, privada)
}

/** Llama a la API con la sesión de la página. */
export const pedir = (p: Page, metodo: string, ruta: string, cuerpo?: unknown, llave?: string) => p.evaluate(async ([m, r, c, l]) => {
  const x = await fetch(`/api/v1${r}`, { method: m as string, headers: { 'Content-Type': 'application/json', ...(l ? { 'Idempotency-Key': l as string } : {}) }, ...(c ? { body: JSON.stringify(c) } : {}) })
  return { estado: x.status, cuerpo: (await x.json().catch(() => null)) as Record<string, unknown> | null }
}, [metodo, ruta, cuerpo, llave] as const)

/** Suspende como administrador el único TAG del titular. Deja la sesión en la caja. */
export async function suspender(page: Page, nombre: string) {
  await abrirFicha(page, nombre)
  const titularId = page.url().split('/').at(-1)!
  const ficha = await pedir(page, 'GET', `/titulares/${titularId}`)
  const { id: tagId, numero: tag } = (ficha.cuerpo!.tags as { id: string; numero: string }[])[0]!
  const r = await pedir(page, 'POST', `/tags/${tagId}/solicitar-suspension`, { motivo: 'Prueba de la 036', reembolso: { montoCentavos: 0, sugeridoCentavos: 0, enLineaCentavos: 0 } })
  expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201)
  // Se pidió por fuera de la pantalla: su caché no lo sabe.
  await page.goto('/')
  return { nombre, tag, tagId, titularId }
}

/**
 * Spec 050: tras los TAGs, el paso «Documentos» si la API guarda documentos (`DOCUMENTOS_ALMACEN=memoria`, README); sin almacén el alta va directo al
 * Resumen. Al residente se le suben INE y comprobante (un PDF inventado); a los demás no se les pide nada. Con las
 * firmas del alta (F2), residente, proveedor y escolar firman en la caja, con una rúbrica inventada. Deja la pantalla en el Resumen.
 */
export async function pasarDocumentos(page: Page, residente = true) {
  const documentos = page.getByText(/^Paso 4 de [56] · Documentos/)
  const resumen = page.getByRole('heading', { name: 'Resumen antes de guardar' })
  await expect(documentos.or(resumen)).toBeVisible()
  if (await resumen.isVisible()) return
  if (residente) {
    for (const nombre of ['INE', 'Comprobante de domicilio']) {
      const renglon = page.getByRole('group', { name: nombre, exact: true })
      const elegir = page.waitForEvent('filechooser')
      await renglon.getByRole('button', { name: /^Subir PDF/ }).click()
      await (await elegir).setFiles({ name: 'documento.pdf', mimeType: 'application/pdf', buffer: PDF })
      await expect(renglon.getByRole('button', { name: /^Reemplazar/ })).toBeVisible()
    }
  }
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await expect(page.getByText(/^Paso 5 de 6 · Firmas/).or(resumen)).toBeVisible()
  if (await resumen.isVisible()) return
  for (const cual of ['el aviso de privacidad', 'el reglamento']) {
    await page.getByRole('button', { name: `Leer y firmar ${cual}`, exact: true }).click()
    await page.getByRole('region', { name: /^Texto de/ }).evaluate((r) => { r.scrollTop = r.scrollHeight })
    await page.getByRole('button', { name: 'Firmar', exact: true }).click()
    const c = (await page.getByRole('img', { name: /^Recuadro para firmar/ }).boundingBox())!
    await page.mouse.move(c.x + c.width * 0.2, c.y + c.height * 0.5)
    await page.mouse.down()
    for (let i = 1; i <= 50; i++) await page.mouse.move(c.x + c.width * (0.2 + 0.011 * i), c.y + c.height * (0.5 + 0.25 * Math.sin(i / 3)))
    await page.mouse.up()
    await page.getByRole('button', { name: 'Aceptar y firmar', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Firmado', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Volver a Firmas', exact: true }).click()
  }
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await expect(resumen).toBeVisible()
}
