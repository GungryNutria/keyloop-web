// Spec 056 (D5): las 31 frases de reserva del diseño (docs/diseno/056, §6). Hoy son las únicas; la del día llega con la entrega E5.

export const FRASES: readonly string[] = [
  'Un cobro bien hecho hoy es una aclaración menos mañana.',
  'Empieza por lo más fácil: ya llevas uno.',
  'Un saludo cuesta un segundo y cambia la fila entera.',
  'La calma también atiende.',
  'Lo que anotas hoy, mañana no lo tienes que recordar.',
  'Revisar dos veces es más rápido que corregir una.',
  'Una cosa a la vez también es avanzar.',
  'Quien pregunta a tiempo se ahorra una vuelta.',
  'Hoy alguien va a salir de aquí con un problema resuelto.',
  'El orden de la mañana se nota en el corte de la tarde.',
  'Ir paso a paso es una forma de ir rápido.',
  'Escuchar bien es la mitad de la respuesta.',
  'Cada día sabes un poco más que ayer.',
  'Un detalle cuidado vale por diez disculpas.',
  'Si algo salió bien, apúntalo: se puede repetir.',
  'Pedir ayuda también es resolver.',
  'Lo constante le gana a lo perfecto.',
  'Termina lo que empezaste antes de abrir lo siguiente.',
  'La confianza se junta de ticket en ticket.',
  'Una buena explicación evita tres llamadas.',
  'Hoy no tiene que ser perfecto; tiene que quedar claro.',
  'Tu forma de atender es lo que la gente recuerda.',
  'Respira, lee otra vez y sigue.',
  'Las cuentas claras empiezan contigo.',
  'Un equipo se nota cuando alguien pregunta: ¿te ayudo?',
  'Lo difícil se vuelve rutina cuando lo haces con cuidado.',
  'El mejor momento para aclarar una duda es ahora.',
  'Decir «lo reviso» y revisarlo vale mucho.',
  'Avanzar poco sigue siendo avanzar.',
  'Deja la caja como te gustaría encontrarla.',
  'Gracias por lo que haces cuando nadie lo ve.',
]

/** La misma para todos: el número de día de `hoy` (el de la privada, "2026-12-29") módulo 31. Sin `hoy`, la primera. */
export const fraseDeReserva = (hoy: string | undefined): string => FRASES[hoy ? Number(hoy.slice(8, 10)) % FRASES.length : 0]!
