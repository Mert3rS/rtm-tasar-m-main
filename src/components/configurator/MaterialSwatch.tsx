import { palette } from '@/lib/configurator/config'

export function MaterialSwatch({
  color,
  glossy = false,
  hex,
}: {
  color: string
  glossy?: boolean
  hex?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={`dc-swatch ${!hex && palette[color]?.wood ? 'dc-swatch-wood' : ''} ${glossy ? 'dc-swatch-gloss' : ''}`}
      style={{ backgroundColor: hex ?? `var(--material-${color})` }}
    />
  )
}
