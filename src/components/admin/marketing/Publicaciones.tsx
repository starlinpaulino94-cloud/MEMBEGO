import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { nombreDelTipo, rutaPublicaDe, selloDePublicacion, TIPOS_DE_PUBLICACION } from '@/modules/admin/marketing/nucleo'
import type { getPublicacion, Publicacion } from '@/modules/admin/marketing/publicaciones'
import { actualizarPost, eliminarPost } from '@/modules/admin/postActions'
import { Copiar } from '../clientela/Copiar'
import { Enlace } from '../clientela/piezas'
import type { Accion } from '../diario/FormAccion'
import { Peligro } from '../diario/pedidos/PedidoNuevo'
import { Cabecera, CampoOpciones, CampoTexto, Filtros, Paginas, SinNada } from '../diario/piezas'
import { Confirmar } from './piezas'
import { publicacion, RUTA_PUBLICACIONES } from './rutas'

export type FichaPublicacion = NonNullable<Awaited<ReturnType<typeof getPublicacion>>>
type Cuando = (d: Date) => string
const paso = (p: { activo: boolean }) => (p.activo ? 'ocultar' : 'publicar')
const BOTON = { ocultar: 'Ocultar', publicar: 'Publicar' } as const

export function PublicacionesNuevas({ filas, total, filtros, paginacion, puede, cuando }: { filas: Publicacion[] | null; total: number; filtros: { q?: string; tipo?: string; estado?: string }; paginacion: Paginacion; puede: { crear: boolean; editar: boolean }; cuando: Cuando }) {
  const hay = Object.values(filtros).some(Boolean)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Publicaciones" texto="Eventos, noticias y beneficios que salen en tu tienda y en Novedades.">
        {puede.crear ? (
          <Ir href={`${RUTA_PUBLICACIONES}/nuevo`} variante="default">
            Crear publicación
          </Ir>
        ) : null}
      </Cabecera>
      <Filtros ruta={RUTA_PUBLICACIONES} etiqueta="Buscar publicaciones" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Título" />
        <CampoOpciones nombre="tipo" etiqueta="Tipo" valor={filtros.tipo} todas="Todos" opciones={TIPOS_DE_PUBLICACION} />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={[['visible', 'Publicada'], ['oculta', 'Oculta']]} />
      </Filtros>
      {!filas || filas.length === 0 ? (
        <Tarjeta>
          <SinNada>{!filas ? 'No se pudieron cargar las publicaciones. Intenta de nuevo en un momento.' : hay ? 'No hay nada con ese filtro.' : 'Todavía no has publicado nada.'}</SinNada>
        </Tarjeta>
      ) : (
        <ul className="emp-fotos" data-tarjetas>
          {filas.map((p) => {
            const sello = selloDePublicacion(p.activo)
            return (
              <li key={p.id}>
                <FotoProducto src={p.imagenUrl} nombre={p.titulo} sizes="(max-width: 640px) 90vw, 240px" className="emp-foto" />
                <span>
                  <Enlace href={publicacion(p.id)}>{p.titulo}</Enlace>
                  <small className="emp-debajo">{[nombreDelTipo(p.tipo), p.fechaEvento ? cuando(p.fechaEvento) : null].filter(Boolean).join(', ')}</small>
                </span>
                <span className="emp-entre">
                  <Badge variant={sello.tono}>{sello.texto}</Badge>
                  {puede.editar ? (
                    <Ir href={publicacion(p.id, paso(p))} etiqueta={`${BOTON[paso(p)]} ${p.titulo}`}>
                      {BOTON[paso(p)]}
                    </Ir>
                  ) : null}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <Paginas ruta={RUTA_PUBLICACIONES} parametros={filtros} paginacion={paginacion} total={total} que="publicaciones" />
    </div>
  )
}

export function FichaDePublicacion({ p, url, puede, cuando }: { p: FichaPublicacion; url: string; puede: { editar: boolean; eliminar: boolean }; cuando: Cuando }) {
  const sello = selloDePublicacion(p.activo)
  const mensaje = `${p.titulo}. ${nombreDelTipo(p.tipo)} de ${p.company.name} en MembeGo. ${url}${rutaPublicaDe(p.company.slug, p.tipo)}`
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={p.titulo} volver={RUTA_PUBLICACIONES}>
        <Badge variant={sello.tono}>{sello.texto}</Badge>
      </Cabecera>
      <div className="emp-cols">
        {p.imagenUrl ? <FotoProducto src={p.imagenUrl} nombre={p.titulo} sizes="(max-width: 640px) 90vw, 360px" className="emp-foto" /> : null}
        <Tarjeta id="pub-datos" titulo="Datos">
          <p>{p.contenido}</p>
          <dl className="emp-lineas">
            <Dato etiqueta="Tipo">{nombreDelTipo(p.tipo)}</Dato>
            {p.fechaEvento ? <Dato etiqueta="Fecha">{cuando(p.fechaEvento)}</Dato> : null}
            {p.lugar ? <Dato etiqueta="Lugar">{p.lugar}</Dato> : null}
            {p.campana ? <Dato etiqueta="Campaña">{p.campana.nombre}</Dato> : null}
          </dl>
        </Tarjeta>
        {puede.editar ? (
          <Tarjeta id="pub-acciones" titulo="Acciones">
            <div className="emp-acciones">
              <Ir href={publicacion(p.id, paso(p))} variante="default">
                {BOTON[paso(p)]}
              </Ir>
              <Ir href={publicacion(p.id, 'editar')}>Editar</Ir>
            </div>
          </Tarjeta>
        ) : null}
      </div>
      <Tarjeta>
        {p.activo ? null : <p className="emp-mut">Está oculta: quien abra el enlace no la verá hasta que la publiques.</p>}
        <div className="emp-acciones">
          <Button asChild>
            <a href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener noreferrer">
              Enviar por WhatsApp
            </a>
          </Button>
          <Copiar texto={`${url}${rutaPublicaDe(p.company.slug, p.tipo)}`}>Copiar enlace</Copiar>
          {puede.eliminar ? <Peligro href={publicacion(p.id, 'eliminar')}>Eliminar publicación</Peligro> : null}
        </div>
      </Tarjeta>
    </div>
  )
}

export function EliminarPublicacion({ id, titulo }: { id: string; titulo: string }) {
  const hacer: Accion = async () => {
    'use server'
    const f = new FormData()
    f.set('id', id)
    return eliminarPost({}, f)
  }
  return <Confirmar titulo={titulo} volver={publicacion(id)} despues={RUTA_PUBLICACIONES} pregunta="¿Eliminar publicación?" dice="Deja de verse en tu página y no se puede deshacer." boton="Sí, eliminar publicación" exito="Publicación eliminada." peligro accion={hacer} />
}

/** Ocultar o publicar sin abrir el formulario: se guarda todo lo demás tal como está. */
export function CambiarPublicacion({ p }: { p: Publicacion }) {
  const { id, titulo, activo } = p
  const igual = { id, tipo: p.tipo, titulo, contenido: p.contenido, imagenUrl: p.imagenUrl ?? '', lugar: p.lugar ?? '', campanaId: p.campanaId ?? 'none', fechaEvento: p.fechaEvento?.toISOString() ?? '', activo: String(!activo) }
  const hacer: Accion = async () => {
    'use server'
    const f = new FormData()
    for (const [k, v] of Object.entries(igual)) f.set(k, v)
    return actualizarPost({}, f)
  }
  return (
    <Confirmar
      titulo={titulo}
      volver={publicacion(id)}
      pregunta={activo ? '¿Ocultar esta publicación?' : '¿Publicar esta publicación?'}
      dice={activo ? 'Deja de verse en tu página. No se borra: la puedes volver a publicar.' : 'Vuelve a verse en tu página. No se avisa otra vez a tus seguidores.'}
      boton={activo ? 'Sí, ocultar' : 'Sí, publicar'}
      exito={activo ? 'Publicación oculta.' : 'Publicación visible.'}
      accion={hacer}
    />
  )
}
