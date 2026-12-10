import { useEffect, useReducer, useRef } from 'react'
import { editorReducer, hydrateEditorState, serializeEditorState } from '@/state/editorState'

const STORAGE_KEY = 'wishkaro:editor:v1'
const SAVE_DELAY_MS = 400

function loadSaved() {
  try {
    return hydrateEditorState(JSON.parse(localStorage.getItem(STORAGE_KEY)))
  } catch {
    return hydrateEditorState(null)
  }
}

/**
 * Editor state with a locally saved draft, so the message and settings
 * survive reloads (e.g. Android discarding the app in the background).
 * Also releases the previous background image's memory when it's replaced.
 */
export function useEditorState() {
  const [state, dispatch] = useReducer(editorReducer, undefined, loadSaved)

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeEditorState(state)))
      } catch {
        // Storage unavailable (private mode, quota): the draft just isn't saved.
      }
    }, SAVE_DELAY_MS)
    return () => clearTimeout(id)
  }, [state])

  const image = state.background.image
  const previousImage = useRef(image)
  useEffect(() => {
    const previous = previousImage.current
    if (previous && previous !== image) releaseImage(previous)
    previousImage.current = image
  }, [image])
  useEffect(() => () => releaseImage(previousImage.current), [])

  return [state, dispatch]
}

function releaseImage(image) {
  if (!image) return
  image.bitmap.close()
  URL.revokeObjectURL(image.url)
}
