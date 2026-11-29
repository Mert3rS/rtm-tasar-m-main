import type { WorkspaceTab } from './WorkspacePanel'
import { StudioIcon } from './StudioIcon'

const links = {
  ceramic: ['Seramik kataloğu', 'Zemin, duvar ve tezgâh arası'],
  module: ['Modül kataloğu', 'Mekâna yeni modüller ekleyin'],
  cabinet: ['Banyo dolabı kataloğu', 'Ürünleri ve 3B modelleri inceleyin'],
  room: ['Mekânı düzenle', 'Oda ölçüleri ve mekân öğeleri'],
  front: ['Kapak modelleri', 'EMSY serileri ve yüzeyler'],
} as const
const titles = {
  ceramic: 'Seramik',
  module: 'Modüller',
  cabinet: 'Banyo dolabı',
  room: 'Mekân',
  front: 'Kapaklar',
}
const captions = {
  ceramic: 'Zemin ve duvar',
  module: 'Modül ekle',
  cabinet: 'Ürün seçimi',
  room: 'Ölçü ve yerleşim',
  front: 'Model seçimi',
}

export function CatalogStepLinks({
  step,
  bathroom,
  onOpen,
}: {
  step: number
  bathroom: boolean
  onOpen: (tab: WorkspaceTab) => void
}) {
  if (step === 3 || step === 5) return null
  const entries: (keyof typeof links)[] =
    step === 1 || step === 2
      ? [bathroom ? 'cabinet' : 'module', 'room']
      : ['room', 'front', 'ceramic']
  return (
    <section className="dc-step-catalog" aria-label="Bu adımın kataloğu">
      <div className="dc-step-catalog-heading">
        <p className="dc-eyebrow">TASARIM ARAÇLARI</p>
        <span>Seçin, canlı görün.</span>
      </div>
      <div data-count={entries.length}>
        {entries.map((tab) => (
          <button
            type="button"
            key={tab}
            onClick={() => onOpen(tab)}
            aria-label={`${links[tab][0]}: ${links[tab][1]}`}
            title={links[tab][1]}
          >
            <span className="dc-step-catalog-icon">
              <StudioIcon name={tab === 'room' ? 'measure' : tab === 'front' ? 'door' : 'layers'} />
            </span>
            <span>
              <strong>{titles[tab]}</strong>
              <small>{captions[tab]}</small>
            </span>
            <StudioIcon name="arrow" />
          </button>
        ))}
      </div>
    </section>
  )
}
