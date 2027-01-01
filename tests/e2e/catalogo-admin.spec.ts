import { test, expect, type Page } from '@playwright/test'
import { cerrarPrisma, entrarComo, SESION_LOCAL_DISPONIBLE } from './supply-v2-sesion'
import { empresaCatalogo, itemSembrado, publicarSinDestacar, type EmpresaCatalogo } from './catalogo-arnes'
import { conDisenoNuevo } from './ficha-arnes'
import { botonDeEstado } from './panel-arnes'

/**
 * CATÁLOGO UNIFICADO · el panel de administración, de punta a punta (F1.2).
 *
 *   lista vacía → alta de un servicio simple → editar su precio → publicar →
 *   agregar una variante (aparece el selector) → quitar una (vuelve a precio
 *   único) → categoría → subir foto → filtros → se VE en la vitrina pública
 *
 * Y lo que NO debe pasar: abrir por URL un ítem de otra empresa, y entrar una
 * empresa que no tiene encendida la capacidad.
 *
 * Entra con una sesión firmada localmente (ver `supply-v2-sesion.ts`): no
 * necesita un proyecto de Supabase. Sin `SUPABASE_JWT_SECRET` se salta.
 *
 * NO prueba la subida real de fotos a Storage (no hay Storage en CI): prueba
 * que, sin él, la pantalla avisa y sigue viva.
 */

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3210'
const sufijo = Date.now().toString(36)
const NOMBRE = `Lavado completo E2E ${sufijo}`

/** Foto: sin Storage debe avisar y la pantalla sigue viva. */
async function fotoSinAlmacen(p: Page) {
  // ── Foto: sin Storage debe avisar y la pantalla sigue viva ────────────
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await p.locator('input[type=file]').first().setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png })
  // Elegir la foto abre el editor de encuadre (no sube nada todavía) y avisa de que 1×1 px se verá borrosa.
  await expect(p.getByRole('heading', { name: 'Encuadra tu foto' })).toBeVisible({ timeout: 15_000 })
  await expect(p.getByRole('status').filter({ hasText: 'borrosa' })).toBeVisible({ timeout: 15_000 })
  await p.getByRole('dialog').getByRole('button', { name: 'Subir foto' }).click()
  // Sin Storage la subida falla; el panel dice por qué (aquí el servidor no alcanza Supabase: «conectar») o, si no
  // sabe la causa, el aviso genérico. Lo que se exige es que avise y la pantalla siga viva, no el texto exacto.
  await expect(p.getByText(/No se pudo (subir la imagen|conectar con el almacenamiento)/).first()).toBeVisible({ timeout: 15_000 })
  await expect(p.getByText('Fotos', { exact: true }).first()).toBeVisible()
}

