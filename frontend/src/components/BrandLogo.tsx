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
        viewBox="0 0 40 40"
        className="h-9 w-9 shrink-0"
      >
        <path
          d="M20 3.5 33 8.5v9.2c0 8.2-5.2 15.2-13 18.8-7.8-3.6-13-10.6-13-18.8V8.5L20 3.5Z"
          fill="#0F172A"
        />
        <path
          d="M12.5 25.5c4.2-.3 6.7-2.2 8.2-5.1 1.4-2.8 3.5-4.4 7.2-4.8"
          fill="none"
          stroke="#10B981"
          strokeLinecap="round"
          strokeWidth="2.8"
        />
        <path
          d="m24.2 15.2 4.2-.1-.8 4"
          fill="none"
          stroke="#10B981"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.8"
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
