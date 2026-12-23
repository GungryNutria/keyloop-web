// Las esperas de Testing Library (`findBy…`, `waitFor`) dan 5 s en lugar de 1 s, por la misma razón que `testTimeout` (vite.config.ts) y por
// debajo de él, para que falle la espera con su mensaje y no el test entero. Solo con DOM: las pruebas de utilidades no cargan la librería.
if (typeof document !== 'undefined') {
  const { configure } = await import('@testing-library/react')
  configure({ asyncUtilTimeout: 5_000 })
}

export {}
