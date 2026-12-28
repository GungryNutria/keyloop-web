import { expect, it } from 'vitest'

// Todo lo que se pone en `public/` queda publicado tal cual, sin sesión: agregar algo tiene que ser a propósito, y se agrega también aquí.
it('en public/ solo están los íconos de la pestaña', () => {
  const archivos = Object.keys(import.meta.glob(['../public/**/*', '../public/**/.*'], { query: '?url' })).map((x) => x.replace('../public/', ''))
  expect(archivos.sort()).toEqual(['favicon-16.png', 'favicon-32.png', 'favicon.ico'])
})
