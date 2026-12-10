import styles from './SectionTabs.module.css'

/**
 * Compact section switcher for narrow screens, where only one editor panel
 * is shown at a time. Hidden by the page layout when all panels fit.
 *
 * @param {{
 *   sections: Array<{ id: string, label: string, icon: import('react').ComponentType<{ size?: number, 'aria-hidden'?: boolean }> }>,
 *   active: string,
 *   onChange: (id: string) => void,
 *   className?: string,
 * }} props
 */
export function SectionTabs({ sections, active, onChange, className }) {
  return (
    <nav className={[styles.tabs, className].filter(Boolean).join(' ')} aria-label="Editor sections">
      {sections.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={styles.tab}
          aria-pressed={id === active}
          aria-controls={`section-${id}`}
          onClick={() => onChange(id)}
        >
          <Icon size={18} aria-hidden />
          <span className={styles.label}>{label}</span>
        </button>
      ))}
    </nav>
  )
}
