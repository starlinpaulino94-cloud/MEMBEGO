import type { CampanaInvitacion } from '@prisma/client'
import { SelectNativo } from '@/components/ui/select-nativo'
import { SelectorColor } from '@/components/ui/selector-color'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { paletaDelPlan } from '@/components/admin/paleta-del-plan'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { CampanaImagenUpload } from '@/components/invitaciones/CampanaImagenUpload'
import { FORMATOS } from '@/lib/imagen/formatos'
import { INVITA_COMPARTIR_CAMPOS, INVITA_CONTENIDO_CAMPOS, INVITA_CONTENIDO_DEFAULT, type InvitaContenido } from '@/lib/invitaContenido'
import type { PremioDeInvitacion } from '@/modules/admin/marketing/invitaciones'
import { actualizarCampanaInvitacion, crearCampanaInvitacion } from '@/modules/invitaciones/adminActions'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera } from '../diario/piezas'
import { Campo } from '../diario/productos/campos'
import { invitacion, RUTA_INVITACIONES } from './rutas'

const TIPOS = [
  ['SERVICIO_GRATIS', 'Servicio gratis'],
  ['DESCUENTO', 'Descuento (%)'],
  ['CREDITO', 'Crédito en cuenta'],
  ['PRODUCTO', 'Producto gratis'],
  ['UPGRADE', 'Mejora de plan'],
] as const
type Promocion = { id: string; titulo: string }
/** Una campaña nueva empieza con los dos primeros colores de la paleta, que se leen bien con letra blanca. */
const [PRIMARIO = '', SECUNDARIO = ''] = paletaDelPlan('').map((c) => c.valor)

function Premio({ prefijo, v, promociones }: { prefijo: string; v: PremioDeInvitacion; promociones: Promocion[] }) {
  return (
    <>
      <div className="emp-dos">
        <label className="emp-fl">
          Beneficio digital
          <SelectNativo name={`${prefijo}PromocionId`} defaultValue={v.promocionId ?? 'none'}>
            <option value="none">Sin beneficio digital</option>
            {promociones.map((p) => (
              <option key={p.id} value={p.id}>
                {p.titulo}
              </option>
            ))}
          </SelectNativo>
        </label>
        <label className="emp-fl">
          Tipo de beneficio
          <SelectNativo name={`${prefijo}Tipo`} defaultValue={v.tipo ?? 'SERVICIO_GRATIS'}>
            {TIPOS.map(([valor, texto]) => (
              <option key={valor} value={valor}>
                {texto}
              </option>
            ))}
          </SelectNativo>
        </label>
        <Campo etiqueta="Valor" nombre={`${prefijo}Valor`} defaultValue={v.valor ?? ''} placeholder="Ej: 20 o Lavado premium" />
        <Campo etiqueta="Vigencia (días)" nombre={`${prefijo}VigenciaDias`} type="number" min={1} defaultValue={v.vigenciaDias ?? 30} />
      </div>
      <Campo etiqueta="Descripción del beneficio" nombre={`${prefijo}Descripcion`} defaultValue={v.descripcion ?? ''} placeholder="Ej: Un lavado completo gratis" />
      <p className="emp-mut">Con un beneficio digital se entrega solo: le aparece a la persona con su código QR.</p>
    </>
  )
}

function Textos({ titulo, nota, campos, v }: { titulo: string; nota: string; campos: typeof INVITA_CONTENIDO_CAMPOS | typeof INVITA_COMPARTIR_CAMPOS; v: Partial<InvitaContenido> | null }) {
  return (
    <details className="emp-datos" open={campos.some((c) => v?.[c.key])}>
      <summary>{titulo}</summary>
      <div className="emp-form-suelto">
        <p className="emp-mut">{nota}</p>
        {campos.map((c) => {
          const comun = { name: `contenido_${c.key}`, defaultValue: v?.[c.key] ?? '', placeholder: INVITA_CONTENIDO_DEFAULT[c.key] }
          return (
            <label key={c.key} className="emp-fl">
              {c.label}
              {c.multiline ? <Textarea rows={2} {...comun} /> : <Input autoComplete="off" {...comun} />}
              {c.hint ? <small>{c.hint}</small> : null}
            </label>
          )
        })}
      </div>
    </details>
  )
}

