import qrcode from 'qrcode-generator'

// Spec 044: constancias y QR de mentira, armados aquí. No salen de una constancia real: el acomodo es el que se conoce de oídas, y los
// datos son inventados. La CURP y el domicilio están para probar que nunca salen del navegador.

export const RFC = 'EEMA800101AB1'
export const RFC_EMPRESA = 'TDE200101AB2'
/** Lo que la constancia trae y no debe aparecer en ninguna petición ni en la pantalla. */
export const SECRETOS = { curp: 'EEMA800101MNLJMR09', calle: 'CALLE INVENTADA', exterior: '4321', idCif: '99887766554' }

type Texto = [x: number, y: number, texto: string]
export const PERSONA: Texto[][] = [
  [
    [60, 760, 'CÉDULA DE IDENTIFICACIÓN FISCAL'], [330, 760, 'CONSTANCIA DE SITUACIÓN FISCAL'],
    [60, 735, RFC], [60, 722, 'Registro Federal de Contribuyentes'], [60, 700, `idCIF: ${SECRETOS.idCif}`],
    [60, 660, 'Datos de Identificación del Contribuyente:'],
    [60, 640, 'RFC:'], [220, 640, RFC],
    [60, 622, 'CURP:'], [220, 622, SECRETOS.curp],
    [60, 604, 'Nombre (s):'], [220, 604, 'MARÍA'],
    [60, 586, 'Primer Apellido:'], [220, 586, 'EJEMPLO'],
    [60, 568, 'Segundo Apellido:'], [220, 568, 'DEMO'],
    [60, 550, 'Fecha inicio de operaciones:'], [220, 550, '01 DE ENERO DE 2015'],
    [60, 532, 'Estatus en el padrón:'], [220, 532, 'ACTIVO'],
    [60, 514, 'Nombre Comercial:'],
    [60, 480, 'Datos del domicilio registrado'],
    [60, 460, 'Código Postal:64000'], [330, 460, 'Tipo de Vialidad: CALLE'],
    [60, 442, `Nombre de Vialidad: ${SECRETOS.calle}`], [330, 442, `Número Exterior: ${SECRETOS.exterior}`],
    [60, 40, 'Página [1] de [2]'],
  ],
  [
    [60, 760, 'Regímenes:'], [60, 740, 'Régimen'], [380, 740, 'Fecha Inicio'], [470, 740, 'Fecha Fin'],
    [60, 720, 'Régimen de las Personas Físicas con Actividades Empresariales y'], [380, 720, '01/01/2015'], [60, 708, 'Profesionales'],
    [60, 680, 'Obligaciones:'], [60, 660, 'Pago provisional mensual de ISR por arrendamiento'],
  ],
]

/** Un PDF mínimo con texto (Helvetica, WinAnsi). Sin páginas de texto (`[[]]`) es como un escaneo. */
export function pdfDe(paginas: Texto[][]): Buffer {
  const objetos: string[] = []
  const hijos = paginas.map((_, i) => `${4 + i * 2} 0 R`).join(' ')
  objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objetos[2] = `<< /Type /Pages /Kids [${hijos}] /Count ${paginas.length} >>`
  objetos[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  paginas.forEach((textos, i) => {
    const flujo = textos.map(([x, y, t]) => `BT /F1 9 Tf ${x} ${y} Td (${t.replace(/[\\()]/g, '\\$&')}) Tj ET`).join('\n')
    objetos[4 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`
    objetos[5 + i * 2] = `<< /Length ${Buffer.byteLength(flujo, 'latin1')} >>\nstream\n${flujo}\nendstream`
  })
  let pdf = '%PDF-1.4\n'
  const lugares: number[] = []
  objetos.forEach((o, n) => { lugares[n] = Buffer.byteLength(pdf, 'latin1'); pdf += `${n} 0 obj\n${o}\nendobj\n` })
  const xref = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objetos.length}\n0000000000 65535 f \n${lugares.slice(1).map((l) => `${String(l).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objetos.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(pdf, 'latin1')
}

export const urlDelSat = (rfc = RFC) => `https://siat.sat.gob.mx/app/qr/faces/pages/mobile/validadorqr.jsf?D1=10&D2=1&D3=${SECRETOS.idCif}_${rfc}`

/** Un QR como GIF (`data:`), con su margen blanco. */
export function qrDe(texto: string, celda = 6): { url: string; imagen: Buffer } {
  const qr = qrcode(0, 'M')
  qr.addData(texto)
  qr.make()
  const url = qr.createDataURL(celda, celda * 4)
  return { url, imagen: Buffer.from(url.split(',')[1]!, 'base64') }
}
