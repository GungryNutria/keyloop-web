import { describe, expect, it } from 'vitest'
import dockerfile from '../Dockerfile?raw'
import dockerignore from '../.dockerignore?raw'
import html from '../index.html?raw'

// Vite copia `public/` a `dist` solo si está en la etapa de construcción: sin él, la imagen salía sin los íconos y nginx contestaba con la página.
describe('la imagen de producción', () => {
  const construccion = dockerfile.split(/^FROM /m)[1]!
  it('lleva a la construcción los archivos que pide index.html desde la raíz', () => {
    const pedidos = [...html.matchAll(/href="\/([^"]+)"/g)].map((m) => m[1]!)
    const publicos = Object.keys(import.meta.glob('../public/*', { query: '?url' })).map((x) => x.replace('../public/', ''))
    expect(pedidos.length).toBeGreaterThan(0)
    expect(publicos).toEqual(expect.arrayContaining(pedidos))
    expect(construccion).toMatch(/^COPY public \.\/public$/m)
    expect(construccion.indexOf('COPY public')).toBeLessThan(construccion.indexOf('RUN npm run build'))
    expect(dockerignore).not.toMatch(/^\/?public/m)
  })
})
