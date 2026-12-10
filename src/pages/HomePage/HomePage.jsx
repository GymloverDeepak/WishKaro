import { useMemo, useRef, useState } from 'react'
import { Download, PenLine, RotateCcw, SlidersHorizontal, Sparkles, Type } from 'lucide-react'
import { createStaticPreviewScene, getCategory, getEffect, getStyle } from '@/animations'
import { AnimationCategorySelect } from '@/components/editor/AnimationCategorySelect'
import { AnimationEffectSelect } from '@/components/editor/AnimationEffectSelect'
import { CustomizationPanel } from '@/components/editor/CustomizationPanel'
import { MessageEditor } from '@/components/editor/MessageEditor'
import { TextStylePanel } from '@/components/editor/TextStylePanel'
import { VisualStyleSelect } from '@/components/editor/VisualStyleSelect'
import { ExportButton } from '@/components/export/ExportButton'
import { ExportSettings } from '@/components/export/ExportSettings'
import { AppHeader } from '@/components/layout/AppHeader'
import { AppShell } from '@/components/layout/AppShell'
import { SectionTabs } from '@/components/layout/SectionTabs'
import { SettingsDialog } from '@/components/settings/SettingsDialog'
import { CanvasStage } from '@/components/stage/CanvasStage'
import { PreviewControls } from '@/components/stage/PreviewControls'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { MESSAGE_MAX_LENGTH, MESSAGE_PLACEHOLDER } from '@/config/editor'
import { getExportFormat } from '@/export'
import { useAnimationEngine } from '@/hooks/useAnimationEngine'
import { useEditorState } from '@/hooks/useEditorState'
import { useExportSupport } from '@/hooks/useExportSupport'
import { PREVIEW_QUALITY, usePreviewQuality } from '@/hooks/usePreviewQuality'
import { useTextLayout } from '@/hooks/useTextLayout'
import { TEXT_SAFE_AREA } from '@/config/output'
import { selectBackground } from '@/state/editorState'
import { hashString } from '@/utils/random'
import styles from './HomePage.module.css'

const SECTIONS = [
  { id: 'message', label: 'Message', icon: PenLine },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'animation', label: 'Animation', icon: Sparkles },
  { id: 'customize', label: 'Customize', icon: SlidersHorizontal },
  { id: 'export', label: 'Export', icon: Download },
]