async function altaEnElDeSiempre(p: Page): Promise<string> {
  // ── Lista vacía y entrada de menú ─────────────────────────────────────
  await expect(p.getByRole('heading', { name: 'Catálogo' }).first()).toBeVisible()
  await expect(p.getByText('Todavía no tienes productos o servicios.')).toBeVisible()
  await expect(p.getByRole('link', { name: /^Catálogo/ }).first()).toBeVisible()

  // ── Alta de un servicio simple ────────────────────────────────────────
  await p.getByRole('link', { name: 'Nuevo producto o servicio' }).first().click()
  await p.waitForURL('**/admin/catalogo/nuevo')
  // Etiquetas del formulario nuevo (Campo): sin asterisco; lo opcional lleva «(opcional)».
  await p.getByLabel('Nombre', { exact: true }).fill(NOMBRE)
  await p.getByLabel('Descripción').fill('Exterior e interior')
  await p.getByLabel('Precio', { exact: true }).fill('500')
  await p.getByLabel('Costo').fill('200')
  await p.getByRole('button', { name: 'Crear' }).click()
  await p.waitForURL(/\/admin\/catalogo\/(?!nuevo)[^/]+$/, { timeout: 15_000 })
  const urlItem = p.url()
  await expect(p.getByText('Borrador').first()).toBeVisible()

  // Un ítem simple no habla de variantes: «Precio», sin nombre de variante.
  await expect(p.getByText('Variantes y precios')).toHaveCount(0)
  await expect(p.getByLabel('Nombre de la variante *')).toHaveCount(0)
  await expect(p.getByLabel('Precio *').first()).toHaveValue('500.00')

  // ── Editar el precio de la variante única ─────────────────────────────
  await p.getByLabel('Precio *').first().fill('650.50')
  await p.getByRole('button', { name: 'Guardar', exact: true }).first().click()
  await expect.poll(async () => {
    await p.reload()
    return p.getByLabel('Precio *').first().inputValue()
  }, { timeout: 15_000 }).toBe('650.50')

  // ── Publicar ──────────────────────────────────────────────────────────
  await publicarSinDestacar(p, p.getByRole('button', { name: 'Pausar' }))
  await p.reload()
  await expect(p.getByText('Publicado').first()).toBeVisible()
  await expect(p.getByRole('button', { name: 'Publicar' })).toHaveCount(0)

  // ── Agregar una variante: aparece el selector ─────────────────────────
  await p.getByRole('button', { name: /Tiene tallas, tamaños/ }).click()
  await p.getByLabel('Nombre de la variante *').fill('Premium')
  await p.getByLabel('Precio *').last().fill('900')
  await p.getByRole('button', { name: 'Agregar variante' }).click()
  await expect.poll(async () => {
    await p.reload()
    return p.getByText('Variantes y precios').count()
  }, { timeout: 15_000 }).toBe(1)
  await expect(p.getByText('Premium').first()).toBeVisible()
  await expect(p.getByText(/RD\$900\.00/)).toBeVisible()
  await expect(p.getByText(/RD\$650\.50/)).toBeVisible()
  // La variante original dejó de llamarse «Default» (nombre de sistema) y pasó a «Estándar».
  await expect(p.getByText('Estándar').first()).toBeVisible()

  // ── Quitar una: vuelve a precio único ─────────────────────────────────
  await p.getByRole('button', { name: 'Quitar la variante Premium' }).click()
  await p.getByRole('button', { name: 'Eliminar' }).click()
  await expect.poll(async () => {
    await p.reload()
    return p.getByText('Variantes y precios').count()
  }, { timeout: 15_000 }).toBe(0)

  // ── Categoría ─────────────────────────────────────────────────────────
  await p.getByPlaceholder('Nueva categoría').fill('Lavados')
  await p.getByRole('button', { name: 'Crear', exact: true }).click()
  await expect(p.getByText('Lavados').first()).toBeVisible({ timeout: 15_000 })
  await p.getByRole('button', { name: 'Guardar categorías' }).click()
  await expect.poll(async () => {
    await p.reload()
    return p.getByRole('checkbox').first().isChecked()
  }, { timeout: 15_000 }).toBe(true)

  await fotoSinAlmacen(p)
  return urlItem
}

