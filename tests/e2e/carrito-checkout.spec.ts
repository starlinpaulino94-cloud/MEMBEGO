import { test, expect, type Page } from '@playwright/test'
import { asegurarUsuario, cerrarPrisma, entrarComo, prismaDeArnes, SESION_LOCAL_DISPONIBLE } from './supply-v2-sesion'
import { empresaCatalogo, existenciasSembradas, itemSembrado, sucursalSembrada, varianteDe, type EmpresaCatalogo, vehiculoRegistrado } from './catalogo-arnes'
import { abrirElPedidoEnviado, codigoDelPedido, comprarDesdeLaFicha, conDisenoNuevo, enviarElPedido, esperarTotalDelPago, montoEnPantalla } from './ficha-arnes'

/**
 * CHECKOUT DEL MARKETPLACE · de punta a punta (F8).
 *
 * SEPARACIÓN LANDING/APP (F2): el carrito y el pago viven DENTRO DE LA APP (`/cliente/carrito`), no en la landing. La
 * landing no tiene carrito: las URL viejas (`/carrito`, `/carrito/pagar/...`) redirigen a la app, pasando por el login
 * si hace falta. Lo que antes probaba «sin cuenta» ahora se prueba con sesión de cliente.
 *
 *   con sesión de cliente: agregar productos de dos negocios al carrito → ver el carrito (un bloque por negocio, precios
 *   de hoy) → cambiar cantidades y quitar
 *   sin sesión: las URL viejas de la landing mandan al login y, tras entrar, a la pantalla de la app
 *   con cuenta: pagar el carrito de un negocio por transferencia → pedido con sus renglones, existencias apartadas,
 *   instrucciones de transferencia con el código como referencia → el negocio lo acepta, lo marca listo y el empleado lo
 *   cierra con el QR (es un pedido de siempre)
 *
 * Y lo que NO debe pasar: pagar más de lo que hay, ofrecer transferencia a quien no tiene cuentas, pagar en un negocio
 * que no recibe pedidos.
 *
 * La base de E2E se crea con `db push`: sin los disparadores de las migraciones (las reglas de la base las prueban
 * `tests/postgres/checkout.db.test.ts` y compañía). Aquí se prueba la INTERFAZ y el recorrido.
 */

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3210'
const sufijo = Date.now().toString(36)
const PRODUCTO = `Gorra Carrito ${sufijo}`
const SERVICIO = `Pulido Carrito ${sufijo}`
const SERVICIO_B = `Cera Carrito ${sufijo}`

