import { describe, expect, it } from 'vitest'

import { Projects, projectSlugField } from '@/collections/Projects'
import { projectSlugForChange, projectSlugFromTitle } from '@/hooks/assignProjectSlug'

const UUID = '550e8400-e29b-41d4-a716-446655440000'

describe('Automatic project URLs', () => {
  it('creates a Turkish-safe, title-based and unique URL name', () => {
    expect(projectSlugFromTitle('  Nişantaşı Mutfak  ', UUID)).toBe(
      'nisantasi-mutfak-550e8400e29b41d4a716446655440000',
    )
    expect(projectSlugFromTitle('Nişantaşı Mutfak', 'another-id')).not.toBe(
      projectSlugFromTitle('Nişantaşı Mutfak', UUID),
    )
  })

  it('keeps generated URL names within the schema limit', () => {
    const slug = projectSlugFromTitle('Çok Uzun Proje Adı '.repeat(20), UUID)

    expect(slug).toHaveLength(120)
    expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  })

  it('never changes the URL name of an existing project', () => {
    expect(projectSlugForChange('Yeni Proje Adı', 'mevcut-proje-url')).toBe('mevcut-proje-url')
  })

  it('hides the project URL field from administrators', () => {
    expect(projectSlugField.admin.hidden).toBe(true)
    expect(Projects.hooks?.beforeValidate).toContainEqual(expect.any(Function))
  })
})
