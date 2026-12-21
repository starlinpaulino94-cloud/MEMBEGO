const scenario = () => globalThis.__cardnetServiceScenario

export async function conEmpresa(_companyId, work) {
  return work(scenario().tx)
}

export async function sinEmpresa(_reason, work) {
  return work(scenario().tx)
}

export async function getApiClientUser() {
  return scenario().authUser ?? null
}

export async function getUser() {
  return scenario().authUser ?? null
}

export function getTokensPublicConfig() {
  scenario().providerCalls += 1
  return scenario().config ?? null
}

export async function obtenerCustomerId() {
  scenario().providerCalls += 1
  scenario().customerIdLookups += 1
  return { ok: true, customerId: 'cardnet-customer-test' }
}

export async function consultarClienteCardnet() {
  const current = scenario()
  current.providerCalls += 1
  current.customerGets += 1
  current.onCustomerRead?.()
  return current.customerGetResponses?.shift() ?? current.customerResponse ?? null
}

export async function consultarComprasCardnet(params) {
  const current = scenario()
  current.providerCalls += 1
  current.purchaseSearches.push(params)
  current.onPurchaseSearch?.()
  return current.purchaseSearchResponses?.shift() ?? current.searchResponse ?? { ok: true, json: { Response: { Purchases: [] } } }
}

export async function cobrarConToken(params) {
  scenario().providerCalls += 1
  scenario().chargeRequests.push({
    purchaseUniqueId: params.purchaseUniqueId,
    order: params.orden,
    amount: params.pesos,
    token: params.trxToken,
  })
  scenario().chargeCalls += 1
  scenario().onCharge?.()
  return scenario().chargeResults.shift() ?? null
}

export async function cobrarConCredencialGuardada(params) {
  scenario().providerCalls += 1
  scenario().chargeRequests.push({
    purchaseUniqueId: params.purchaseUniqueId,
    order: params.orden,
    amount: params.pesos,
    token: params.token,
    environment: 'Ecommerce_COF',
  })
  scenario().chargeCalls += 1
  scenario().onCharge?.()
  return scenario().chargeResults.shift() ?? null
}

export async function activarPerfilCardnet() {
  const current = scenario()
  current.providerCalls += 1
  current.activationCalls = (current.activationCalls ?? 0) + 1
  return current.activationResult ?? null
}

export async function montoDeObjetivo() {
  scenario().amountLookups += 1
  return scenario().amountResult ?? { ok: true, pesos: 1000 }
}

export async function puedeCobrarToken() {
  scenario().providerCalls += 1
  return scenario().canCharge ?? true
}

export async function confirmarIntento() {
  scenario().onConfirmIntent?.()
  const result = scenario().confirmationResults?.shift()
  if (result !== undefined) return result
  return scenario().confirmationResult ?? { ok: true, entrega: 'COMPLETADA' }
}

export async function reintentarEntrega() {
  const current = scenario()
  current.fulfillmentRetryCalls += 1
  return current.fulfillmentRetryResult ?? { ok: true, entrega: 'PENDIENTE' }
}

export async function adquirirPromocion(user, promotionId) {
  scenario().promotionCalls.push({ user, promotionId })
  return scenario().promotionResult ?? null
}

export async function misClienteIds() {
  const clienteId = scenario().authUser?.metadata.clienteId
  return clienteId ? [clienteId] : []
}

export async function registrarTransicionCompra() {
  return undefined
}

export function validarVentanaAdquisicion() {
  return { ok: true }
}

export async function estadoLimiteCliente() {
  return { alcanzado: false }
}

export function mensajeLimitePorCliente() {
  return ''
}

// Elegibilidad: por defecto la empresa del escenario NO exige vehículo (restaurante).
// Un escenario puede traer `requisitosPromocion` para simular un negocio de vehículos.
export async function requisitosParaPromocion() {
  return scenario().requisitosPromocion ?? { canProceed: true, missingRequirements: [], nextAction: null, requiereVehiculo: false }
}

export async function fichaEnEmpresa() {
  return scenario().fichaEnEmpresaId ?? null
}

export async function asegurarClienteEnEmpresa() {
  return { clienteId: 'qa-client' }
}

export async function getRequestMeta() {
  return {}
}

export async function activarCompraPromocion() {
  return { ok: true }
}

export function revalidatePath() {
  return undefined
}

export function corsHeaders() {
  return new Headers()
}

export async function handleCorsPreflight() {
  return new Response(null, { status: 204 })
}

export async function paymentSessionLimiter() {
  return true
}

export async function paymentLimiter() {
  return true
}

export async function formSubmitLimiter() {
  return true
}

export async function rutaValida() {
  return true
}

export async function notificarAdmins() {
  return undefined
}

export function getPaymentProvider() {
  return null
}

export async function arbitrarComprobanteCompraContraCapturaCardnet() {
  return true
}

// La puerta de `cobroWebDudoso` (¿hay un cobro anterior de este producto sin cerrar?).
// Por defecto deja pasar; un escenario puede fijar `puertaDeCobro` para probar el bloqueo.
export async function revisarCobroWebPrevio(objetivo) {
  const current = scenario()
  current.gateChecks = [...(current.gateChecks ?? []), objetivo]
  return current.puertaDeCobro ?? { paso: 'libre' }
}
