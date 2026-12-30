import { expect, test, type BrowserContext } from '@playwright/test'
import { asegurarUsuario, cookieDeSesion, cerrarPrisma, prismaDeArnes, SESION_LOCAL_DISPONIBLE } from './supply-v2-sesion'

/**
 * EL RECORRIDO DE CERO A LA HOJA DE PAGO, contando toques (Fase 2 · tarjeta 2.6).
 *
 * Falla si volver a comprar exige más de UN toque («Obtener») o, en un carwash sin vehículo, más de DOS (el tipo), o si
 * hace falta cargar otra página para llegar a la hoja de pago. El cobro no se ejercita: necesita la pasarela real.
 */

const SUFIJO = Date.now().toString(36)

test.afterAll(async () => {
  await cerrarPrisma()
})

async function empresa(etiqueta: string, type: 'restaurante' | 'carwash') {
  const db = prismaDeArnes()
  const slug = `recorrido-${etiqueta}-${SUFIJO}-${Math.random().toString(36).slice(2, 6)}`
  const c = await db.company.create({
    data: { name: `Recorrido ${etiqueta} ${SUFIJO}`, slug, type, isPublished: true },
    select: { id: true },
  })
  await db.plan.create({ data: { companyId: c.id, nombre: 'Plan Recorrido', precio: 800, vigenciaDias: 30, lavadosIncluidos: 4 } })
  if (type === 'carwash') await db.tipoVehiculo.create({ data: { companyId: c.id, nombre: 'Sedán' } })
  return { companyId: c.id, slug }
}

/** Una persona con sesión y sin ficha en ningún negocio. */
async function entrarSinFicha(context: BrowserContext, baseURL: string) {
  const usuario = await asegurarUsuario('recorridoCliente')
  const cookie = await cookieDeSesion(usuario)
  await context.addCookies([{ ...cookie, url: baseURL, httpOnly: false, sameSite: 'Lax' }])
  return usuario
}

for (const [rubro, toques] of [
  ['restaurante', 1],
  ['carwash', 2],
] as const) {
  test(`de la página de un ${rubro} nuevo a la hoja de pago en ${toques} toque(s), sin cambiar de página`, async ({
    page,
    context,
    baseURL,
  }) => {
    test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere sesiones firmadas localmente (docs/PRUEBAS-E2E.md)')
    const e = await empresa(rubro, rubro)
    await entrarSinFicha(context, baseURL!)

    await page.goto(`/cliente/empresas/${e.slug}`)
    const url = page.url()
    let dados = 0

    await page.getByRole('button', { name: 'Obtener' }).click()
    dados++
    if (rubro === 'carwash') {
      await page.getByRole('button', { name: /Sedán/ }).click()
      dados++
    }

    const hoja = page.getByRole('dialog', { name: 'Completa tu compra' })
    await expect(hoja).toBeVisible()
    await expect(hoja.getByText('Total a pagar')).toBeVisible()
    expect(dados).toBe(toques)
    expect(page.url()).toBe(url)

    const compra = await prismaDeArnes().membership.findMany({ where: { companyId: e.companyId } })
    expect(compra.map((m) => m.estado)).toEqual(['PENDIENTE'])
  })
}

test('elegir un plan desde su página deja abierta la hoja de pago, y volver a elegirlo no crea otra membresía', async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere sesiones firmadas localmente (docs/PRUEBAS-E2E.md)')
  const db = prismaDeArnes()
  const e = await empresa('plan', 'restaurante')
  const plan = await db.plan.findFirstOrThrow({ where: { companyId: e.companyId } })
  await entrarSinFicha(context, baseURL!)
  const elegir = page.getByRole('button', { name: 'Elegir este plan' })
  const hoja = page.getByRole('dialog', { name: 'Completa tu compra' })
  const membresias = () => db.membership.findMany({ where: { companyId: e.companyId }, select: { id: true, estado: true, planId: true } })

  // Cliente nuevo: la página ya sabe que hay una membresía pendiente (se volvió a pintar) y la hoja sigue abierta.
  await page.goto(`/cliente/planes/${plan.id}`)
  await elegir.click()
  await expect(page.getByText('Ya tienes una membresía aquí')).toBeAttached()
  await expect(hoja.getByText('Total a pagar')).toBeVisible()
  const compra = await membresias()
  expect(compra).toEqual([{ id: expect.any(String), estado: 'PENDIENTE', planId: plan.id }])

  // Cliente que vuelve otro día con la membresía pendiente: el mismo botón abre el pago de esa misma compra.
  await page.goto(`/cliente/planes/${plan.id}`)
  await expect(page.getByRole('link', { name: 'Ver mi membresía' })).toBeVisible()
  await elegir.click()
  await expect(hoja.getByText('Total a pagar')).toBeVisible()
  expect(await membresias()).toEqual(compra)

  // Al enviar el comprobante o aprobarse la tarjeta la página se vuelve a pintar: la hoja sigue ahí para decir que se recibió.
  for (const estado of ['PENDIENTE_PAGO', 'ACTIVA'] as const) {
    await db.membership.update({ where: { id: compra[0].id }, data: { estado } })
    await page.evaluate(() => (window as unknown as { next: { router: { refresh(): void } } }).next.router.refresh())
    await expect(page.getByText(estado === 'ACTIVA' ? 'Ya tienes este plan' : /está en estado\s+pendiente_pago/)).toBeAttached()
    await expect(hoja.getByText('Total a pagar')).toBeVisible()
  }
  // Y quien ya la pagó no ve el botón de comprarla otra vez.
  await page.goto(`/cliente/planes/${plan.id}`)
  await expect(page.getByText('Ya tienes este plan')).toBeVisible()
  await expect(elegir).toBeHidden()
})

