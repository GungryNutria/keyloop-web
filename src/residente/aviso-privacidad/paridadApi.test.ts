/// <reference types="node" />
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

// El borrador en la paridad de documentos con keyloop-api (spec 025): fixtures sintéticos para el aviso y los T&C.

const carpeta = mkdtempSync(join(tmpdir(), 'paridad-'))
afterAll(() => rmSync(carpeta, { recursive: true, force: true }))

const SHA = 'a'.repeat(64)
type Borrador = boolean | null
const linea = (b: Borrador) => (b === null ? '' : `borrador: ${b},`)

function verificar(documento: 'aviso' | 'terminos', rama: 'develop' | 'main', api: Borrador, web: Borrador, versionApi = '2027-01-01') {
  const constante = documento === 'terminos' ? 'TERMINOS_VIGENTES' : 'AVISO_PRIVACIDAD_VIGENTE'
  const deApi = join(carpeta, 'api.ts')
  const deWeb = join(carpeta, 'versiones.ts')
  writeFileSync(deApi, `export const ${constante}: X = {\n  version: '${versionApi}',\n  sha256: '${SHA}',\n  ${linea(api)}\n};\n`)
  // Una versión anterior en borrador no cuenta: solo la vigente (la última).
  writeFileSync(deWeb, `export const V = [\n  { version: '2026-01-01', sha256: '${SHA}', borrador: true },\n  { version: '2027-01-01', publicadoEl: '2027-01-01', sha256: '${SHA}', ${linea(web)} },\n]\n`)
  const r = spawnSync(process.execPath, ['scripts/verificar-aviso-api.mjs', deApi, deWeb], {
    encoding: 'utf8', env: { ...process.env, RAMA_API: rama, DOCUMENTO: documento === 'terminos' ? 'terminos' : '' },
  })
  return { ok: r.status === 0, salida: r.stdout + r.stderr }
}

describe.each(['aviso', 'terminos'] as const)('verificar-aviso-api.mjs: borrador (%s)', (doc) => {
  it('definitivo en los dos: pasa en develop y en main', () => {
    expect(verificar(doc, 'develop', false, false).ok).toBe(true)
    expect(verificar(doc, 'main', false, false).ok).toBe(true)
  })

  it('borrador en los dos: pasa en develop y falla en main', () => {
    expect(verificar(doc, 'develop', true, true).ok).toBe(true)
    const enMain = verificar(doc, 'main', true, true)
    expect(enMain.ok).toBe(false)
    expect(enMain.salida).toContain('es un borrador')
  })

  it.each([[true, false], [false, true]])('misma versión con distinto borrador (api %s, web %s): falla también en develop', (api, web) => {
    const r = verificar(doc, 'develop', api, web)
    expect(r.ok).toBe(false)
    expect(r.salida).toContain('`borrador`')
  })

  it.each([[null, false], [false, null]])('sin el campo borrador (api %s, web %s): falla, no lo da por definitivo', (api, web) => {
    expect(verificar(doc, 'develop', api, web).ok).toBe(false)
  })

  it('API adelante en develop: sigue pasando con warning', () => {
    const r = verificar(doc, 'develop', false, true, '2027-02-01')
    expect(r.ok).toBe(true)
    expect(r.salida).toContain('::warning::')
  })
})
