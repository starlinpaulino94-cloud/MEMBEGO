import { Eye } from 'lucide-react'

/** Una línea que dice quién verá lo que se está publicando. Solo informa: no cambia nada. */
export function NotaVisibilidad({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
      <Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        <strong className="font-medium text-foreground">Quién lo ve:</strong> {children}
      </span>
    </p>
  )
}
