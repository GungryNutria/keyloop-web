import { comoErrorDeApi, errorDeRed } from '../api/errores'

const nombreDeCabecera = (cabecera: string | null): string | null => /filename="?([^";]+)"?/i.exec(cabecera ?? '')?.[1] ?? null

/** Descarga un archivo de la API (con la cookie de sesión) y lo guarda con el nombre que dé el servidor (o con el dado, si `nombreFijo`). Con `cuerpo`, por POST. */
export async function descargarArchivo(ruta: string, nombrePorOmision: string, nombreFijo = false, cuerpo?: object): Promise<void> {
  let r: Response
  try {
    r = await fetch(ruta, { credentials: 'same-origin', ...(cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : {}) })
  } catch {
    throw errorDeRed()
  }
  if (!r.ok) throw comoErrorDeApi(r.status, await r.json().catch(() => undefined))
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = (nombreFijo ? null : nombreDeCabecera(r.headers.get('Content-Disposition'))) ?? nombrePorOmision
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
