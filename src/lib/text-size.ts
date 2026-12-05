/** The three text sizes offered in the settings (see `Settings.textSize`). */
export type TextSize = 'normal' | 'large' | 'x-large'

export const DEFAULT_TEXT_SIZE: TextSize = 'large'

/** French labels, in the order shown to the user. */
export const TEXT_SIZE_OPTIONS: readonly { value: TextSize; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'large', label: 'Grand' },
  { value: 'x-large', label: 'Très grand' },
]

/**
 * Root font size in px for each text size. Every size in the app is in `rem`,
 * so changing the root scales the whole interface. `large` is the 20 px base
 * of the mockups.
 */
export const ROOT_FONT_SIZE_PX: Record<TextSize, number> = {
  normal: 17,
  large: 20,
  'x-large': 24,
}

export function isTextSize(value: unknown): value is TextSize {
  return value === 'normal' || value === 'large' || value === 'x-large'
}