export function FormularioDeInvitacion({ c, companyId, promociones }: { c?: CampanaInvitacion; companyId: string; promociones: Promocion[] }) {
  const id = c?.id
  const dia = (d?: Date) => d?.toISOString().slice(0, 10)
  const contenido = (c?.contenido as Partial<InvitaContenido> | null) ?? null
  const guardar: Accion = async (_, datos) => {
    'use server'
    if (!id) return crearCampanaInvitacion({}, datos)
    datos.set('id', id)
    return actualizarCampanaInvitacion({}, datos)
  }
  const volver = id ? invitacion(id) : RUTA_INVITACIONES
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={c ? c.nombre : 'Crear campaña'} volver={volver} />
      <FormAccion accion={guardar} exito={c ? 'Campaña guardada.' : 'Campaña guardada en borrador. Actívala cuando quieras.'} boton="Guardar" volver={volver} cancelar="Cancelar" className="emp-form-suelto emp-form-ancho">
        <div className="emp-cols" data-dos>
          <Tarjeta id="inv-basica" titulo="Información básica">
            <div className="emp-dos">
              <Campo etiqueta="Nombre interno" nombre="nombre" required defaultValue={c?.nombre} placeholder="Ej: Campaña verano 2025" />
              <Campo etiqueta="Título público" nombre="titulo" required defaultValue={c?.titulo} placeholder="Ej: ¡Invita a un amigo y gana!" />
            </div>
            <label className="emp-fl">
              Descripción
              <Textarea name="descripcion" rows={3} required defaultValue={c?.descripcion} />
            </label>
            <label className="emp-fl">
              Texto adicional de la página
              <Textarea name="textoLanding" rows={3} defaultValue={c?.textoLanding ?? ''} />
            </label>
          </Tarjeta>
          <Tarjeta id="inv-meta" titulo="Meta y fechas">
            <div className="emp-dos">
              <Campo etiqueta="Registros necesarios" nombre="metaRegistros" type="number" min={1} required defaultValue={c?.metaRegistros ?? 5} />
              <Campo etiqueta="Máximo de premios" nombre="maxPremios" type="number" min={1} defaultValue={c?.maxPremios ?? ''} placeholder="Sin límite" />
              <Campo etiqueta="Fecha inicio" nombre="fechaInicio" type="date" required defaultValue={dia(c?.fechaInicio)} />
              <Campo etiqueta="Fecha fin" nombre="fechaFin" type="date" required defaultValue={dia(c?.fechaFin)} />
            </div>
          </Tarjeta>
          <Tarjeta id="inv-invita" titulo="Premio para quien invita">
            <Premio prefijo="beneficioInvitante" v={(c?.beneficioInvitante as PremioDeInvitacion | null) ?? {}} promociones={promociones} />
          </Tarjeta>
          <Tarjeta id="inv-invitado" titulo="Beneficio para el invitado">
            <Premio prefijo="beneficioInvitado" v={(c?.beneficioInvitado as PremioDeInvitacion | null) ?? {}} promociones={promociones} />
          </Tarjeta>
          <Tarjeta id="inv-enlace" titulo="Experiencia del enlace">
            <label className="emp-fl">
              Al abrirlo
              <SelectNativo name="usarBanner" defaultValue={(c?.usarBanner ?? true) ? 'on' : 'off'}>
                <option value="on">Muestra una página</option>
                <option value="off">Va directo al registro</option>
              </SelectNativo>
            </label>
            <div className="emp-fl" role="group" aria-label="Imagen para compartir">
              Imagen para compartir
              <CampanaImagenUpload name="imagenUrl" companyId={companyId} campanaId={id ?? null} currentUrl={c?.imagenUrl ?? null} label="Imagen para compartir" formato={FORMATOS.compartir} />
            </div>
            <div className="emp-fl" role="group" aria-label="Imagen de la página">
              Imagen de la página
              <CampanaImagenUpload name="bannerUrl" companyId={companyId} campanaId={id ?? null} currentUrl={c?.bannerUrl ?? null} label="Imagen de la página" formato={FORMATOS.fondo} />
            </div>
            <div className="emp-fl">
              Color primario
              <SelectorColor nombre="colorPrimario" valor={c?.colorPrimario ?? PRIMARIO} paleta={paletaDelPlan(c?.colorPrimario ?? PRIMARIO)} />
            </div>
            <div className="emp-fl">
              Color secundario
              <SelectorColor nombre="colorSecundario" valor={c?.colorSecundario ?? SECUNDARIO} paleta={paletaDelPlan(c?.colorSecundario ?? SECUNDARIO)} />
            </div>
          </Tarjeta>
          <Tarjeta id="inv-textos" titulo="Textos del módulo">
            <Textos titulo="Cómo se ve al compartir el enlace" nota="Si dejas un campo vacío, se usan el título y la descripción de la campaña." campos={INVITA_COMPARTIR_CAMPOS} v={contenido} />
            <Textos titulo="Lo que lee el cliente en «Invita y gana»" nota="Si dejas un campo vacío, se usa el texto de siempre, que ves en gris." campos={INVITA_CONTENIDO_CAMPOS} v={contenido} />
          </Tarjeta>
        </div>
      </FormAccion>
    </div>
  )
}
