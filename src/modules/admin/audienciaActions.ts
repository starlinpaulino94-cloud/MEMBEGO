'use server'

import { requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { buscarPersonasDeEmpresa, prepararAudiencia } from '@/modules/admin/audienciaPromocion'
import { conEmpresa } from '@/lib/tenant'
import { audienciaVacia, leerAudiencia, type PersonaElegida } from '@/modules/promociones/audiencia-def'

/** Lo que el formulario de una promoción exclusiva pregunta mientras se elige: buscar personas y cuántas la verán. */

/** La empresa sobre la que se pregunta: la de la sesión; un superadmin puede estar editando la de otra. */
async function empresaDelFormulario(companyIdPedido: string | null): Promise<string | null> {
  const user = (await requireSection('promociones', 'crear')) ?? (await requireSection('promociones', 'editar'))
  if (!user) return null
  const pedido = new FormData()
  if (companyIdPedido) pedido.set('companyId', companyIdPedido)
  return (await resolveCompanyId(user, pedido)) ?? null
}

export async function buscarPersonasParaPromocion(companyId: string | null, termino: string): Promise<PersonaElegida[]> {
  const empresa = await empresaDelFormulario(companyId)
  if (!empresa) return []
  return buscarPersonasDeEmpresa(empresa, String(termino ?? '').slice(0, 80))
}

export async function contarAudienciaDePromocion(formData: FormData): Promise<number> {
  const empresa = await empresaDelFormulario(String(formData.get('companyId') ?? '') || null)
  if (!empresa) return 0
  const elegida = leerAudiencia(formData)
  if (audienciaVacia(elegida)) return 0
  const promocionId = String(formData.get('id') ?? '') || null
  // Solo se presta la lista ya fijada de una promoción de ESTA empresa (la consulta filtra por las dos).
  const propia = promocionId
    ? await conEmpresa(empresa, (tx) => tx.promocion.findFirst({ where: { id: promocionId, companyId: empresa }, select: { id: true } }))
    : null
  const r = await prepararAudiencia(empresa, elegida, propia?.id ?? null)
  return r.ok ? r.total : 0
}