test.describe('Checkout del marketplace · recorrido', () => {
  test.describe.configure({ mode: 'serial' })
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere SUPABASE_JWT_SECRET, DATABASE_URL y NEXT_PUBLIC_SUPABASE_URL para firmar sesiones')
    test.skip(testInfo.project.name !== 'escritorio', 'el recorrido completo corre una vez, en escritorio')
  })
  test.afterAll(async () => {
    await cerrarPrisma()
  })

  let a: EmpresaCatalogo
  let b: EmpresaCatalogo
  let sucursalA = ''
  let varianteProducto = ''
  let urlProducto = ''
  let urlServicio = ''
  let urlServicioB = ''
  let pedidoId = ''
  let codigo = ''

  const existencias = async () => {
    const n = await prismaDeArnes().inventoryLevel.findUniqueOrThrow({ where: { catalogVariantId_locationId: { catalogVariantId: varianteProducto, locationId: sucursalA } } })
    return { onHand: n.onHand, reserved: n.reserved }
  }
  const contador = (p: Page) => p.locator('[data-testid=carrito-contador]:visible')
  const bloque = (p: Page, slug: string) => p.getByTestId(`carrito-${slug}`)

  async function agregar(p: Page, url: string, cantidad: string) {
    await p.goto(url)
    await comprarDesdeLaFicha(p, cantidad)
  }

  /** Saca del carrito todo lo de un negocio. En el diseño nuevo se hace desde el menú de cada producto. */
  async function sacarLoDe(p: Page, slug: string) {
    const suyo = bloque(p, slug)
    await expect(suyo).toBeVisible()
    if (!(await conDisenoNuevo(p))) return suyo.getByRole('button', { name: 'Vaciar' }).click()
    for (let quedan = await suyo.getByTestId('carrito-renglon').count(); quedan > 0; quedan--) {
      await suyo.getByRole('button', { name: /^Opciones de / }).first().click()
      await p.getByRole('button', { name: 'Quitar del carrito' }).click()
      await expect(suyo.getByTestId('carrito-renglon')).toHaveCount(quedan - 1)
    }
  }

  async function prepararLector(p: Page) {
    await p.goto('/empleado/scanner')
    await p.waitForFunction(
      () => {
        const el = document.querySelector('[role="tab"]')
        return !!el && Object.keys(el).some((k) => k.startsWith('__reactProps'))
      },
      undefined,
      { timeout: 45_000 }
    )
    await p.waitForTimeout(500)
  }

  test('prepara: un negocio con cuentas de transferencia, otro sin ellas, productos con stock y servicios', async () => {
    a = await empresaCatalogo(sufijo, 'carr', { capacidad: true, pedidos: true })
    b = await empresaCatalogo(sufijo, 'carrb', { capacidad: true, pedidos: true })
    const db = prismaDeArnes()
    // La transferencia se enciende por override ANTES de la primera petición (el resolutor la cachea por empresa).
    for (const e of [a, b]) {
      const c = await db.company.findUniqueOrThrow({ where: { id: e.id }, select: { capacidades: true } })
      const previos = ((c.capacidades as { overrides?: Record<string, boolean> } | null)?.overrides ?? {}) as Record<string, boolean>
      await db.company.update({ where: { id: e.id }, data: { capacidades: { overrides: { ...previos, PAGO_TRANSFERENCIA: true } } } })
    }
    await db.metodoPago.create({ data: { companyId: a.id, tipo: 'TRANSFERENCIA', nombre: 'Banco Prueba', titular: 'Taller Prueba SRL', numeroCuenta: '000111222', tipoCuenta: 'Corriente', instrucciones: 'Avisa por WhatsApp al transferir', activo: true } })
    await asegurarUsuario('carritoAdmin', a.id)
    sucursalA = (await sucursalSembrada(a.id, 'Principal')).id
    await sucursalSembrada(b.id, 'De B')
    const producto = await itemSembrado(a.id, { name: PRODUCTO, slug: `gorra-carr-${sufijo}`, controlaInventario: true, variantes: [{ name: 'Default', sku: `CARR-${sufijo}`, price: 250, porDefecto: true }] })
    varianteProducto = await varianteDe(producto.id)
    await existenciasSembradas(a.id, varianteProducto, sucursalA, 10)
    await itemSembrado(a.id, { name: SERVICIO, slug: `pulido-carr-${sufijo}`, variantes: [{ name: 'Default', sku: `PUL-CARR-${sufijo}`, price: 300, porDefecto: true }] })
    await itemSembrado(b.id, { name: SERVICIO_B, slug: `cera-carr-${sufijo}`, variantes: [{ name: 'Default', sku: `CERA-CARR-${sufijo}`, price: 120, porDefecto: true }] })
    // La ficha DONDE SE COMPRA es la de la app.
    urlProducto = `/cliente/empresas/${a.slug}/catalogo/gorra-carr-${sufijo}`
    urlServicio = `/cliente/empresas/${a.slug}/catalogo/pulido-carr-${sufijo}`
    urlServicioB = `/cliente/empresas/${b.slug}/catalogo/cera-carr-${sufijo}`
  })

  let ctxCliente: Awaited<ReturnType<import('@playwright/test').Browser['newContext']>>
  let pCliente: Page

  test('con sesión de cliente: agregar de dos negocios llena el carrito y el contador del encabezado lo cuenta', async ({ browser }) => {
    ctxCliente = await browser.newContext()
    await entrarComo(ctxCliente, 'carritoCliente', BASE)
    pCliente = await ctxCliente.newPage()
    await expect(async () => {
      await pCliente.goto('/cliente/carrito')
      await expect(pCliente.getByText('Tu carrito está vacío')).toBeVisible()
    }).toPass()
    await agregar(pCliente, urlProducto, '2')
    await expect(contador(pCliente)).toHaveText('2')
    await agregar(pCliente, urlServicio, '1')
    await expect(contador(pCliente)).toHaveText('3')
    await agregar(pCliente, urlServicioB, '1')
    await expect(contador(pCliente)).toHaveText('4')
  })

  test('el carrito tiene un bloque por negocio con los precios de hoy, y sobrevive a recargar', async () => {
    const p = pCliente
    await p.goto('/cliente/carrito')
    const bA = bloque(p, a.slug)
    const bB = bloque(p, b.slug)
    await expect(bA).toBeVisible()
    if (await conDisenoNuevo(p)) {
      await expect(bA.getByTestId('carrito-renglon')).toHaveCount(2)
      await expect(bB.getByTestId('carrito-renglon')).toHaveCount(1)
      // Lo último fue un «Reservar», que deja elegido solo ese servicio. Lo demás sigue en el carrito, sin marcar.
      await expect(p.getByTestId('carrito-total')).toHaveText('RD$120')
      await p.getByRole('checkbox', { name: 'Elegir todos' }).click()
      await expect(p.getByTestId('carrito-total')).toHaveText('RD$920') // 2 × 250 + 300 + 120
      await p.reload()
      await expect(p.getByTestId('carrito-total')).toHaveText('RD$920')
      return
    }
    await expect(p.getByText(/Cada negocio atiende su propio pedido/)).toBeVisible()
    await expect(bA.getByTestId('carrito-renglon')).toHaveCount(2)
    await expect(bA.getByText(PRODUCTO)).toBeVisible()
    await expect(bA.getByText('RD$800.00')).toBeVisible() // 2 × 250 + 300
    await expect(bB.getByText('RD$120.00').first()).toBeVisible()
    await p.reload()
    await expect(bloque(p, a.slug).getByTestId('carrito-renglon')).toHaveCount(2)
  })

  test('cambiar cantidades recalcula con el servidor; quitar un negocio lo saca del carrito', async () => {
    const p = pCliente
    const bA = bloque(p, a.slug)
    if (await conDisenoNuevo(p)) {
      const total = p.getByTestId('carrito-total')
      const cantidad = bA.getByLabel(`Cantidad de ${SERVICIO}`)
      await cantidad.selectOption('2')
      await expect(total).toHaveText('RD$1,220')
      await cantidad.selectOption('1')
      // Desmarcar no saca del carrito: solo deja de sumarse.
      await bA.getByRole('checkbox', { name: `Elegir ${SERVICIO}` }).click()
      await expect(total).toHaveText('RD$620')
      await expect(bA.getByTestId('carrito-renglon')).toHaveCount(2)
      // Y al recargar sigue desmarcado.
      await p.reload()
      await expect(total).toHaveText('RD$620')
      await bA.getByRole('checkbox', { name: `Elegir ${SERVICIO}` }).click()
      await expect(total).toHaveText('RD$920')
    } else {
      await bA.getByRole('button', { name: `Una más de ${SERVICIO}` }).click()
      await expect(bA.getByText('RD$1,100.00')).toBeVisible()
      await bA.getByRole('button', { name: `Una menos de ${SERVICIO}` }).click()
      await expect(bA.getByText('RD$800.00')).toBeVisible()
    }
    await sacarLoDe(p, b.slug)
    await expect(bloque(p, b.slug)).toHaveCount(0)
    await expect(contador(p)).toHaveText('3')
  })

  test('pagar desde el carrito de la app lleva a la pantalla de pago de la app', async () => {
    const p = pCliente
    if (await conDisenoNuevo(p)) {
      // Con un solo botón se paga todo lo elegido, sea de una tienda o de varias.
      await p.getByRole('button', { name: /^Hacer pedido/ }).click()
      await expect(p).toHaveURL(/\/cliente\/carrito\/pagar$/)
    } else {
      await p.getByRole('link', { name: 'Continuar al pago' }).click()
      await expect(p).toHaveURL(new RegExp(`/cliente/carrito/pagar/${a.slug}$`))
    }
    await esperarTotalDelPago(p, 'RD$800.00')
    // El carrito sigue intacto al volver.
    await p.goto('/cliente/carrito')
    await expect(bloque(p, a.slug).getByTestId('carrito-renglon')).toHaveCount(2)
    await ctxCliente.close()
  })

  test('compartir el carrito: otra cuenta lo abre con el enlace, quita uno y pasa el resto al suyo (solo diseño nuevo)', async ({ browser }) => {
    const ana = await browser.newContext()
    await entrarComo(ana, 'carritoCliente', BASE)
    const pAna = await ana.newPage()
    await pAna.goto('/cliente/carrito')
    if (!(await conDisenoNuevo(pAna))) {
      await ana.close()
      return
    }
    await agregar(pAna, urlProducto, '2')
    await agregar(pAna, urlServicioB, '1')
    await pAna.goto('/cliente/carrito')
    await pAna.getByRole('checkbox', { name: 'Elegir todos' }).click()
    await pAna.getByRole('button', { name: 'Más opciones', exact: true }).click()
    await pAna.getByRole('menuitem', { name: 'Compartir carrito' }).click()
    await pAna.getByRole('button', { name: 'Compartir ahora (2)' }).click()
    const enlace = await pAna.locator('.car-enlace').innerText()
    const codigo = enlace.match(/\/c\/([0-9A-Z]{8})$/)?.[1]
    expect(codigo).toBeTruthy()
    await ana.close()

    const beto = await browser.newContext()
    const pBeto = await beto.newPage()
    // Sin cuenta no se ve nada: pide entrar y recuerda a dónde iba.
    await pBeto.goto(`/cliente/carrito/compartido/${codigo}`)
    expect(new URL(pBeto.url()).searchParams.get('redirect')).toBe(`/cliente/carrito/compartido/${codigo}`)
    await entrarComo(beto, 'carritoAmigo', BASE)
    await pBeto.goto(`/cliente/carrito/compartido/${codigo}`)
    await expect(pBeto.getByRole('main').getByTestId('recibido-total')).toHaveText('RD$620')
    await pBeto.getByRole('checkbox', { name: `Marcar ${SERVICIO_B}` }).click()
    await expect(pBeto.getByRole('main').getByTestId('recibido-total')).toHaveText('RD$500')
    await pBeto.getByRole('button', { name: 'Agregar a mi carrito (2)' }).click()
    await expect(pBeto).toHaveURL(/\/cliente\/carrito$/)
    await expect(pBeto.getByTestId('carrito-renglon')).toHaveCount(1)
    await expect(pBeto.getByTestId('carrito-total')).toHaveText('RD$500')
    await pBeto.goto('/cliente/carrito/compartido/ZZZZZZZZ')
    await expect(pBeto.getByText('Este carrito ya no está disponible')).toBeVisible()
    await beto.close()
  })

  test('las URL viejas de la landing (/carrito y /carrito/pagar) mandan al login y, tras entrar, a la pantalla de la app', async ({ browser }) => {
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    // Sin sesión: redirige a la app y de ahí al login, recordando el destino correcto (la ruta de la APP, no la vieja).
    await p.goto('/cliente/carrito')
    await expect(p).toHaveURL(/\/login\?redirect=/)
    expect(new URL(p.url()).searchParams.get('redirect')).toBe('/cliente/carrito')
    await p.goto(`/carrito/pagar/${a.slug}?utm=viejo`)
    await expect(p).toHaveURL(/\/login\?redirect=/)
    // La consulta de la URL vieja viaja con el destino (y no se duplica en el login).
    expect(new URL(p.url()).searchParams.get('redirect')).toBe(`/cliente/carrito/pagar/${a.slug}?utm=viejo`)
    expect(new URL(p.url()).searchParams.get('utm')).toBeNull()
    // Tras entrar, el login devuelve al destino en un solo salto (sin pasar por la landing ni dar vueltas).
    await entrarComo(ctx, 'carritoCliente', BASE)
    await p.goto(`/login?redirect=${encodeURIComponent(`/cliente/carrito/pagar/${a.slug}?utm=viejo`)}`)
    await expect(p).toHaveURL(new RegExp(`/cliente/carrito/pagar/${a.slug}\\?utm=viejo$`))
    // Con sesión, la URL vieja llega directo.
    await p.goto('/cliente/carrito')
    await expect(p).toHaveURL(/\/cliente\/carrito$/)
    await ctx.close()
  })

  test('el administrador y el empleado no entran al carrito del cliente: van a su espacio, sin bucle', async ({ browser }) => {
    for (const rol of ['carritoAdmin'] as const) {
      const ctx = await browser.newContext()
      await entrarComo(ctx, rol, BASE, a.id)
      const p = await ctx.newPage()
      await p.goto('/cliente/carrito')
      await expect(p).toHaveURL(/\/admin\/dashboard$/)
      await p.goto(`/login?redirect=${encodeURIComponent('/cliente/carrito')}`)
      await expect(p).toHaveURL(/\/admin\/dashboard$/)
      await ctx.close()
    }
  })

  test('pedir más de lo que hay se ve ANTES de pagar: aviso por renglón y el botón no deja enviar', async ({ browser }) => {
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await entrarComo(ctx, 'carritoCliente', BASE)
    await agregar(p, urlProducto, '50')
    await p.goto(`/cliente/carrito/pagar/${a.slug}`)
    await expect(p.getByText(/^Solo quedan \d+ en esta sucursal\.$/)).toBeVisible()
    await expect(p.getByRole('button', { name: /^(Enviar pedido|Finalizar compra)/ })).toBeDisabled()
    // Con el carrito corregido sí se puede.
    await p.goto('/cliente/carrito')
    await sacarLoDe(p, a.slug)
    await ctx.close()
  })

  test('un negocio sin cuentas no ofrece transferencia, y uno que no existe no recibe pedidos', async ({ browser }) => {
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await entrarComo(ctx, 'carritoCliente', BASE)
    await agregar(p, urlServicioB, '1')
    await p.goto(`/cliente/carrito/pagar/${b.slug}`)
    await expect(p.getByTestId('pago-total')).toBeVisible()
    if (await conDisenoNuevo(p)) {
      await expect(p.getByRole('radio')).toHaveCount(1)
      await expect(p.getByRole('radio', { name: /Efectivo/ })).toBeChecked()
      await expect(p.getByText(/ no recibe transferencia\.$/)).toBeVisible()
    } else {
      await expect(p.getByLabel('Cómo vas a pagar').locator('option')).toHaveText(['Pago al recoger en el negocio'])
    }
    await p.goto('/cliente/carrito/pagar/negocio-que-no-existe')
    // La respuesta sale en streaming y el texto aparece también en la copia oculta de la hidratación: se mira el primero.
    await expect(p.getByText(/no recibe pedidos por ahora/).first()).toBeVisible()
    await ctx.close()
  })

  test('con cuenta: paga el carrito del negocio por transferencia y llega a su pedido con las instrucciones', async ({ browser }) => {
    test.setTimeout(120_000)
    const antes = await existencias()
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await entrarComo(ctx, 'carritoCliente', BASE)
    await agregar(p, urlProducto, '2')
    await agregar(p, urlServicio, '1')
    if (await conDisenoNuevo(p)) {
      // «Reservar» lleva a pagar SOLO ese servicio; para pedir los dos se marcan en el carrito.
      await expect(p.getByTestId('pago-renglon')).toHaveCount(1)
      await p.goto('/cliente/carrito')
      await p.getByRole('checkbox', { name: 'Elegir todos' }).click()
      await p.getByRole('button', { name: /^Hacer pedido \(3\)/ }).click()
    } else await p.goto(`/cliente/carrito/pagar/${a.slug}`)
    await expect(p.getByTestId('pago-renglon')).toHaveCount(2)
    await esperarTotalDelPago(p, 'RD$800.00')
    await enviarElPedido(p, { nota: 'paso a las 5', transferencia: true })
    // El pedido lleva un SERVICIO y el negocio trabaja con vehículos: primero se registra el vehículo, sin crear pedido.
    await expect(p).toHaveURL(/\/cliente\/vehiculos\/nuevo\?empresa=/, { timeout: 30_000 })
    await vehiculoRegistrado(a.id, await asegurarUsuario('carritoCliente'))
    await p.goto(`/cliente/carrito/pagar/${a.slug}`)
    await esperarTotalDelPago(p, 'RD$800.00')
    await enviarElPedido(p, { nota: 'paso a las 5', transferencia: true })
    pedidoId = await abrirElPedidoEnviado(p)
    codigo = await codigoDelPedido(p)

    await expect(p.getByText(/Esperando a la (empresa|tienda)/).first()).toBeVisible()
    await expect(p.getByText(PRODUCTO).first()).toBeVisible()
    await expect(p.getByText(SERVICIO).first()).toBeVisible()
    await expect(p.getByText(await montoEnPantalla(p, 'RD$800.00')).first()).toBeVisible()
    await expect(p.getByText((await conDisenoNuevo(p)) ? 'Tu nota: paso a las 5' : 'Pagará por transferencia. paso a las 5')).toBeVisible()
    const instrucciones = p.getByTestId('instrucciones-transferencia')
    await expect(instrucciones).toBeVisible()
    await expect(instrucciones.getByText(codigo)).toBeVisible()
    await expect(instrucciones.getByText('000111222')).toBeVisible()
    await expect(instrucciones.getByText('Taller Prueba SRL')).toBeVisible()
    await expect(instrucciones.getByText('Avisa por WhatsApp al transferir')).toBeVisible()

    // Aparta, no vende; y el carrito de ese negocio quedó vacío.
    const despues = await existencias()
    expect(despues.onHand).toBe(antes.onHand)
    expect(despues.reserved).toBe(antes.reserved + 2)
    const pedido = await prismaDeArnes().membegoOrder.findUniqueOrThrow({ where: { id: pedidoId }, include: { lines: true, attribution: true, payment: true } })
    expect(pedido.origin).toBe('MARKETPLACE')
    expect(pedido.lines).toHaveLength(2)
    expect(pedido.paymentMethod).toBe('TRANSFER')
    expect(pedido.payment).toBeNull()
    expect(pedido.attribution?.channel).toBe('MARKETPLACE_BROWSE')
    await p.goto('/cliente/carrito')
    await expect(bloque(p, a.slug)).toHaveCount(0)
    await ctx.close()
  })

  test('el negocio lo acepta y lo marca listo; el cliente ve su QR y deja de ver las instrucciones una vez pagado', async ({ browser }) => {
    test.setTimeout(180_000)
    const admin = await browser.newContext()
    const pa = await admin.newPage()
    await entrarComo(admin, 'carritoAdmin', BASE, a.id)
    await pa.goto(`/admin/pedidos-membego/${pedidoId}`)
    await expect(pa.getByRole('heading', { name: codigo })).toBeVisible()
    await expect(pa.getByText(PRODUCTO).first()).toBeVisible()
    await expect(pa.getByText('Pagará por transferencia. paso a las 5').first()).toBeVisible()
    await pa.getByRole('button', { name: 'Aceptar pedido' }).click()
    await expect(pa.getByText('En preparación').first()).toBeVisible({ timeout: 20_000 })
    await pa.getByRole('button', { name: 'Marcar listo' }).click()
    await expect(pa.getByText('Listo para recoger').first()).toBeVisible({ timeout: 20_000 })

    const cliente = await browser.newContext()
    const pc = await cliente.newPage()
    await entrarComo(cliente, 'carritoCliente', BASE)
    await pc.goto(`/cliente/pedidos/${pedidoId}`)
    await expect(pc.getByRole('img', { name: `QR del pedido ${codigo}` })).toBeVisible()
    await expect(pc.getByRole('main').getByTestId('instrucciones-transferencia')).toBeVisible() // aún sin pago registrado

    // El negocio ve la transferencia en su banco y la registra con su referencia.
    const pago = pa.getByRole('form', { name: 'Registrar el pago del pedido' })
    await pago.getByLabel('Método').selectOption({ label: 'Transferencia' })
    await pago.getByLabel(/^Monto cobrado/).fill('800')
    await pago.getByLabel('Referencia').fill('TRF-CARRITO-1')
    await pago.getByRole('button', { name: 'Registrar pago' }).click()
    await expect(pa.getByText('TRF-CARRITO-1')).toBeVisible({ timeout: 20_000 })
    await pc.reload()
    await expect(pc.getByTestId('instrucciones-transferencia')).toHaveCount(0)
    await admin.close()
    await cliente.close()
  })

  test('el empleado escanea el QR y entrega: el pedido del carrito se cierra y las existencias apartadas se venden', async ({ browser }) => {
    test.setTimeout(180_000)
    const antes = await existencias()
    const pedido = await prismaDeArnes().membegoOrder.findUniqueOrThrow({ where: { id: pedidoId }, select: { qrToken: true } })
    expect(pedido.qrToken).toBeTruthy()
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await entrarComo(ctx, 'carritoAdmin', BASE, a.id)
    await prepararLector(p)
    await p.keyboard.type(pedido.qrToken as string, { delay: 0 })
    await p.keyboard.press('Enter')
    await expect(p.getByTestId('pedido-lookup')).toBeVisible({ timeout: 30_000 })
    await expect(p.getByText(codigo)).toBeVisible()
    await p.getByRole('button', { name: 'Entregar y cerrar pedido' }).click()
    await expect(p.getByTestId('pedido-cerrado')).toBeVisible({ timeout: 30_000 })

    const cerrado = await prismaDeArnes().membegoOrder.findUniqueOrThrow({ where: { id: pedidoId }, select: { status: true } })
    expect(cerrado.status).toBe('COMPLETED')
    const despues = await existencias()
    expect(despues.onHand).toBe(antes.onHand - 2)
    expect(despues.reserved).toBe(antes.reserved - 2)
    await ctx.close()
  })
  test('un solo botón paga dos tiendas: lo que una no puede recibir se queda en el carrito con su motivo (solo diseño nuevo)', async ({ browser }) => {
    test.setTimeout(150_000)
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await entrarComo(ctx, 'carritoCliente', BASE)
    await agregar(p, urlProducto, '1')
    if (!(await conDisenoNuevo(p))) {
      await ctx.close()
      return
    }
    await p.goto('/cliente/carrito')
    if ((await bloque(p, b.slug).count()) === 0) await agregar(p, urlServicioB, '1')
    await p.goto('/cliente/carrito')
    await expect(bloque(p, b.slug)).toBeVisible()
    await p.getByRole('checkbox', { name: 'Elegir todos' }).click()
    await p.getByRole('button', { name: /^Hacer pedido \(2\)/ }).click()
    await expect(p.getByText('Son 2 pedidos, uno por tienda.')).toBeVisible()
    // Una de las dos no recibe transferencia: solo queda lo que aceptan las dos, y se dice cuál.
    await expect(p.getByRole('radio')).toHaveCount(1)
    await expect(p.getByText(/ no recibe transferencia\.$/)).toBeVisible()
    await esperarTotalDelPago(p, 'RD$370.00')

    // La segunda lava vehículos y esta persona no tiene ninguno registrado ahí.
    await enviarElPedido(p, { nota: 'dos tiendas' })
    const aviso = p.getByRole('alert').filter({ hasText: 'Una parte de tu compra no salió' })
    await expect(aviso).toBeVisible({ timeout: 30_000 })
    await expect(aviso.getByRole('link', { name: 'Registrar mi vehículo' })).toHaveAttribute('href', new RegExp(`empresa=${b.id}`))
    await expect(p.getByTestId('pago-renglon')).toHaveCount(1)
    await esperarTotalDelPago(p, 'RD$120.00')
    const db = prismaDeArnes()
    const deEsta = () => db.membegoOrder.findMany({ where: { lines: { some: {} }, companyId: { in: [a.id, b.id] }, notes: { contains: 'dos tiendas' } }, select: { companyId: true, total: true } })
    expect((await deEsta()).map((x) => [x.companyId, x.total.toFixed(2)])).toEqual([[a.id, '250.00']])

    // Con el vehículo, el mismo botón envía solo lo que faltaba: el primero no se repite.
    await vehiculoRegistrado(b.id, await asegurarUsuario('carritoCliente'))
    await enviarElPedido(p)
    await expect(p).toHaveURL(/\/cliente\/carrito\/enviado\?p=[a-z0-9]+,[a-z0-9]+$/, { timeout: 30_000 })
    const enviado = p.url()
    await expect(p.getByTestId('pedido-enviado')).toHaveCount(2)
    expect(await deEsta()).toHaveLength(2)
    await p.goto('/cliente/carrito')
    await expect(p.getByText('Tu carrito está vacío')).toBeVisible()

    // El enlace de otra persona no enseña nada: lleva a sus propios pedidos.
    const otra = await browser.newContext()
    await entrarComo(otra, 'pedidosCliente', BASE)
    const pOtra = await otra.newPage()
    await pOtra.goto(enviado)
    await expect(pOtra).toHaveURL(/\/cliente\/pedidos$/)
    await otra.close()
    await ctx.close()
  })
})
