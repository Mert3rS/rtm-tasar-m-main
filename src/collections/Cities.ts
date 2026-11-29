import type { CollectionConfig } from 'payload'

import { isAuthenticated } from '../access/isAuthenticated'

export const Cities: CollectionConfig = {
  slug: 'cities',
  labels: { singular: 'Şehir', plural: 'Şehirler' },
  access: {
    create: isAuthenticated,
    delete: isAuthenticated,
    read: () => true,
    update: isAuthenticated,
  },
  admin: {
    description:
      'Şehir ve ülke bilgisini burada tanımlayın. Bir projede özel Küre konumu girilmezse işaretçi bu şehir koordinatlarını kullanır.',
    defaultColumns: ['name', 'country', 'latitude', 'longitude', 'updatedAt'],
    useAsTitle: 'name',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      label: 'Şehir adı',
      required: true,
    },
    {
      name: 'slug',
      type: 'text',
      label: 'URL adı',
      index: true,
      required: true,
      unique: true,
    },
    {
      name: 'country',
      type: 'relationship',
      label: 'Ülke',
      relationTo: 'countries',
      required: true,
    },
    {
      name: 'locationPicker',
      type: 'ui',
      admin: {
        components: {
          Field: {
            path: '/components/admin/CoordinateGlobePicker#CoordinateGlobePicker',
            clientProps: {
              label: 'Şehir konumunu dünya üzerinden seçin',
              description:
                'Dünya üzerinde şehrin merkezine tıklayın. Seçtiğiniz nokta aşağıdaki enlem ve boylam alanlarına aktarılır.',
              latitudePath: 'latitude',
              longitudePath: 'longitude',
            },
          },
        },
      },
    },
    {
      name: 'latitude',
      type: 'number',
      label: 'Enlem',
      max: 90,
      min: -90,
      required: true,
      admin: { description: 'Kuzey pozitif, güney negatif. Örn. 41.0082', step: 0.000001 },
    },
    {
      name: 'longitude',
      type: 'number',
      label: 'Boylam',
      max: 180,
      min: -180,
      required: true,
      admin: { description: 'Doğu pozitif, batı negatif. Örn. 28.9784', step: 0.000001 },
    },
  ],
}
