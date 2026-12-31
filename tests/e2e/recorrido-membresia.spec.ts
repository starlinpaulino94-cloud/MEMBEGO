import { expect, test, type BrowserContext } from '@playwright/test'
import { diaLocal } from '../../src/modules/reportes/rango'
import { asegurarUsuario, cookieDeSesion, cerrarPrisma, prismaDeArnes, SESION_LOCAL_DISPONIBLE } from './supply-v2-sesion'
import { conDisenoNuevo } from './ficha-arnes'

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
    let dados = 0
    // En la tienda de la demo la membresía es una tarjeta que abre su plan, y se une en él.
    const nuevo = await conDisenoNuevo(page)
    if (nuevo) {
      await page.getByRole('tab', { name: 'Membresías' }).click()
      await page.getByRole('link', { name: /Plan Recorrido/ }).click()
      await expect(page).toHaveURL(/\/cliente\/planes\//)
      // El tipo de vehículo se elige en la misma página y el botón dice lo que se paga; el pago es su propia pantalla.
      if (rubro === 'carwash') await page.getByText('Sedán', { exact: true }).click()
      await page.getByRole('button', { name: 'Unirme por RD$800' }).click()
      await expect(page).toHaveURL(/\/membresia\//)
      await expect(page.getByRole('heading', { name: 'Completar pago' })).toBeVisible()
      await expect(page.getByText('¿Cómo quieres pagar?')).toBeVisible()
      await expect(page.getByText('RD$800').first()).toBeVisible()
      const pedida = await prismaDeArnes().membership.findMany({ where: { companyId: e.companyId } })
      expect(pedida.map((m) => m.estado)).toEqual(['PENDIENTE'])
      return
    }
    const url = page.url()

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
  // El diseño nuevo (detrás del interruptor) le llama «Explorar».
  await barra.getByRole('link', { name: /^(Marketplace|Explorar)$/ }).click()
  // Hoy entra por las ofertas, con sus dos pestañas. El diseño nuevo entra por la portada de la demo, con los negocios a la vista.
  await expect(page).toHaveURL(/\/cliente\/explorar(\?ver=ofertas)?$/)
  const nuevo = !page.url().includes('ver=ofertas')
  if (nuevo) await expect(page.getByRole('heading', { name: 'Negocios' })).toBeVisible()
  else await expect(page.getByRole('navigation', { name: 'Qué explorar' }).getByRole('link')).toHaveText(['Ofertas', 'Negocios'])

  // Con el diseño nuevo «Mis negocios» ya no está en la barra: está en «Cuenta», detrás de «Ver todo».
  const directo = barra.getByRole('link', { name: 'Mis negocios' })
  if (await directo.count()) await directo.click()
  else {
    await barra.getByRole('link', { name: 'Cuenta' }).click()
    await page.getByRole('link', { name: 'Ver todo' }).click()
    await page.getByRole('main').getByRole('link', { name: /^Mis negocios/ }).click()
  }
  await expect(page.getByRole('heading', { name: 'Mis negocios' })).toBeVisible()
  const fila = page.getByRole('link', { name: new RegExp(`Recorrido barra ${SUFIJO}`) })
  await expect(fila).toContainText(nuevo ? 'Lo sigues' : 'La sigues · planes desde')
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
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible()
  const nuevo = await conDisenoNuevo(page)
  await expect(main.getByText(titulo)).toHaveCount(0)
  if (nuevo) {
    // Antes de seguir se dice qué datos verá el negocio; al seguir, la promoción reservada aparece en «Productos».
    await expect(main.getByText(/podrá ver tu nombre, teléfono y correo/)).toBeVisible()
    await main.getByRole('button', { name: 'Seguir', exact: true }).click()
    await expect(main.getByRole('button', { name: 'Siguiendo' })).toBeVisible()
    await expect(main.getByText(titulo)).toBeVisible()
  } else {
    await expect(main.getByText('1 oferta solo para quienes siguen este negocio')).toBeVisible()
    await main.locator('#ofertas').getByRole('button', { name: 'Seguir empresa' }).click()
    await expect(main.locator('#ofertas').getByText(titulo)).toBeVisible()
    await expect(main.getByText(/solo para quienes siguen/)).toHaveCount(0)
    await expect(main.getByText('La sigues · planes desde')).toBeVisible()
  }

  // Se reserva en ESTE negocio aunque la sesión no lo tenga como activo.
  await (nuevo ? main : main.locator('#citas')).getByRole('link', { name: 'Reservar cita' }).click()
  await expect(page).toHaveURL(new RegExp(`/cliente/citas\\?empresa=${e.slug}`))
  // Se reserva MAÑANA: de noche (hora dominicana) hoy ya no quedan turnos con la anticipación mínima y la prueba fallaba por la hora.
  const manana = diaLocal(new Date(Date.now() + 86_400_000), 'America/Santo_Domingo')
  await page.locator(`a[href*="fecha=${manana}"]`).click()
  await expect(page).toHaveURL(new RegExp(`fecha=${manana}`))
  if (nuevo) {
    // El diseño nuevo elige la hora en la misma pantalla y tiene un solo botón, apagado hasta elegirla.
    const confirmar = main.getByRole('button', { name: 'Confirmar cita' })
    await expect(confirmar).toBeDisabled()
    await main.getByRole('radiogroup', { name: 'Hora' }).locator('label').first().click()
    await confirmar.click()
  } else {
    await page.getByRole('button', { name: /^Reservar a las / }).and(page.locator(':not([disabled])')).first().click()
    await page.getByRole('dialog').getByRole('button', { name: /confirmar|reservar/i }).click()
  }
  await expect.poll(() => db.cita.count({ where: { companyId: e.companyId, cliente: { supabaseId: usuario.supabaseId } } })).toBe(1)
})
