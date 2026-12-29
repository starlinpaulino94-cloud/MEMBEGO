import { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { Search } from 'lucide-react'
import { buscarExcursionesPublicas, type ResultadoBusqueda } from '@/modules/excursiones/catalogo/search-queries'
import { ExcursionCard } from '@/components/public/ExcursionCard'
import { SITE_NAME } from '@/lib/site'
import { shareMetadata } from '@/lib/share/metadata'
import { EmptyState } from '@/components/system/EmptyState'

interface ExcursionesPageProps {
  searchParams: Promise<{
    q?: string
    cat?: string
    emp?: string
    fd?: string
    fh?: string
    stock?: string
    p?: string
  }>
}

export const revalidate = 300

export async function generateMetadata({ searchParams }: ExcursionesPageProps): Promise<Metadata> {
  const params = await searchParams
  const query = params.q ?? ''
  
  return shareMetadata({
    title: query ? `Buscar: ${query} · Excursiones · ${SITE_NAME}` : `Todas las excursiones · ${SITE_NAME}`,
    description: query 
      ? `Resultados para "${query}". Encuentra tu próxima aventura filtrando por destino, fecha, categoría y más.`
      : 'Explora todas las excursiones disponibles en MembeGo. Filtra por destino, fecha, categoría, precio y disponibilidad.',
    url: `/excursiones${query ? `?q=${encodeURIComponent(query)}` : ''}` })
}

export default async function ExcursionesPage({ searchParams }: ExcursionesPageProps) {
  const params = await searchParams
  
  const pagina = Math.max(1, parseInt(params.p ?? '1', 10) || 1)
  const fecha = (valor?: string) => {
    const d = valor ? new Date(valor) : null
    return d && !Number.isNaN(d.getTime()) ? d : undefined
  }

  const resultado = await buscarExcursionesPublicas({
    query: params.q ?? '',
    categoria: params.cat || undefined,
    companyId: params.emp || undefined,
    fechaDesde: fecha(params.fd),
    fechaHasta: fecha(params.fh),
    soloConStock: params.stock === '1',
    excluirFinalizadas: true,
    pagina,
    porPagina: 12,
  })

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-card">
        <div className="mx-auto max-w-6xl px-4 py-4">
          <Link
            href="/empresas"
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            Empresas
          </Link>
        </div>
      </div>

      {/* Hero + Search */}
      <div className="bg-card/50 border-b">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <div className="mb-6">
            <h1 className="text-h2 font-bold tracking-tight">
              {params.q ? `Resultados para "${params.q}"` : 'Todas las excursiones'}
            </h1>
            <p className="mt-1 text-muted-foreground">
              Explora experiencias y tours de todas las empresas. Filtra por destino, fecha, categoría y disponibilidad.
            </p>
          </div>

          {/* Search Bar */}
          <SearchForm 
            initialQuery={params.q ?? ''}
            initialCategoria={params.cat ?? ''}
            initialEmpresa={params.emp ?? ''}
            initialFechaDesde={params.fd ?? ''}
            initialFechaHasta={params.fh ?? ''}
            initialSoloConStock={params.stock === '1'}
            categorias={resultado.categorias}
            empresas={resultado.empresas}
          />
        </div>
      </div>

      {/* Results */}
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Suspense fallback={<ResultsSkeleton />}>
          <ResultsGrid 
            excursiones={resultado.excursiones}
            total={resultado.total}
            pagina={resultado.pagina}
            totalPaginas={resultado.totalPaginas}
            currentParams={params}
          />
        </Suspense>
      </div>
    </div>
  )
}

