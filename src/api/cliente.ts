import createClient from 'openapi-fetch'
import type { paths } from './tipos'

// Un solo origen: nginx (y el proxy de Vite en desarrollo) lleva /api a la API.
// La cookie de sesión es HttpOnly y SameSite=Strict, así que va sola con `same-origin`.
export const api = createClient<paths>({ baseUrl: '/api/v1', credentials: 'same-origin' })