test('registrarse por el enlace de un carwash son dos pasos y solo pide el tipo de vehículo', async ({ page }) => {
  test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere la base de pruebas')
  const e = await empresa('registro', 'carwash')

  await page.goto(`/registro/${e.slug}`)
  await expect(page.getByText(/paso 1 de 2/i)).toBeVisible()
  await page.locator('#nombre').fill('Persona Recorrido')
  await page.locator('#email').fill(`recorrido-${SUFIJO}@membego.test`)
  await page.locator('#password').fill('secreta123')
  await page.locator('#telefono').fill('809-555-0000')
  await page.getByRole('button', { name: /continuar/i }).click()

  await expect(page.getByText(/paso 2 de 2/i)).toBeVisible()
  await expect(page.getByRole('radio', { name: /Sedán/ })).toBeVisible()
  await expect(page.locator('#marca, #modelo, #anio, #color, #placa')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /crear mi cuenta/i })).toBeVisible()
})

test('la barra separa el Marketplace de Mis negocios, y cada negocio se abre desde su fila', async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere sesiones firmadas localmente (docs/PRUEBAS-E2E.md)')
  const e = await empresa('barra', 'restaurante')
  const usuario = await entrarSinFicha(context, baseURL!)
  await prismaDeArnes().companyFollow.create({ data: { userId: usuario.id, companyId: e.companyId } })
  // En el teléfono es la barra de abajo; en escritorio, la fila de pestañas.
  const barra = page.getByRole('navigation', { name: /Navegación principal|Secciones/ })

  await page.goto('/cliente/inicio')
  await barra.getByRole('link', { name: 'Marketplace' }).click()
  await expect(page).toHaveURL(/\/cliente\/explorar\?ver=ofertas$/)
  const pestanas = page.getByRole('navigation', { name: 'Qué explorar' })
  await expect(pestanas.getByRole('link')).toHaveText(['Ofertas', 'Negocios'])

  await barra.getByRole('link', { name: 'Mis negocios' }).click()
  await expect(page.getByRole('heading', { name: 'Mis negocios' })).toBeVisible()
  const fila = page.getByRole('link', { name: new RegExp(`Recorrido barra ${SUFIJO}`) })
  await expect(fila).toContainText('La sigues · planes desde')
  await fila.click()
  await expect(page).toHaveURL(new RegExp(`/cliente/empresas/${e.slug}$`))
})

test('en la página del negocio, «Seguir» abre sus ofertas reservadas y se reserva allí mismo', async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere sesiones firmadas localmente (docs/PRUEBAS-E2E.md)')
  const db = prismaDeArnes()
  const e = await empresa('tienda', 'restaurante')
  const titulo = `Solo clientes ${SUFIJO}`
  await db.promocion.create({
    data: {
      companyId: e.companyId,
      titulo,
      descripcion: 'x',
      visibilidad: 'privada',
      vigenciaDesde: new Date(Date.now() - 86_400_000),
      vigenciaHasta: new Date(Date.now() + 30 * 86_400_000),
    },
  })
  const jornada = [{ desde: '00:00', hasta: '23:00' }]
  await db.agendaConfig.create({
    data: { companyId: e.companyId, activa: true, horarios: Object.fromEntries(['0', '1', '2', '3', '4', '5', '6'].map((d) => [d, jornada])) },
  })
  const usuario = await entrarSinFicha(context, baseURL!)

  await page.goto(`/cliente/empresas/${e.slug}`)
  // Dentro de <main>: mientras llega la página, Next la arma en un contenedor oculto aparte.
  const main = page.getByRole('main')
  await expect(main.getByText('1 oferta solo para quienes siguen este negocio')).toBeVisible()
  await expect(main.getByText(titulo)).toHaveCount(0)
  await main.locator('#ofertas').getByRole('button', { name: 'Seguir empresa' }).click()
  await expect(main.locator('#ofertas').getByText(titulo)).toBeVisible()
  await expect(main.getByText(/solo para quienes siguen/)).toHaveCount(0)
  await expect(main.getByText('La sigues · planes desde')).toBeVisible()

  // Se reserva en ESTE negocio aunque la sesión no lo tenga como activo.
  await main.locator('#citas').getByRole('link', { name: 'Reservar cita' }).click()
  await expect(page).toHaveURL(new RegExp(`/cliente/citas\\?empresa=${e.slug}`))
  await page.getByRole('button', { name: /^Reservar a las / }).and(page.locator(':not([disabled])')).first().click()
  await page.getByRole('dialog').getByRole('button', { name: /confirmar|reservar/i }).click()
  await expect.poll(() => db.cita.count({ where: { companyId: e.companyId, cliente: { supabaseId: usuario.supabaseId } } })).toBe(1)
})
