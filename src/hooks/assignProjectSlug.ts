import { randomUUID } from 'node:crypto'
import type { CollectionBeforeValidateHook } from 'payload'

import type { Project } from '@/payload-types'

const MAX_SLUG_LENGTH = 120

function slugBase(title: string) {
  return (
    title
      .trim()
      .toLocaleLowerCase('tr-TR')
      .replaceAll('ı', 'i')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'proje'
  )
}

export function projectSlugFromTitle(title: string, uniqueId: string = randomUUID()) {
  const suffix =
    uniqueId.toLowerCase().replace(/[^a-z0-9]/g, '') || randomUUID().replaceAll('-', '')
  const maxBaseLength = MAX_SLUG_LENGTH - suffix.length - 1
  const base = slugBase(title).slice(0, maxBaseLength).replace(/-+$/g, '') || 'proje'

  return `${base}-${suffix}`
}

export function projectSlugForChange(
  title: string,
  existingSlug?: string | null,
  uniqueId?: string,
) {
  return existingSlug || projectSlugFromTitle(title, uniqueId)
}

/**
 * Project URLs are system-owned. Existing URLs stay stable on update, while every
 * new project receives a title-based slug with a UUID suffix. The field-level
 * unique index remains the final concurrency guard.
 */
export const assignProjectSlug: CollectionBeforeValidateHook<Project> = ({
  data,
  operation,
  originalDoc,
}) => {
  if (!data) return data

  return {
    ...data,
    slug: projectSlugForChange(
      typeof data.title === 'string' ? data.title : '',
      operation === 'update' ? originalDoc?.slug : undefined,
    ),
  }
}
