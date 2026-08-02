export const BRAND_NAME = 'BiGSAM Global Logistics'
export const BRAND_SHORT_NAME = 'BiGSAM'
export const BRAND_LOGO_PATH = '/brand/bigsam-logo-transparent.png'
export const BRAND_MARK_PATH = '/brand/bigsam-mark.png'

export function BrandMark({ className = '' }: { className?: string }) {
  return <span className={`logo-mark ${className}`.trim()} aria-hidden="true"><img src={BRAND_MARK_PATH} alt="" /></span>
}

export function BrandArtwork({ className = '', decorative = false }: { className?: string; decorative?: boolean }) {
  return <img className={className} src={BRAND_LOGO_PATH} alt={decorative ? '' : BRAND_NAME} aria-hidden={decorative || undefined} />
}
