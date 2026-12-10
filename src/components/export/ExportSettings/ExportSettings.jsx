import { CheckCircle2, Film, Layers, Loader2, XCircle } from 'lucide-react'
import { MP4_FORMAT, WEBM_ALPHA_FORMAT } from '@/export'
import { EXPORT_DEFAULTS, OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'
import styles from './ExportSettings.module.css'

const FORMAT_CARDS = [
  {
    format: MP4_FORMAT,
    icon: Film,
    title: 'Normal MP4',
    specs: ['H.264', `${OUTPUT_WIDTH} × ${OUTPUT_HEIGHT}`, `${EXPORT_DEFAULTS.fps} FPS`, 'Custom background'],
    note: 'Plays everywhere: gallery, WhatsApp, Instagram.',
  },
  {
    format: WEBM_ALPHA_FORMAT,
    icon: Layers,
    title: 'Transparent WebM',
    specs: ['VP9 + alpha', `${OUTPUT_WIDTH} × ${OUTPUT_HEIGHT}`, `${EXPORT_DEFAULTS.fps} FPS`, 'Transparent'],
    note: 'For overlaying in video editors.',
  },
]

const SUPPORT_LABEL = {
  checking: { icon: Loader2, text: 'Checking device…' },
  supported: { icon: CheckCircle2, text: 'Supported on this device' },
  unsupported: { icon: XCircle, text: 'Not supported on this device' },
}

/**
 * @param {{
 *   value: string,
 *   onChange: (formatId: string) => void,
 *   support: Record<string, 'checking' | 'supported' | 'unsupported'>,
 * }} props
 */
export function ExportSettings({ value, onChange, support }) {
  return (
    <fieldset className={styles.options}>
      <legend className="visually-hidden">Export format</legend>
      {FORMAT_CARDS.map(({ format, icon: Icon, title, specs, note }) => {
        const status = support[format.id] ?? 'checking'
        const { icon: StatusIcon, text } = SUPPORT_LABEL[status]
        return (
          <label key={format.id} className={styles.option}>
            <input
              type="radio"
              name="export-format"
              className={styles.input}
              checked={value === format.id}
              onChange={() => onChange(format.id)}
            />
            <span className={styles.card}>
              <span className={styles.head}>
                <span className={styles.icon}>
                  <Icon size={20} aria-hidden />
                </span>
                <span className={styles.title}>{title}</span>
                <span className={styles.radio} aria-hidden />
              </span>
              <span className={styles.specs}>
                {specs.map((spec) => (
                  <span key={spec} className={styles.spec}>
                    {spec}
                  </span>
                ))}
              </span>
              <span className={styles.note}>{note}</span>
              <span className={[styles.support, styles[status]].join(' ')}>
                <StatusIcon size={14} aria-hidden />
                {text}
              </span>
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}
