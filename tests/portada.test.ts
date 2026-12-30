import { test } from 'node:test'
import assert from 'node:assert/strict'
import { armarCola, type AjusteBanner, type PiezaBanner, fotoDePortada, heroDePieza } from '../src/modules/home/banner-hero'
import { botonDePieza, filtrarPortada, fotoDeBannerPropio, iniciales, lineaDePieza, tarjetasDePortada, tintaDelEncabezado } from '../src/modules/home/portada'

/**
 * LA PORTADA DEL INICIO NUEVO (docs/rediseno/INICIO-IGUAL-A-LA-DEMO.md): nunca se pone texto sobre una imagen que ya lo trae, y
 * sin foto limpia la pieza no sale.
 */

const pieza = (extra: Partial<PiezaBanner> = {}): PiezaBanner => ({
  clave: 'PROMOCION:1', id: '1', origen: 'PROMOCION', companyId: 'c1',
  empresa: { nombre: 'El Horno', slug: 'horno', colorMarca: '#7a2a0c', rubro: 'RESTAURANTE', logo: null, categorias: ['comida'] },
  titulo: 'Pizza familiar', subtitulo: '', imagen: '/con-letras.jpg', imagenes: ['/con-letras.jpg'],
  precio: 'RD$399.00', precioAntes: 'RD$700.00', descuento: null, detalle: null, vence: null, publicadoEn: new Date('2026-12-01'),
  href: '/cliente/promociones/1', verbo: 'Pide', ...extra,
})

test('la imagen de una promoción no vale para la portada; la foto de un producto sí', () => {
  assert.equal(fotoDePortada(pieza()), null)
  assert.equal(fotoDePortada(pieza({ origen: 'CATALOGO', fotoLimpia: '/producto.jpg' })), '/producto.jpg')
})

test('sin foto limpia la pieza no sale en la portada; con ella lleva título, línea, botón y el color de la marca', () => {
  const armar = (p: PiezaBanner) => tarjetasDePortada(armarCola([p], new Map<string, AjusteBanner>(), new Date('2026-12-02')).map((e) => heroDePieza(e.pieza, e.plantilla, e.ajuste)))
  assert.equal(armar(pieza()).length, 0)
  const [t] = armar(pieza({ fotoLimpia: '/limpia.jpg' }))
  assert.deepEqual([t.foto, t.titulo, t.linea, t.boton, t.color, t.tinta], ['/limpia.jpg', 'Pizza familiar', 'RD$399, antes RD$700', 'Obtener', '#7a2a0c', 'claro'])
})

test('un banner propio de «Solo imagen» usa la foto limpia de su destino, salvo que la empresa confirme que la suya no tiene letras', () => {
  const base = { formato: 'SOLO_IMAGEN', imagenDelBanner: '/arte.jpg', fotoLimpiaDelDestino: null }
  assert.equal(fotoDeBannerPropio({ ...base, fotoSinLetras: false }), null)
  assert.equal(fotoDeBannerPropio({ ...base, fotoSinLetras: false, fotoLimpiaDelDestino: '/producto.jpg' }), '/producto.jpg')
  assert.equal(fotoDeBannerPropio({ ...base, fotoSinLetras: true }), '/arte.jpg')
  assert.equal(fotoDeBannerPropio({ ...base, formato: 'TEXTO_ENCIMA', fotoSinLetras: false }), '/arte.jpg')
})

test('la línea y el botón de una tarjeta automática', () => {
  const sin = { precio: null, precioAntes: null, descuento: null, vence: null }
  assert.equal(lineaDePieza({ ...sin, origen: 'CATALOGO', precio: 'RD$850.00' }), 'RD$850')
  assert.match(lineaDePieza({ ...sin, origen: 'PROMOCION', vence: new Date('2027-01-05T16:00:00Z') }), /^Hasta el 5 de enero$/)
  assert.equal(botonDePieza('CATALOGO', { servicio: true }), 'Reservar')
  assert.equal(botonDePieza('CATALOGO'), 'Ver')
  assert.equal(botonDePieza('OFERTA'), 'Obtener')
})

test('los filtros del Inicio también filtran la portada', () => {
  const t = (categorias: string[], esOferta: boolean) => ({ clave: categorias[0], foto: '/f', titulo: 't', linea: '', boton: 'Ver', letrasOscuras: false, logo: null, negocio: 'n', href: '/', color: '#000000', tinta: 'claro' as const, categorias, esOferta })
  const todas = [t(['comida'], true), t(['autos'], false)]
  assert.equal(filtrarPortada(todas, 'todo').length, 2)
  assert.deepEqual(filtrarPortada(todas, 'ofertas').map((x) => x.clave), ['comida'])
  assert.deepEqual(filtrarPortada(todas, 'autos').map((x) => x.clave), ['autos'])
})

test('las iniciales de un negocio sin logo', () => {
  assert.equal(iniciales('El Fogón'), 'EF')
  assert.equal(iniciales('Flores del Este'), 'FE')
  assert.equal(iniciales('Barbería 27'), 'B2')
  assert.equal(iniciales('Piel'), 'PI')
})

test('el texto del encabezado se lee sobre cualquier color que salga de una foto', () => {
  // Los de la demo se quedan como ella los pinta.
  for (const color of ['#B4540F', '#045E86', '#7A2A0C', '#1F5F78', '#4B1FD1']) assert.equal(tintaDelEncabezado(color), 'claro', color)
  assert.equal(tintaDelEncabezado('#A9DCC6'), 'oscuro')
  // Un tono medio o claro: en blanco no llegaría a 4,5 : 1.
  for (const color of ['#9E9E9E', '#4CAF50', '#E0A030', 'hsl(45 90% 55%)']) assert.equal(tintaDelEncabezado(color), 'oscuro', color)
})