export function HomePage() {
  const [state, dispatch] = useEditorState()
  const [quality, setQuality] = usePreviewQuality()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('message')
  const exportSupport = useExportSupport()
  const canvasRef = useRef(null)

  const category = getCategory(state.categoryId)
  const visualStyle = getStyle(state.categoryId, state.styleId)
  const effect = getEffect(state.effectId)
  const exportFormat = getExportFormat(state.exportFormatId)

  const previewText = state.message.trim() ? state.message : MESSAGE_PLACEHOLDER
  const { layout: textLayout, style: textStyle, fontsReady } = useTextLayout(state, previewText)

  // Every style has a real animated scene; the static text scene remains as a
  // fallback for any style without one. Text is only drawn once its fonts are
  // loaded, so it never appears in a fallback font. Any change to the style,
  // effect, message, text or timing creates a new scene, which restarts the preview.
  const isStaticPreview = !visualStyle?.createScene
  const { textColor, durationSeconds, speed, effectId } = state
  const scene = useMemo(() => {
    const layout = fontsReady ? textLayout : null
    if (!visualStyle?.createScene) return createStaticPreviewScene({ layout, style: textStyle })
    return visualStyle.createScene({
      layout,
      textStyle,
      textColor,
      effectId,
      durationSeconds,
      speed,
      seed: hashString(`${visualStyle.id}|${effectId}|${previewText}`),
    })
  }, [visualStyle, fontsReady, textLayout, textStyle, textColor, effectId, durationSeconds, speed, previewText])

  const { previewMode, background: backgroundSettings } = state
  const background = useMemo(
    () => selectBackground({ previewMode, background: backgroundSettings }),
    [previewMode, backgroundSettings],
  )

  const player = useAnimationEngine(canvasRef, {
    scene,
    background,
    speed: state.speed,
    durationSeconds: state.durationSeconds,
    pixelScale: PREVIEW_QUALITY[quality].pixelScale,
  })

  const showSection = (id) => {
    setActiveSection(id)
    // Bring the panel into view if the user had scrolled past it.
    requestAnimationFrame(() => {
      const panel = document.getElementById(`section-${id}`)
      if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start' })
    })
  }

  const panelProps = (id) => ({
    id: `section-${id}`,
    className: [styles.panel, styles[id]].join(' '),
    'data-active': activeSection === id,
  })

  return (
    <AppShell header={<AppHeader onOpenSettings={() => setSettingsOpen(true)} />}>
      <div className={styles.layout}>
        <div className={styles.previewArea}>
          <CanvasStage
            canvasRef={canvasRef}
            transparent={state.previewMode === 'transparent'}
            isStaticPreview={isStaticPreview}
            summary={[visualStyle?.name, effect?.name].filter(Boolean)}
            label={`Preview of "${previewText}" — ${category?.name}, ${visualStyle?.name}, ${effect?.name}`}
            safeArea={state.showSafeArea ? TEXT_SAFE_AREA : null}
            fontsLoading={!fontsReady}
          />
          <PreviewControls
            player={player}
            previewMode={state.previewMode}
            onPreviewModeChange={(mode) => dispatch({ type: 'setPreviewMode', mode })}
            showSafeArea={state.showSafeArea}
            onShowSafeAreaChange={(value) => dispatch({ type: 'setTextOption', key: 'showSafeArea', value })}
          />
        </div>

        <SectionTabs className={styles.tabs} sections={SECTIONS} active={activeSection} onChange={showSection} />

        <Card title="Your message" icon={PenLine} {...panelProps('message')}>
          <MessageEditor
            value={state.message}
            onChange={(message) => dispatch({ type: 'setMessage', message })}
            maxLength={MESSAGE_MAX_LENGTH}
            placeholder={MESSAGE_PLACEHOLDER}
          />
        </Card>

        <Card
          title="Text"
          icon={Type}
          action={
            <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => dispatch({ type: 'resetText' })}>
              Reset
            </Button>
          }
          {...panelProps('text')}
        >
          <TextStylePanel state={state} dispatch={dispatch} layout={textLayout} previewText={previewText} />
        </Card>

        <Card title="Animation" icon={Sparkles} {...panelProps('animation')}>
          <AnimationCategorySelect
            value={state.categoryId}
            onChange={(categoryId) => dispatch({ type: 'setCategory', categoryId })}
          />
          <VisualStyleSelect
            categoryId={state.categoryId}
            value={state.styleId}
            onChange={(styleId) => dispatch({ type: 'setStyle', styleId })}
          />
          <AnimationEffectSelect
            categoryId={state.categoryId}
            styleId={state.styleId}
            value={state.effectId}
            onChange={(effectId) => dispatch({ type: 'setEffect', effectId })}
          />
        </Card>

        <Card
          title="Customize"
          icon={SlidersHorizontal}
          action={
            <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => dispatch({ type: 'resetCustomization' })}>
              Reset
            </Button>
          }
          {...panelProps('customize')}
        >
          <CustomizationPanel state={state} dispatch={dispatch} />
        </Card>

        <Card title="Export" icon={Download} {...panelProps('export')}>
          <ExportSettings
            value={state.exportFormatId}
            support={exportSupport}
            onChange={(formatId) => dispatch({ type: 'setExportFormat', formatId })}
          />
          <ExportButton formatLabel={exportFormat?.label ?? 'video'} />
        </Card>
      </div>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        previewQuality={quality}
        onPreviewQualityChange={setQuality}
        onStartNew={() => {
          dispatch({ type: 'startNew' })
          setActiveSection('message')
        }}
      />
    </AppShell>
  )
}