/** Lo mismo, paso por paso, en el diseño nuevo: cada sección de la ficha es una pestaña y cada formulario, una pantalla. */
async function altaEnElNuevo(p: Page): Promise<string> {
  await expect(p.getByRole('heading', { name: 'Productos', level: 1 })).toBeVisible()
  await expect(p.getByText('Todavía no tienes nada a la venta. Agrega tu primer producto o servicio.')).toBeVisible()
  await expect(p.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Productos' })).toBeVisible()

  // ── Alta de un servicio simple, como borrador ─────────────────────────
  await p.getByRole('link', { name: 'Agregar', exact: true }).click()
  await p.waitForURL('**/admin/catalogo/nuevo')
  await p.getByText('Se reserva con hora').click()
  await expect(p.getByRole('radio', { name: /^Servicio/ })).toBeChecked()
  await p.getByLabel('Nombre', { exact: true }).fill(NOMBRE)
  await p.getByLabel('Descripción').fill('Exterior e interior')
  await p.getByLabel('Precio en RD$', { exact: true }).fill('500')
  await p.getByLabel('Costo en RD$').fill('200')
  await p.getByRole('button', { name: 'Guardar como borrador' }).click()
  await p.waitForURL(/\/admin\/catalogo\/(?!nuevo)[^/]+$/, { timeout: 15_000 })
  const urlItem = p.url()
  await expect(p.getByText('Borrador: solo lo ve tu equipo.')).toBeVisible()
  const precio = p.getByLabel('Precio en RD$', { exact: true })
  await expect(precio).toHaveValue('500.00')
  // Un ítem simple no habla de variantes.
  await expect(p.getByLabel('Tallas, colores o tamaños')).toHaveCount(0)

  // ── Editar el precio ──────────────────────────────────────────────────
  await precio.fill('650.50')
  await p.getByRole('button', { name: 'Guardar cambios' }).first().click()
  await expect.poll(async () => {
    await p.reload()
    return precio.inputValue()
  }, { timeout: 15_000 }).toBe('650.50')

  // ── Publicar ──────────────────────────────────────────────────────────
  await publicarSinDestacar(p, botonDeEstado(p, 'Pausar'))
  await p.reload()
  await expect(p.getByText('Publicado: lo ven todos en tu tienda y en el Marketplace.')).toBeVisible()
  await expect(botonDeEstado(p, 'Publicar')).toHaveCount(0)

  // ── Agregar una variante: la original deja de ser «Única» y pasa a «Estándar» ──
  const fila = (nombre: string) => p.getByRole('table', { name: 'Variantes y precios' }).getByRole('row', { name: new RegExp(`^${nombre}`) })
  await p.goto(`${urlItem}?ver=variantes`)
  await expect(fila('Única')).toBeVisible()
  await p.getByRole('link', { name: 'Agregar variante' }).click()
  await p.getByLabel('Nombre de la variante').fill('Premium')
  await p.getByLabel('Precio en RD$', { exact: true }).fill('900')
  await p.getByRole('button', { name: 'Guardar variante' }).click()
  await expect(fila('Premium')).toContainText('RD$900', { timeout: 15_000 })
  await expect(fila('Estándar')).toContainText('RD$650.50')

  // ── Quitar una: vuelve a precio único ─────────────────────────────────
  await p.getByRole('link', { name: 'Editar la variante Premium' }).click()
  await p.getByRole('button', { name: 'Quitar la variante Premium' }).click()
  await p.getByRole('alertdialog').or(p.getByRole('dialog')).getByRole('button', { name: 'Quitar variante' }).click()
  await expect(fila('Premium')).toHaveCount(0, { timeout: 15_000 })
  await expect(fila('Estándar')).toContainText('RD$650.50')

  // ── Categoría: al crearla desde el producto, queda puesta ─────────────
  await p.goto(urlItem)
  await p.getByRole('link', { name: 'Nueva categoría' }).click()
  await p.getByLabel('Nombre de la nueva categoría').fill('Lavados')
  await p.getByRole('button', { name: 'Crear', exact: true }).click()
  await expect(p.getByRole('button', { name: 'Quitar la categoría Lavados' })).toBeVisible({ timeout: 15_000 })

  await p.goto(`${urlItem}?ver=fotos`)
  await fotoSinAlmacen(p)
  return urlItem
}

test.describe('Catálogo unificado · panel', () => {
  test.describe.configure({ mode: 'serial' })
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere SUPABASE_JWT_SECRET, DATABASE_URL y NEXT_PUBLIC_SUPABASE_URL para firmar sesiones')
    test.skip(testInfo.project.name !== 'escritorio', 'el recorrido completo corre una vez, en escritorio')
  })
  test.afterAll(async () => {
    await cerrarPrisma()
  })

  let con: EmpresaCatalogo
  let sin: EmpresaCatalogo
  let itemAjeno: { id: string }

  test('prepara dos empresas: una con la capacidad y otra sin ella', async () => {
    con = await empresaCatalogo(sufijo, 'admin', { capacidad: true })
    sin = await empresaCatalogo(sufijo, 'sin', { capacidad: false })
    itemAjeno = await itemSembrado(sin.id, { name: `SECRETO ajeno ${sufijo}`, slug: `secreto-${sufijo}`, variantes: [{ name: 'Default', sku: `SEC-${sufijo}`, price: 999, porDefecto: true }] })
    expect(con.id).not.toBe(sin.id)
  })

  test('alta → precio → publicar → variantes → categoría → foto → filtros → vitrina pública', async ({ browser }) => {
    test.setTimeout(180_000)
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    const errores: string[] = []
    p.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`))
    p.on('console', (m) => {
      if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errores.push(`console: ${m.text()}`)
    })
    await entrarComo(ctx, 'catalogoConCapacidad', BASE, con.id)

    // ── Del alta a la foto: las mismas pruebas, con los botones de cada diseño ──
    await p.goto('/admin/catalogo')
    await expect(p).toHaveURL(/\/admin\/catalogo$/)
    const nuevo = await conDisenoNuevo(p)
    const urlItem = await (nuevo ? altaEnElNuevo(p) : altaEnElDeSiempre(p))

    // ── Filtros de la lista ───────────────────────────────────────────────
    await p.goto('/admin/catalogo?q=lavado&estado=ACTIVE')
    await expect(p.getByText(NOMBRE).first()).toBeVisible()
    await p.goto('/admin/catalogo?estado=ARCHIVED')
    await expect(p.getByText(NOMBRE)).toHaveCount(0)
    await p.goto('/admin/catalogo?estado=<script>&tipo=xx')
    await expect(p.getByRole('heading', { name: nuevo ? 'Productos' : 'Catálogo' }).first()).toBeVisible()

    // ── Lo publicado desde el panel SE VE en la vitrina pública ───────────
    // Es la prueba de que el panel invalida la caché del marketplace: se mira
    // con un visitante anónimo, otro contexto, sin sesión.
    const anonimo = await browser.newContext()
    const pub = await anonimo.newPage()
    await expect.poll(async () => {
      await pub.goto(`/empresas/${con.slug}`)
      return pub.getByText(NOMBRE).count()
    }, { timeout: 20_000, intervals: [500, 1000, 2000] }).toBeGreaterThan(0)
    // `.first()`: en la respuesta en streaming hay un instante con el bloque duplicado y oculto (ver docs/PRUEBAS-E2E.md).
    // Un lavado es un SERVICIO: va en la sección «Servicios» de la vitrina.
    await expect(pub.locator('#servicios').first()).toBeVisible()
    // …y en el descubrimiento entre empresas (lista sin filtros) y en el inicio.
    await expect.poll(async () => {
      await pub.goto('/catalogo')
      return pub.getByText(NOMBRE).count()
    }, { timeout: 20_000, intervals: [500, 1000, 2000] }).toBeGreaterThan(0)
    await expect.poll(async () => {
      await pub.goto('/')
      return pub.getByText(NOMBRE).count()
    }, { timeout: 20_000, intervals: [500, 1000, 2000] }).toBeGreaterThan(0)
    await pub.goto(`/empresas/${con.slug}`)
    await pub.getByRole('link', { name: new RegExp(NOMBRE) }).first().click()
    await expect(pub.getByRole('heading', { level: 1, name: NOMBRE })).toBeVisible()
    const urlFicha = pub.url()
    await expect(pub.getByText(/RD\$650\.50/).first()).toBeVisible()
    // El costo del panel NUNCA llega al público.
    expect(await pub.content()).not.toContain('200.00')
    await anonimo.close()

    // ── Pausarlo desde el panel lo saca de la vitrina ─────────────────────
    await p.goto(urlItem)
    await botonDeEstado(p, 'Pausar').click()
    await expect(botonDeEstado(p, nuevo ? 'Reanudar' : 'Publicar')).toBeVisible({ timeout: 15_000 })
    const anonimo2 = await browser.newContext()
    const pub2 = await anonimo2.newPage()
    await expect.poll(async () => {
      await pub2.goto(`/empresas/${con.slug}`)
      return pub2.getByText(NOMBRE).count()
    }, { timeout: 20_000, intervals: [500, 1000, 2000] }).toBe(0)
    await expect.poll(async () => {
      await pub2.goto('/catalogo')
      return pub2.getByText(NOMBRE).count()
    }, { timeout: 20_000, intervals: [500, 1000, 2000] }).toBe(0)
    // …y la FICHA del ítem también: antes seguía sirviéndose hasta 2 minutos (no pasaba por el tag del marketplace).
    // (La respuesta sale en streaming: el estado HTTP ya es 200 cuando Next decide «no encontrado»; lo que cambia es la página.)
    await expect.poll(async () => {
      await pub2.goto(urlFicha)
      return pub2.getByRole('heading', { level: 1, name: NOMBRE }).count()
    }, { timeout: 20_000, intervals: [500, 1000, 2000] }).toBe(0)
    await anonimo2.close()

    expect(errores, `errores de consola o de página:\n${errores.join('\n')}`).toEqual([])
    await ctx.close()
  })

  test('aislamiento: un ítem de otra empresa no se abre ni se lista', async ({ browser }) => {
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await entrarComo(ctx, 'catalogoConCapacidad', BASE, con.id)

    const vista = async (id: string) => {
      await p.goto(`/admin/catalogo/${id}`)
      const texto = (await p.locator('body').innerText()).replace(/\s+/g, ' ')
      return {
        // Booleano y no el número: durante el streaming hay 1 o 2 metas según el instante.
        noindex: (await p.locator('meta[name=robots][content*=noindex]').count()) > 0,
        fuga: /SECRETO|999/.test(texto),
        formulario: await p.getByLabel('Nombre', { exact: true }).count(),
      }
    }
    const ajeno = await vista(itemAjeno.id)
    const inexistente = await vista('cinexistente000000000000')
    expect(ajeno.noindex).toBe(true)
    expect(ajeno.fuga).toBe(false)
    expect(ajeno.formulario).toBe(0)
    // Indistinguible de un id inventado: no revela que existe.
    expect(ajeno).toEqual(inexistente)

    await p.goto('/admin/catalogo')
    await expect(p.getByText(/SECRETO/)).toHaveCount(0)
    await ctx.close()
  })

  test('una empresa SIN la capacidad no entra a /admin/catalogo ni ve la entrada de menú', async ({ browser }) => {
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await entrarComo(ctx, 'catalogoSinCapacidad', BASE, sin.id)
    await p.goto('/admin/catalogo')
    await expect(p).not.toHaveURL(/\/admin\/catalogo$/)
    // Por su dirección, no solo por su nombre: cada diseño la llama distinto.
    await expect(p.locator('nav a[href="/admin/catalogo"]')).toHaveCount(0)
    await expect(p.getByRole('link', { name: /^Catálogo$/ })).toHaveCount(0)
    await ctx.close()
  })
})
