'use client'

import { useEffect, useState } from 'react'
import {
  ClampToEdgeWrapping,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three'
import { catalogProduct } from '@/lib/configurator/catalog'

/** Owned texture per surface: stale loads and GPU allocations are disposed on changes/unmount. */
export function useCatalogTexture(id?: string, width = 1, height = 1) {
  const product = catalogProduct(id)
  const url = product?.texture
  const face = product?.category === 'front'
  const [loaded, setLoaded] = useState<{ url: string; texture: Texture } | null>(null)
  useEffect(() => {
    if (!url) return
    let active = true
    const texture = new TextureLoader().load(url, () => {
      if (active) setLoaded({ url, texture })
      else texture.dispose()
    })
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = texture.wrapT = face ? ClampToEdgeWrapping : RepeatWrapping
    texture.anisotropy = 4
    return () => {
      active = false
      texture.dispose()
    }
  }, [url, face])
  const texture = loaded?.url === url ? loaded?.texture : null
  useEffect(() => {
    if (!texture) return
    texture.repeat.set(
      face ? 1 : width / ((product?.width ?? 100) / 100),
      face ? 1 : height / ((product?.depth ?? 100) / 100),
    )
  }, [texture, width, height, product?.width, product?.depth, face])
  return texture
}

export function CatalogMaterial({
  id,
  width,
  height,
  color,
}: {
  id?: string
  width: number
  height: number
  color: string
}) {
  const texture = useCatalogTexture(id, width, height)
  const product = catalogProduct(id)
  return (
    <meshStandardMaterial
      map={texture}
      color={texture ? '#ffffff' : (product?.color ?? color)}
      roughness={product?.finish === 'Parlak' ? 0.22 : 0.72}
    />
  )
}
