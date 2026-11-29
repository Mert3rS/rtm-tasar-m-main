'use client'

import { useEffect, useRef, useState } from 'react'
import type { Config } from '@/lib/configurator/config'
import type { SceneExportAPI } from '@/lib/configurator/sceneExport'
import type { CameraView } from '@/lib/configurator/workspaceSchema'
import {
  cutCsv,
  cutParts,
  downloadBlob,
  dxfDocument,
  imageZip,
  outputUnits,
} from '@/lib/configurator/workspaceOutputs'

const views: { view: CameraView | 'front'; name: string }[] = [
  { view: 'general', name: 'genel' },
  { view: 'top', name: 'ustten' },
  { view: 'front', name: 'duvar-a' },
  { view: 'left', name: 'duvar-b' },
  { view: 'ceiling', name: 'tavan' },
  { view: 'right', name: 'duvar-d' },
]
export default function OutputsDialog({
  open,
  onClose,
  config,
  api,
  drawing,
  onMessage,
  onPdf,
}: {
  open: boolean
  onClose: () => void
  config: Config
  api: SceneExportAPI | null
  drawing: () => SVGSVGElement | null
  onMessage: (message: string) => void
  onPdf: (images: { name: string; data: string }[]) => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    [busy, setBusy] = useState(''),
    [rate, setRate] = useState(''),
    [schedule, setSchedule] = useState(false)
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
    else if (!open && dialog.current?.open) dialog.current.close()
  }, [open])
  async function run(name: string, task: () => Promise<void> | void) {
    if (busy) return
    setBusy(name)
    try {
      await task()
      onMessage(`${name} hazırlandı.`)
    } catch (error) {
      onMessage(error instanceof Error ? error.message : 'Dosya hazırlanamadı. Yeniden deneyin.')
    } finally {
      setBusy('')
    }
  }
  async function images() {
    if (!api) throw new Error('3B sahnenin hazırlanmasını bekleyin.')
    const list = []
    for (const v of views) list.push({ name: `rtm-${v.name}.png`, data: await api.capture(v.view) })
    return list
  }
  const parts = cutParts(config),
    area = parts.reduce((a, p) => a + (p.width * p.height * p.quantity) / 1e6, 0)
  const validRate =
    rate !== '' && Number.isFinite(Number(rate)) && Number(rate) > 0 && Number(rate) <= 1000000
  async function manufacturing() {
    const { jsPDF } = await import('jspdf'),
      pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
    const lines = [
      'RTM TASARIM / İMALAT ÖN HAZIRLIĞI',
      'Ölçüler mm. Gövde / ön 18, dıştan arkalık 8 mm; ön yüz payı 4 mm.',
      'Ray boşlukları, çekmece kutusu, delik ve cam detayları atölye standardıyla doğrulanır.',
      'Üretici 3B modelleri panel kesimine dahil değildir; ürün listesinde gösterilir.',
      '',
      ...parts.map(
        (p) =>
          `${p.module} | ${p.part} | ${p.width} × ${p.height} × ${p.thickness} mm | ${p.quantity} adet | Bant: ${p.edge}${p.hinge ? ` | Açılım: ${p.hinge}` : ''}`,
      ),
      '',
      `Hesaplanan net panel alanı: ${area.toFixed(2)} m² (fire ve işçilik hariç)`,
      ...(validRate
        ? [
            `Girilen alan birim bedeli: ${Number(rate).toFixed(2)} TL/m²`,
            `Yalnızca listelenen parça alanı: ${(area * Number(rate)).toFixed(2)} TL (vergi, donanım, işçilik ve fire hariç)`,
          ]
        : ['Birim fiyat girilmedi; fiyat hesaplanmadı.']),
      '',
      'MODÜL / ÜRÜN LİSTESİ',
      ...outputUnits(config).map(
        (u) =>
          `${u.name} | ${u.width} × ${u.height} × ${u.depth} cm | ${u.imported ? 'Üretici modeli' : 'Ön tasarım'}`,
      ),
    ]
    for (let start = 0; start < lines.length; start += 29) {
      if (start) pdf.addPage()
      const canvas = document.createElement('canvas')
      canvas.width = 2400
      canvas.height = 1600
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('PDF hazırlanamadı.')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#18263b'
      ctx.font = '24px Arial'
      lines.slice(start, start + 29).forEach((line, i) => ctx.fillText(line, 55, 70 + i * 49, 2290))
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 8, 8, 281, 187)
    }
    pdf.save('rtm-imalat-on-hazirlik.pdf')
  }
  return (
    <dialog
      ref={dialog}
      className="dc-dialog dc-outputs"
      aria-labelledby="studio-outputs-title"
      onClose={onClose}
      onCancel={(e) => {
        if (busy) e.preventDefault()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) dialog.current?.close()
      }}
    >
      <header>
        <div>
          <p className="dc-eyebrow">RTM / TASARIM DOSYALARI</p>
          <h2 id="studio-outputs-title">Tasarımınızı yanınıza alın.</h2>
          <p>Sunum, çizim ve atölye hazırlığı aynı tasarımdan.</p>
        </div>
        <button
          type="button"
          aria-label="Çıktıları kapat"
          disabled={!!busy}
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </header>
      <div className="dc-output-options">
        <button
          type="button"
          disabled={!!busy || !api}
          onClick={() =>
            void run('Sunum görselleri', async () =>
              downloadBlob(imageZip(await images()), 'rtm-sunum-gorselleri.zip'),
            )
          }
        >
          <span>01</span>
          <div>
            <strong>Sunum görselleri</strong>
            <p>Genel, üstten, yüksek açı ve duvar görünümleri. 1600 × 1000 PNG, tek ZIP dosyası.</p>
          </div>
          <b>ZIP</b>
        </button>
        <button
          type="button"
          disabled={!!busy || !api}
          onClick={() => void run('Müşteri sunumu', async () => onPdf(await images()))}
        >
          <span>02</span>
          <div>
            <strong>Müşteri sunumu</strong>
            <p>Çok açılı görseller, teknik çizim, seçimler ve tasarım bağlantısı.</p>
          </div>
          <b>PDF</b>
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() =>
            void run('DXF çizimi', () =>
              downloadBlob(
                new Blob([dxfDocument(config)], { type: 'application/dxf' }),
                'rtm-on-tasarim.dxf',
              ),
            )
          }
        >
          <span>03</span>
          <div>
            <strong>Ölçülü plan ve duvar görünüşleri</strong>
            <p>
              Milimetre biriminde oda, modüller ve dört duvar projeksiyonu. CAD uygulamaları için.
            </p>
          </div>
          <b>DXF</b>
        </button>
        <button
          type="button"
          disabled={!!busy || !api}
          onClick={() =>
            void run('3B model', async () => {
              if (api)
                downloadBlob(
                  new Blob([await api.collada()], { type: 'model/vnd.collada+xml' }),
                  'rtm-tasarim.dae',
                )
            })
          }
        >
          <span>04</span>
          <div>
            <strong>SketchUp için 3B model</strong>
            <p>
              Mekân ve mobilyaların gerçek ölçekte geometrisi. COLLADA destekleyen uygulamalarda içe
              aktarın.
            </p>
          </div>
          <b>DAE</b>
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void run('İmalat föyü', manufacturing)}
        >
          <span>05</span>
          <div>
            <strong>İmalat ön hazırlığı</strong>
            <p>
              Gövde, raf ve ön yüz ölçüleri; bant kenarları, açılım yönleri ve ürün dökümü. Atölyede
              doğrulanacak ön föy.
            </p>
          </div>
          <b>PDF</b>
        </button>
        <button
          type="button"
          disabled={!!busy}
          aria-expanded={schedule}
          onClick={() => setSchedule(!schedule)}
        >
          <span>06</span>
          <div>
            <strong>Parça listesi ve maliyet ön hesabı</strong>
            <p>
              CSV parça listesi; kendi alan birim bedelinizle, listelenen panel alanının hesabı.
            </p>
          </div>
          <b>CSV</b>
        </button>
      </div>
      {schedule ? (
        <section className="dc-output-schedule">
          <label>
            Alan birim bedeli (TL/m²)
            <input
              type="number"
              min="0.01"
              step="0.01"
              max="1000000"
              aria-invalid={rate !== '' && !validRate}
              value={rate}
              placeholder="İsteğe bağlı"
              onChange={(e) => setRate(e.target.value)}
            />
          </label>
          {rate !== '' && !validRate ? (
            <p role="status">
              0 ile 1.000.000 arasında geçerli bir birim bedel girin veya alanı boş bırakın.
            </p>
          ) : null}
          <p>
            {area.toFixed(2)} m² net parça alanı
            {validRate ? ` · ${(area * Number(rate)).toLocaleString('tr-TR')} TL` : ''}
          </p>
          <p className="dc-hint">
            Fire, donanım, kapak/çekmece sistemi, işçilik ve vergi dahil değildir.
          </p>
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              void run('CSV listesi', () =>
                downloadBlob(
                  new Blob([cutCsv(config)], { type: 'text/csv;charset=utf-8' }),
                  'rtm-parca-listesi.csv',
                ),
              )
            }
          >
            CSV listesini indir
          </button>
        </section>
      ) : null}
      <footer>
        <button
          type="button"
          disabled={!!busy}
          onClick={() =>
            void run('Teknik çizim', async () => {
              const svg = drawing()
              if (!svg) throw new Error('Teknik çizim hazırlanamadı.')
              const { exportPdf } = await import('@/lib/configurator/export')
              await exportPdf(config, svg)
            })
          }
        >
          Yalnızca teknik çizim · PDF
        </button>
        <p role="status" aria-live="polite">
          {busy
            ? `${busy} hazırlanıyor…`
            : 'Üretim öncesinde ölçü ve donanım uyumluluğu doğrulanmalıdır.'}
        </p>
      </footer>
    </dialog>
  )
}
