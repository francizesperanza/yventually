import { ChevronLeft, ChevronRight } from 'lucide-react'

export const ITEMS_PER_PAGE = 5

type PaginationControlsProps = {
  currentPage: number
  totalPages: number
  label: string
  onPageChange: (page: number) => void
}

function PaginationControls({
  currentPage,
  totalPages,
  label,
  onPageChange,
}: PaginationControlsProps) {
  if (totalPages < 2) return null

  return (
    <nav
      aria-label={`${label} pagination`}
      className="mt-4 flex items-center justify-between gap-2 border-t-2 border-[var(--primary-black)] pt-3"
    >
      <button
        type="button"
        disabled={currentPage === 0}
        onClick={() => onPageChange(currentPage - 1)}
        aria-label="Previous page"
        className="grid size-10 place-items-center border-2 border-[var(--primary-black)] disabled:opacity-50"
      >
        <ChevronLeft aria-hidden="true" className="size-5" />
      </button>
      <p className="font-momo text-sm" aria-live="polite">
        Page {currentPage + 1} of {totalPages}
      </p>
      <button
        type="button"
        disabled={currentPage === totalPages - 1}
        onClick={() => onPageChange(currentPage + 1)}
        aria-label="Next page"
        className="grid size-10 place-items-center border-2 border-[var(--primary-black)] disabled:opacity-50"
      >
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
    </nav>
  )
}

export default PaginationControls
