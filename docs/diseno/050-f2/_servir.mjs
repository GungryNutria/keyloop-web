// Sirve la app de hoy con la maqueta de la SPEC 050 (F2, paso 5 «Firmas») puesta en memoria: src/ no se toca. No es código de la app.
// Uso: node docs/diseno/050-f2/_servir.mjs <carpeta temporal para la caché>
import { createServer } from 'vite'
import { aplicar } from './_cambios.mjs'

const servidor = await createServer({
  cacheDir: process.argv[2],
  server: { port: 5195, strictPort: true, fs: { strict: false }, watch: null },
  plugins: [{ name: 'maqueta-050-f2', enforce: 'pre', transform: (s, id) => aplicar(id, s) }],
})
await servidor.listen()
console.log('listo')
