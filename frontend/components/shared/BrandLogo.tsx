import { Scale } from 'lucide-react'

type BrandLogoProps = {
  className?: string
  iconClassName?: string
  textClassName?: string
  showText?: boolean
  text?: string
}

export default function BrandLogo({
  className = '',
  iconClassName = '',
  textClassName = '',
  showText = true,
  text = 'DROITS',
}: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Scale className={`h-6 w-6 text-primary ${iconClassName}`} aria-hidden="true" />

      {showText ? (
        <span className={`font-syne font-bold text-primary tracking-tight ${textClassName}`}>{text}</span>
      ) : null}
    </span>
  )
}