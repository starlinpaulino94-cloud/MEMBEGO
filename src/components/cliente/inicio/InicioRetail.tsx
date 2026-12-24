import { CelebracionBienvenida } from '@/components/cliente/CelebracionBienvenida'
import { PopupInteligente } from '@/components/engagement/PopupInteligente'
import type { PanelPersonal } from '@/modules/cliente/panelPersonal'
import type { InicioVista } from '@/modules/home/vista'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import { InicioComercial } from './InicioComercial'
import { VibeReferidos } from './VibeReferidos'

/**
 * EL INICIO DEL CLIENTE (aprobado 2026-12-24): una tienda limpia. Banners,
 * tarjetas pequeñas, ofertas, descuentos, negocios, membresías e invitación.
 *
 * Aquí no hay NADA pendiente fijo: un pago a medias o un beneficio que vence se
 * avisan flotando y se quitan solos (`PopupInteligente`).
 */
export function InicioRetail({
  comercial,
  personal,
  ofertas = [],
}: {
  comercial: InicioVista
  personal: PanelPersonal
  /** Ofertas vivas sobre el catálogo (Commerce Core). Vacío = sin ese bloque. */
  ofertas?: readonly OfertaPublica[]
}) {
  return (
    // Margen negativo espejo del CustomerShell (`px-4 py-4 lg:px-6`): el diseño
    // es a sangre — los carriles se asoman por el borde y las franjas van de
    // lado a lado. En móvil la columna se centra; en escritorio ocupa `main`.
    <div className="retail -mx-4 -my-4 min-w-0 overflow-x-hidden bg-card pb-4 text-foreground lg:-mx-6">
      {/* Felicitación por encima de la app tras registrarse. */}
      <CelebracionBienvenida />

      {!personal.walletError && personal.engagement.popups ? <PopupInteligente candidato={personal.popup} /> : null}

      <div className="mx-auto w-full max-w-md md:max-w-xl lg:max-w-7xl">
        <InicioComercial data={comercial} ofertas={ofertas} />

        {/* La invitación cierra la pantalla. */}
        <VibeReferidos />
      </div>
    </div>
  )
}
