import { AppShell } from '@/components/layout/AppShell'
import { CanvasStage } from '@/components/stage/CanvasStage'
import styles from './HomePage.module.css'

export function HomePage() {
  return (
    <AppShell>
      <div className={styles.layout}>
        <section className={styles.intro}>
          <h1 className={styles.title}>
            Turn any message into <span className={styles.highlight}>fireworks</span>
          </h1>
          <p className={styles.lead}>
            Write your wish, watch it light up the sky, and share it as an HD video.
          </p>
        </section>
        <CanvasStage />
      </div>
    </AppShell>
  )
}