function SearchForm({ 
  initialQuery, 
  initialCategoria, 
  initialEmpresa,
  initialFechaDesde,
  initialFechaHasta,
  initialSoloConStock,
  categorias,
  empresas,
}: { 
  initialQuery: string
  initialCategoria: string
  initialEmpresa: string
  initialFechaDesde: string
  initialFechaHasta: string
  initialSoloConStock: boolean
  categorias: ResultadoBusqueda['categorias']
  empresas: ResultadoBusqueda['empresas']
}) {
  return (
    <form action="/excursiones" method="GET" className="space-y-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            name="q"
            placeholder="Buscar excursiones por nombre, destino, categoría..."
            defaultValue={initialQuery}
            className="w-full pl-10 rounded-xl border bg-background px-4 py-3 text-base transition focus:ring-2 focus:ring-primary"
          />
        </div>
        <button type="submit" className="whitespace-nowrap rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90">
          Buscar
        </button>
      </div>

      {/* Quick filters row */}
      <div className="flex flex-wrap items-center gap-3">
        <svg className="h-4 w-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
        <div className="flex flex-wrap gap-2">
          <select name="cat" aria-label="Filtrar por categoría" className="rounded-xl border bg-background px-3 py-2 text-sm" defaultValue={initialCategoria}>
            <option value="">Todas las categorías</option>
            {categorias.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select name="emp" aria-label="Filtrar por empresa" className="rounded-xl border bg-background px-3 py-2 text-sm" defaultValue={initialEmpresa}>
            <option value="">Todas las empresas</option>
            {empresas.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
          <input type="date" name="fd" aria-label="Fecha desde" className="rounded-xl border bg-background px-3 py-2 text-sm" defaultValue={initialFechaDesde} min={new Date().toISOString().split('T')[0]} />
          <input type="date" name="fh" aria-label="Fecha hasta" className="rounded-xl border bg-background px-3 py-2 text-sm" defaultValue={initialFechaHasta} min={initialFechaDesde || new Date().toISOString().split('T')[0]} />
          <label className="flex items-center gap-2 rounded-xl border bg-background px-3 py-2 text-sm cursor-pointer">
            <input type="checkbox" name="stock" defaultChecked={initialSoloConStock} className="rounded border-input" />
            Solo con cupos
          </label>
        </div>
      </div>
    </form>
  )
}

function ResultsGrid({ 
  excursiones, 
  total, 
  pagina, 
  totalPaginas,
  currentParams
}: { 
  excursiones: ResultadoBusqueda['excursiones']
  total: number
  pagina: number
  totalPaginas: number
  currentParams: Record<string, string | undefined>
}) {
  if (excursiones.length === 0) {
    return (
      <EmptyState
        icon={Search}
        title={currentParams.q ? 'Sin resultados' : 'No hay excursiones disponibles'}
        description={currentParams.q 
          ? `No encontramos excursiones para "${currentParams.q}". Intenta con otros términos o amplía tus filtros.`
          : 'Actualmente no hay excursiones publicadas con tus filtros.'
        }
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {total} excursion{total !== 1 ? 'es' : ''} encontrada{total !== 1 ? 's' : ''}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {excursiones.map(({ company, ...exc }) => (
          <ExcursionCard
            key={exc.id}
            espacio="publico"
            excursion={{
              ...exc,
              empresa: company,
              precioDesde: exc.variantes.length > 0 ? Math.min(...exc.variantes.map((v) => v.precioAdulto)) : null,
              cupoDisponible: exc.proximasSalidas.find((s) => !s.fechaPasada)?.cupoDisponible ?? null,
            }}
          />
        ))}
      </div>

      {totalPaginas > 1 && (
        <Pagination 
          pagina={pagina} 
          totalPaginas={totalPaginas} 
          currentParams={currentParams} 
        />
      )}
    </div>
  )
}

function Pagination({
  pagina,
  totalPaginas,
  currentParams,
}: {
  pagina: number
  totalPaginas: number
  currentParams: Record<string, string | undefined>
}) {
  const createUrl = (p: number) => {
    const params = new URLSearchParams()
    Object.entries(currentParams).forEach(([k, v]) => {
      if (v && k !== 'p') params.set(k, v as string)
    })
    if (p > 1) params.set('p', String(p))
    return `/excursiones?${params.toString()}`
  }

  return (
    <nav className="flex items-center justify-center gap-2" aria-label="Paginación">
      <Link
        href={createUrl(pagina - 1)}
        className={`rounded-xl border px-4 py-2 text-sm font-medium transition ${pagina <= 1 ? 'opacity-50 pointer-events-none' : ''}`}
        aria-disabled={pagina <= 1}
      >
        Anterior
      </Link>
      <span className="text-sm text-muted-foreground">
        Página {pagina} de {totalPaginas}
      </span>
      <Link
        href={createUrl(pagina + 1)}
        className={`rounded-xl border px-4 py-2 text-sm font-medium transition ${pagina >= totalPaginas ? 'opacity-50 pointer-events-none' : ''}`}
        aria-disabled={pagina >= totalPaginas}
      >
        Siguiente
      </Link>
    </nav>
  )
}

function ResultsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <div key={i} className="animate-pulse overflow-hidden rounded-xl border bg-card">
          <div className="aspect-video bg-muted" />
          <div className="p-4 space-y-3">
            <div className="h-4 w-3/4 bg-muted rounded" />
            <div className="h-4 w-1/2 bg-muted rounded" />
            <div className="h-3 w-full bg-muted rounded" />
            <div className="h-3 w-2/3 bg-muted rounded" />
          </div>
        </div>
      ))}
    </div>
  )
}
