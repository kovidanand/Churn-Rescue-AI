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
        <path
          d="M18 15v34"
          fill="none"
          stroke="#FFFFFF"
          strokeLinecap="round"
          strokeWidth="6"
        />
        <path
          d="M18 34 33 17"
          fill="none"
          stroke="#94A3B8"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="6"
        />
        <path
          d="M31 48 46 31"
          fill="none"
          stroke="#10B981"
          strokeLinecap="round"
          strokeWidth="6"
        />
        <path d="m40 31 6 .2-1.2 5.8" fill="none" stroke="#10B981" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5" />
        <circle cx="46" cy="31" r="3" fill="#10B981" />
      </svg>
      {showWordmark && (
        <span className="text-[17px] font-semibold tracking-tight text-[#09090B]">
          KeepLine
        </span>
      )}
    </span>
  )
}
