import { expect, it } from 'vitest'

// Spec 051 (T-3): lo que cargan las páginas públicas. Se siguen los `import` desde su entrada; los de solo tipos no llegan al navegador.
const fuentes = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}'], { query: '?raw', import: 'default', eager: true })
const codigo = new Map(Object.entries(fuentes).map(([k, v]) => [new URL(k, 'file:///src/registro/').pathname, v]))
function alcanza(entrada: string): string[] {
  const vistos = new Set<string>()
  const por = [entrada]
  for (let x = por.pop(); x; x = por.pop()) {
    if (vistos.has(x)) continue
    vistos.add(x)
    const texto = codigo.get(x)!
    for (const [, que, de] of texto.matchAll(/(?:^|\n)(?:import|export)\s+(?:([^'"]*?)\s+from\s+)?['"](\.[^'"]+)['"]/g)) {
      if (que?.startsWith('type ')) continue
      const base = new URL(de!, `file://${x}`).pathname
      const y = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((p) => codigo.has(p))
      if (y) por.push(y)
    }
  }
  return [...vistos]
}

it.each(['/src/registro/main.tsx', '/src/firma-publica/main.tsx'])('%s no carga nada de la caja: ni su cliente, ni su sesión, ni sus pasos del alta', (entrada) => {
  const todo = alcanza(entrada)
  expect(todo.length).toBeGreaterThan(15)
  expect(todo.filter((x) => /^\/src\/(sesion\/|main\.tsx|api\/cliente|lib\/subirFormulario|rutas\/(router|alta\/(?!CampoRelacion|relacion)|firmas\/datos|documentos\/datos))/.test(x))).toEqual([])
})
it('la aplicación sí los carga: la prueba los encuentra', () => {
  expect(alcanza('/src/main.tsx')).toEqual(expect.arrayContaining(['/src/api/cliente.ts', '/src/sesion/sesion.ts', '/src/rutas/alta/PasoFirmas.tsx']))
})
