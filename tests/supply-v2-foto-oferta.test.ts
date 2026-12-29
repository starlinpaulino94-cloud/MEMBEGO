import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { rutaOfertaSupply } from '../src/lib/storage-rutas'
import { OfertaMembegoCard } from '../src/components/supply-v2/oferta-membego-card'
import type { MarketplaceSupplyOffer } from '../src/modules/supply-v2/marketplace/read-model'

/** Las Ofertas MembeGo se anunciaban sin foto: ni se podía poner ni se pintaba. */

const oferta = (image: string | null) =>
  ({
    id: 'o1',
    title: 'Masaje de prueba',
    image,
    href: '/promociones/membego/masaje',
    publicPrice: '2000.00',
    salePrice: '1500.00',
    savings: '500.00',
    discountPercentage: 25,
    currency: 'DOP',
    comercial: { modo: 'MEMBEGO_OFFER', etiqueta: 'Oferta MembeGo', lineaVendedor: 'Ofrecido por MembeGo', lineaCanje: 'Canje en el negocio' },
  }) as unknown as MarketplaceSupplyOffer

const pintar = (image: string | null) => renderToStaticMarkup(createElement(OfertaMembegoCard, { oferta: oferta(image) }))

test('la tarjeta pinta la foto de la oferta cuando la tiene, y un icono cuando no', () => {
  assert.match(pintar('/demo-fotos/demo-bellavita/promo-masaje.webp'), /<img[^>]+promo-masaje/)
  assert.doesNotMatch(pintar(null), /<img/)
})

test('la foto se guarda en la carpeta de la oferta y no admite salirse de ella', () => {
  assert.equal(rutaOfertaSupply('of_1', 'a.webp'), 'supply-ofertas/of_1/a.webp')
  assert.throws(() => rutaOfertaSupply('', 'a.webp'))
  assert.throws(() => rutaOfertaSupply('../x', 'a.webp'))
})

test('subir y quitar la foto exigen el permiso de gestionar ofertas', () => {
  const src = readFileSync(join(process.cwd(), 'src/modules/supply-v2/actions-ofertas.ts'), 'utf8')
  for (const nombre of ['subirFotoOfertaAction', 'quitarFotoOfertaAction']) {
    const cuerpo = src.slice(src.indexOf(`function ${nombre}(`)).split('\nexport ')[0] ?? ''
    assert.ok(src.includes(`function ${nombre}(`), `falta ${nombre}`)
    assert.match(cuerpo, /exigirPermisoSupplyV2\('SUPPLY_V2_OFFER_MANAGE'\)/)
  }
})
