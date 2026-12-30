import type { components } from '../src/api/tipos'

// Spec 056 (E1): 248 titulares inventados para la lista de Caja, 31 con algún TAG moroso y 4 suspendidos. Los 25 primeros son los del diseño (05).
export type TitularFalso = components['schemas']['TitularFilaDto']
const N = ['Ana', 'Beto', 'Carla', 'Darío', 'Elena', 'Fabián', 'Gloria', 'Hugo', 'Inés', 'Jorge', 'Karla', 'Luis', 'María', 'Nadia', 'Óscar', 'Paula', 'Raúl', 'Sara', 'Tomás', 'Úrsula', 'Víctor', 'Yadira', 'Zoe']
const A = ['Ejemplo', 'Muestra', 'Prueba', 'Ficticio', 'Demo']
const CALLES = ['UNO-A', 'UNO-B', 'DOS-A']

export function titularFalso(x: Partial<TitularFalso> & Pick<TitularFalso, 'id' | 'nombre'>): TitularFalso {
  const tags = x.tags ?? ['10000001']
  const total = x.tagsTotal ?? tags.length
  return { tipo: 'residente', unidad: 'UNO-A-101', tagsTotal: total, tagsActivos: total, tagsMorosos: 0, tagsSuspendidos: 0, accesoPadresSuspendido: false, estado: total ? 'al_corriente' : 'sin_tag', ...x, tags: tags.slice(0, 2) }
}

export function titularesFalsos(): TitularFalso[] {
  return Array.from({ length: 248 }, (_, i) => {
    const cuantos = i === 15 ? 0 : [1, 2, 1, 3, 2, 1, 1, 2][i % 8]!
    const tipo = i % 11 === 6 ? 'escolar' as const : i % 13 === 9 ? 'proveedor' as const : 'residente' as const
    const moroso = [1, 7, 12, 13, 19].includes(i) || (i >= 26 && i < 52)
    const suspendido = !moroso && [10, 60, 61, 62].includes(i)
    const nombre = i < 25 ? `${N[Math.floor(i / 2)]} ${A[(i * 2 + (i % 2)) % 5]}` : `${N[13 + (i % 10)]} ${A[i % 5]} ${A[Math.floor(i / 10) % 5]}`
    return titularFalso({
      id: `t${String(i).padStart(3, '0')}`, nombre, tipo, unidad: tipo === 'residente' ? `${CALLES[i % 3]}-${101 + ((i * 7) % 24)}` : null,
      tags: Array.from({ length: cuantos }, (_, k) => String(10000004 + i * 37 + k)), tagsTotal: cuantos,
      ...(moroso ? { tagsMorosos: i === 1 ? 1 : cuantos, estado: 'moroso' as const } : suspendido ? { tagsSuspendidos: cuantos, estado: 'suspendido' as const } : i === 21 ? { estado: 'sin_pagos' as const } : {}),
    })
  })
}
