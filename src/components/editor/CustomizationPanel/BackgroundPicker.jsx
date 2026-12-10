import { useId, useState } from 'react'
import { Image as ImageIcon, ImagePlus, Palette, Trash2, Upload, Waves } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ColorField } from '@/components/ui/ColorField'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { GRADIENT_PRESETS, gradientToCss } from '@/config/backgrounds'
import { BACKGROUND_COLOR_PRESETS } from '@/config/editor'
import { loadBackgroundImage } from '@/services/imageService'
import styles from './CustomizationPanel.module.css'

const TYPE_OPTIONS = [
  { value: 'color', label: 'Color', icon: Palette },
  { value: 'gradient', label: 'Gradient', icon: Waves },
  { value: 'image', label: 'Image', icon: ImageIcon },
]

/**
 * @param {{
 *   background: { type: string, color: string, gradientId: string, image: { url: string, name: string } | null },
 *   dispatch: import('react').Dispatch<object>,
 * }} props
 */
export function BackgroundPicker({ background, dispatch }) {
  return (
    <div className={styles.group}>
      <SegmentedControl
        label="Background"
        value={background.type}
        options={TYPE_OPTIONS}
        onChange={(backgroundType) => dispatch({ type: 'setBackgroundType', backgroundType })}
      />

      {background.type === 'color' && (
        <ColorField
          label="Background color"
          value={background.color}
          presets={BACKGROUND_COLOR_PRESETS}
          onChange={(color) => dispatch({ type: 'setBackgroundColor', color })}
        />
      )}

      {background.type === 'gradient' && (
        <div className={styles.gradients} role="group" aria-label="Gradient presets">
          {GRADIENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={styles.gradient}
              aria-pressed={background.gradientId === preset.id}
              onClick={() => dispatch({ type: 'setGradient', gradientId: preset.id })}
            >
              <span className={styles.gradientSwatch} style={{ background: gradientToCss(preset) }} />
              <span className={styles.gradientName}>{preset.name}</span>
            </button>
          ))}
        </div>
      )}

      {background.type === 'image' && <ImageUpload image={background.image} dispatch={dispatch} />}
    </div>
  )
}

function ImageUpload({ image, dispatch }) {
  const inputId = useId()
  const [status, setStatus] = useState({ loading: false, error: '' })

  const handleFile = async (file) => {
    if (!file) return
    setStatus({ loading: true, error: '' })
    try {
      dispatch({ type: 'setBackgroundImage', image: await loadBackgroundImage(file) })
      setStatus({ loading: false, error: '' })
    } catch (error) {
      setStatus({ loading: false, error: error.message })
    }
  }

  const fileInput = (
    <input
      id={inputId}
      type="file"
      accept="image/jpeg,image/png,image/webp,image/*"
      className="visually-hidden"
      onChange={(event) => {
        handleFile(event.target.files?.[0])
        event.target.value = '' // allow choosing the same file again
      }}
    />
  )

  return (
    <div className={styles.imageUpload}>
      {fileInput}
      {image ? (
        <div className={styles.imageCard}>
          <img className={styles.imageThumb} src={image.url} alt="" />
          <div className={styles.imageInfo}>
            <p className={styles.imageName} title={image.name}>
              {image.name}
            </p>
            <p className={styles.imageMeta}>Fills the frame, centered</p>
            <div className={styles.imageActions}>
              <label htmlFor={inputId} className={styles.fileButton}>
                <Upload size={16} aria-hidden />
                Replace
              </label>
              <Button
                variant="ghost"
                size="sm"
                icon={Trash2}
                onClick={() => dispatch({ type: 'setBackgroundImage', image: null })}
              >
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className={styles.dropzone}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            handleFile(event.dataTransfer.files?.[0])
          }}
        >
          <ImagePlus size={28} aria-hidden />
          <span className={styles.dropzoneTitle}>{status.loading ? 'Opening image…' : 'Upload your image'}</span>
          <span className={styles.dropzoneHint}>JPG, PNG or WebP · up to 20 MB</span>
        </label>
      )}
      {status.error && (
        <p className={styles.error} role="alert">
          {status.error}
        </p>
      )}
    </div>
  )
}
