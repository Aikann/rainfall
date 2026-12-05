import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// The source icon is a full-bleed square (see public/favicon.svg): no padding,
// the platforms round the corners and maskable crops stay inside the drop's margin.
const noPadding = { padding: 0, resizeOptions: { background: '#0B4FA8' } }

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, ...noPadding },
    apple: { ...minimal2023Preset.apple, ...noPadding },
  },
  images: ['public/favicon.svg'],
})
