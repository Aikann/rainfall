import { DEFAULT_TEXT_SIZE, type TextSize } from './text-size'

/**
 * In-memory app state shared by the screens. It is lost on reload until
 * local storage arrives (step 2).
 */
export const appState = $state<{ firstName: string; textSize: TextSize }>({
  firstName: '',
  textSize: DEFAULT_TEXT_SIZE,
})
