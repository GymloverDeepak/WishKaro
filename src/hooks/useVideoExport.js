import { useCallback, useEffect, useRef, useState } from 'react'
import { collectFontFaces, createExportJob, startVideoExport, toExportError } from '@/export'
import { saveVideo } from '@/services/videoSaveService'
import { canShareFile, shareFile } from '@/services/shareService'
import { buildVideoFilename } from '@/utils/filename'

/**
 * @typedef {'idle' | 'preparing' | 'fonts' | 'rendering' | 'retrying' | 'finalizing' | 'done' | 'error' | 'cancelled'} ExportStatus
 */

const IDLE = Object.freeze({
  status: /** @type {ExportStatus} */ ('idle'),
  progress: 0,
  framesDone: 0,
  totalFrames: 0,
  error: null,
  result: null, // { blob, filename, format, durationSeconds, size }
  saved: null, // { location, path }
  saving: false,
})

const ACTIVE = new Set(['preparing', 'fonts', 'rendering', 'retrying', 'finalizing'])

/**
 * Video export state machine for the Export panel.
 *
 * Exports run in a Web Worker (see startVideoExport); this hook only holds
 * progress and the finished Blob. It never touches the live preview.
 * The worker is cancelled if the component unmounts mid-export, and the
 * page asks for confirmation before closing while an export is running.
 */
export function useVideoExport() {
  const [state, setState] = useState(IDLE)
  const runRef = useRef(null)
  const isActive = ACTIVE.has(state.status)

  useEffect(() => () => runRef.current?.cancel(), [])

  useEffect(() => {
    if (!isActive) return
    const warn = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isActive])

  /**
   * @param {Parameters<typeof createExportJob>[0] & { fontRequest: { text: string, fontId: string, bold: boolean, italic: boolean } }} input
   */
  const start = useCallback(async (input) => {
    if (runRef.current) return
    let job
    try {
      job = createExportJob({ ...input, fontFaces: collectFontFaces() })
    } catch (error) {
      setState({ ...IDLE, status: 'error', error: toExportError(error) })
      return
    }

    setState({ ...IDLE, status: 'preparing', totalFrames: job.totalFrames })
    const run = startVideoExport(job, {
      onStage: (stage) => setState((s) => (ACTIVE.has(s.status) ? { ...s, status: stage } : s)),
      onProgress: ({ ratio, framesDone, totalFrames }) =>
        setState((s) => (ACTIVE.has(s.status) ? { ...s, progress: ratio, framesDone, totalFrames } : s)),
    })
    runRef.current = run
    try {
      const blob = await run.promise
      const tag = input.format.filenameTag
      const filename = buildVideoFilename(tag ? `${input.categoryId}-${tag}` : input.categoryId, input.format.extension)
      setState({
        ...IDLE,
        status: 'done',
        progress: 1,
        framesDone: job.totalFrames,
        totalFrames: job.totalFrames,
        result: { blob, filename, format: input.format, durationSeconds: job.durationSeconds, size: blob.size },
      })
    } catch (error) {
      const exportError = toExportError(error)
      setState({ ...IDLE, status: exportError.code === 'cancelled' ? 'cancelled' : 'error', error: exportError })
    } finally {
      runRef.current = null
    }
  }, [])

  const cancel = useCallback(() => runRef.current?.cancel(), [])

  const save = useCallback(async () => {
    const result = state.result
    if (!result) return
    setState((s) => ({ ...s, saving: true, error: null }))
    try {
      const saved = await saveVideo(result.blob, result.filename)
      setState((s) => ({ ...s, saving: false, saved }))
    } catch (error) {
      setState((s) => ({ ...s, saving: false, error: toExportError(error, 'save-failed') }))
    }
  }, [state.result])

  const share = useCallback(async () => {
    const result = state.result
    if (!result) return
    try {
      await shareFile(result.blob, result.filename)
    } catch (error) {
      if (error?.name === 'AbortError' || /cancel/i.test(String(error?.message))) return // user closed the sheet
      setState((s) => ({ ...s, error: toExportError(error, 'save-failed') }))
    }
  }, [state.result])

  // Drops the finished video (and its memory) once the user is done with it.
  const reset = useCallback(() => setState(IDLE), [])

  const canShare = Boolean(state.result && canShareFile(state.result.blob.type))

  return { ...state, isActive, canShare, start, cancel, save, share, reset }
}
