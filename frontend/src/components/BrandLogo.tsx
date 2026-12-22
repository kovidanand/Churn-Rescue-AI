type BrandLogoProps = {
  className?: string
  showWordmark?: boolean
}

export function BrandLogo({
  className = '',
  showWordmark = true,
}: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        className="h-9 w-9 shrink-0"
      >
        <rect width="64" height="64" rx="14" fill="#09090B" />
        <path d="M32 12 49 19v13c0 10.6-6.8 19.4-17 23.5C21.8 51.4 15 42.6 15 32V19l17-7Z" fill="none" stroke="#FFFFFF" strokeLinejoin="round" strokeWidth="5" />
        <path d="M21 34.5 29 42l15-20" fill="none" stroke="#10B981" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5.5" />
      </svg>
      {showWordmark && (
        <span className="text-[17px] font-semibold tracking-tight text-[#09090B]">
          ChurnGuard
        </span>
      )}
    </span>
  )
}
