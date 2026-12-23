/**
 * BUSCAR UNA PLAZA Y ENCONTRAR A QUIEN ESTÁ EN ELLA · contra PostgreSQL real.
 *
 * El defecto que cierra: el buscador miraba nombre, descripción, ciudad… pero no la dirección de las sucursales, y
 * distinguía acentos. Quien escribía el nombre de una plaza no encontraba al negocio que la tiene en su dirección.
 *
 * Se fijan los dos buscadores de empresas: el del cliente (web y app, `buscarUnificado`) y el público/explorar
 * (`getCompaniesPublic`). Y lo que NO puede salir: sucursales apagadas u ocultas del mapa y empresas fuera de la vitrina.
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { getCompaniesPublic } from '../../src/modules/marketplace/queries'
import { buscarUnificado } from '../../src/modules/cliente/actions'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
after(async () => {
  await prisma.$disconnect()
})

type Extra = {
  nombre?: string
  isPublished?: boolean
  esDemo?: boolean
  sucursal?: { nombre?: string; direccion?: string; sectorTexto?: string; activa?: boolean; mostrarEnMapa?: boolean }
}

async function empresa(etiqueta: string, extra: Extra = {}) {
  const c = await prisma.company.create({
    data: {
      name: extra.nombre ?? `Negocio ${etiqueta}`,
      slug: `direccion-${etiqueta}-${randomUUID().slice(0, 8)}`,
      type: 'otro',
      isPublished: extra.isPublished ?? true,
      esDemo: extra.esDemo ?? false,
    },
    select: { id: true },
  })
  if (extra.sucursal) {
    await prisma.sucursal.create({
      data: { companyId: c.id, nombre: 'Sucursal principal', ...extra.sucursal },
    })
  }
  return c.id
}

/** Lo que ve quien busca `q`, en los dos buscadores. Deben coincidir. */
async function encontradas(q: string) {
  const publico = (await getCompaniesPublic({ search: q, limit: 100 })).map((c) => c.id).sort()
  const cliente = await buscarUnificado(q, {
    supabaseId: randomUUID(),
    email: `quien-busca-${sufijo}@prueba.test`,
    metadata: { role: 'CLIENTE', dbUserId: 'nadie' },
  })
  assert.ok(!('error' in cliente), 'el buscador del cliente falló')
  const enApp = (cliente.empresas ?? []).map((c) => c.id).sort()
  assert.deepEqual(enApp, publico, `los dos buscadores no coinciden para «${q}»`)
  return publico
}

test('la plaza escrita en la dirección de la sucursal, sin tildes ni mayúsculas', async () => {
  const dentro = await empresa('dentro', { sucursal: { direccion: `Plaza Águila ${sufijo}, local 4` } })
  await empresa('otra-calle', { sucursal: { direccion: `Calle Duarte ${sufijo}` } })

  assert.deepEqual(await encontradas(`plaza aguila ${sufijo}`), [dentro])
  assert.deepEqual(await encontradas(`PLAZA ÁGUILA ${sufijo.toUpperCase()}`), [dentro])
  // La tilde pegada como marca aparte (NFD) es la misma letra.
  assert.deepEqual(await encontradas(`Águila ${sufijo}`.normalize('NFD')), [dentro])
})

test('también por el nombre de la sucursal y por su sector', async () => {
  const porNombre = await empresa('suc', { sucursal: { nombre: `Sambil Ñandú ${sufijo}` } })
  const porSector = await empresa('sector', { sucursal: { sectorTexto: `Piantini Álamo ${sufijo}` } })

  assert.deepEqual(await encontradas(`sambil nandu ${sufijo}`), [porNombre])
  assert.deepEqual(await encontradas(`alamo ${sufijo}`), [porSector])
})

test('el nombre del negocio tampoco distingue acentos', async () => {
  const id = await empresa('panaderia', { nombre: `Panadería Núñez ${sufijo}` })
  assert.deepEqual(await encontradas(`panaderia nunez ${sufijo}`), [id])
})

test('no salen sucursales apagadas u ocultas ni empresas fuera de la vitrina', async () => {
  const direccion = `Plaza Escondida ${sufijo}`
  await empresa('apagada', { sucursal: { direccion, activa: false } })
  await empresa('oculta', { sucursal: { direccion, mostrarEnMapa: false } })
  await empresa('sin-publicar', { isPublished: false, sucursal: { direccion } })
  await empresa('demo', { esDemo: true, sucursal: { direccion } })

  assert.deepEqual(await encontradas(direccion), [])
})

test('los comodines de la base se buscan como texto, no como comodín', async () => {
  await empresa('comodin', { sucursal: { direccion: `Plaza Norte ${sufijo}` } })

  assert.deepEqual(await encontradas(`plaza%${sufijo}`), [])
  assert.deepEqual(await encontradas(`plaza_norte ${sufijo}`), [])
})
