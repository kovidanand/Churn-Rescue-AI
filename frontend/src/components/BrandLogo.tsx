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
        <rect width="64" height="64" rx="14" fill="#0F172A" />
        <path
          d="M32 13 49 20v12c0 10.8-6.8 19.7-17 24-10.2-4.3-17-13.2-17-24V20l17-7Z"
          fill="none"
          stroke="#FFFFFF"
          strokeLinejoin="round"
          strokeWidth="5"
        />
        <path
          d="M22 40c5.4-.4 8.8-2.8 10.8-6.6 1.8-3.5 4.6-5.7 9.4-6.3"
          fill="none"
          stroke="#10B981"
          strokeLinecap="round"
          strokeWidth="5"
        />
        <path
          d="m37.5 26.8 5.2-.1-1 5"
          fill="none"
          stroke="#10B981"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="5"
        />
      </svg>
      {showWordmark && (
        <span className="text-[17px] font-bold tracking-tight text-[#0F172A]">
          ChurnRescue <span className="text-[#10B981]">AI</span>
        </span>
      )}
    </span>
  )
}
