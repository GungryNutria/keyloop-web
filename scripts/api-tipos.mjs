// Genera src/api/tipos.ts desde el openapi.json de keyloop-api.
// Uso: npm run api:tipos -- <url o archivo>   (por omisión, la API local)
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const fuente = process.argv[2] ?? process.env.OPENAPI_FUENTE ?? 'http://localhost:3000/api/v1/openapi.json'
const cli = fileURLToPath(new URL('../node_modules/openapi-typescript/bin/cli.js', import.meta.url))
const { status } = spawnSync(process.execPath, [cli, fuente, '-o', 'src/api/tipos.ts'], { stdio: 'inherit' })
process.exit(status ?? 1)
