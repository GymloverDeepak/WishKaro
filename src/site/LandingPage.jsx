import {
  Clapperboard,
  Download,
  Film,
  Globe,
  Languages,
  Layers,
  MonitorPlay,
  Palette,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Timer,
  Type,
} from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { AppFooter } from '@/components/layout/AppFooter'
import buttonStyles from '@/components/ui/Button/Button.module.css'
import { BRAND } from '@/config/brand'
import { DURATION } from '@/config/editor'
import { EXPORT_DEFAULTS, OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'
import { ANDROID_VIDEO_FOLDER, ANIMATION_THEMES, STYLE_COUNT } from './facts'
import { APK_SHA256, APK_SIZE_BYTES, APK_URL, APK_VERSION, formatMegabytes, MIN_ANDROID } from './release'
import shotAnniversary from './assets/shot-anniversary.webp'
import shotChristmas from './assets/shot-christmas.webp'
import shotCongratulations from './assets/shot-congratulations.webp'
import shotDiwali from './assets/shot-diwali.webp'
import shotNewYear from './assets/shot-new-year.webp'
import uiDesktop from './assets/ui-desktop.webp'
import uiPhone from './assets/ui-phone.webp'
import styles from './LandingPage.module.css'

const WEB_APP_URL = '/app/'

const OCCASIONS = [
  'Birthday',
  'Marriage Anniversary',
  'Wedding',
  'New Year',
  'Christmas',
  'Diwali',
  'Holi',
  "Valentine's Day",
  'Friendship Day',
  'Congratulations',
  'Festival Wishes',
  'Love & Romantic',
  'Family Wishes',
  'Other Special Occasions',
]

// Real editor previews (1080 × 1920), captured from the app itself.
const SHOTS = [
  { src: shotDiwali, message: 'Happy Diwali', look: 'Golden Glitter · Gold Dust' },
  { src: shotAnniversary, message: 'Happy Anniversary', look: 'Romantic Hearts · Rose Hearts' },
  { src: shotNewYear, message: 'Happy New Year', look: 'Fireworks · Colorful Fireworks' },
  { src: shotCongratulations, message: 'Congratulations', look: 'Balloons · Letter Balloons' },
  { src: shotChristmas, message: 'Merry Christmas', look: 'Neon Lights · Neon Glow' },
]

const FEATURES = [
  {
    icon: Sparkles,
    title: `${ANIMATION_THEMES.length} animation themes, ${STYLE_COUNT} styles`,
    text: `${ANIMATION_THEMES.join(', ')}.`,
  },
  {
    icon: Type,
    title: 'Your words, your way',
    text: 'Write any wish, then adjust font, size, colour, glow, spacing and alignment.',
  },
  {
    icon: Languages,
    title: 'English and Hindi',
    text: 'Four fonts, three with Devanagari support, for wishes in Hindi or mixed text.',
  },
  {
    icon: Palette,
    title: 'Backgrounds',
    text: 'Pick a colour or use your own photo as the background.',
  },
  {
    icon: Timer,
    title: 'Timing control',
    text: `Video length from ${DURATION.min} to ${DURATION.max} seconds, with adjustable animation speed.`,
  },
  {
    icon: MonitorPlay,
    title: 'Live HD preview',
    text: `What you see is what you export: vertical ${OUTPUT_WIDTH} × ${OUTPUT_HEIGHT} at ${EXPORT_DEFAULTS.fps} FPS.`,
  },
]

const FORMATS = [
  {
    icon: Layers,
    title: 'Transparent WebM',
    specs: 'VP9 with alpha',
    text: 'No background – just the animation. Use it as an overlay in video editors that support transparent video.',
    note: 'Gallery apps, WhatsApp and VN on Android show the transparent areas as black. For VN, use Green Screen MP4.',
  },
  {
    icon: Film,
    title: 'Normal MP4',
    specs: 'H.264',
    text: 'A regular video with your chosen background. Plays everywhere: gallery, WhatsApp, Instagram.',
  },
  {
    icon: Clapperboard,
    title: 'Green Screen MP4',
    specs: 'H.264 on #00FF00',
    text: 'The animation on pure green. Remove the green with Chroma Key in VN or another video editor.',
    note: 'Green parts of the animation are tinted slightly so the key keeps them.',
  },
]

const INSTALL_STEPS = [
  'Tap Download APK on this page using your Android phone.',
  'Open the downloaded WishKaro.apk from the notification or your Downloads folder.',
  'If Android asks, allow your browser or file manager to install unknown apps (Settings → Install unknown apps).',
  'Tap Install, then Open. WishKaro appears in your app drawer.',
]

const linkButton = (variant) => [buttonStyles.button, buttonStyles[variant], buttonStyles.md, styles.cta].join(' ')

export function LandingPage() {
  const apkMeta = [`v${APK_VERSION}`, APK_SIZE_BYTES > 0 && formatMegabytes(APK_SIZE_BYTES), `${MIN_ANDROID}+`]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <a className={styles.brand} href="/" aria-label={`${BRAND.fullName} home`}>
            <BrandLogo size={36} />
            <span className={styles.brandText}>
              <span className={styles.brandName}>{BRAND.name}</span>
              <span className={styles.brandTagline}>{BRAND.tagline}</span>
            </span>
          </a>
          <nav className={styles.nav} aria-label="Sections">
            <a href="#features">Features</a>
            <a href="#formats">Formats</a>
            <a href="#install">Install</a>
          </nav>
        </div>
      </header>

      <main>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>{BRAND.fullName}</p>
            <h1 id="hero-title" className={styles.title}>
              Every Moment, <span className={styles.titleAccent}>Every Celebration</span>
            </h1>
            <p className={styles.lead}>
              Create beautiful animated wishes and celebration videos for birthdays, marriage anniversaries,
              weddings, New Year, Christmas, festivals, friendship, love and every special occasion.
            </p>
            <div className={styles.actions}>
              <a className={linkButton('gold')} href={APK_URL} download="WishKaro.apk" data-apk-download>
                <Download size={20} aria-hidden />
                Download APK
              </a>
              <a className={linkButton('secondary')} href={WEB_APP_URL}>
                <Globe size={20} aria-hidden />
                Use Web App
              </a>
            </div>
            <p className={styles.apkMeta}>
              <Smartphone size={16} aria-hidden /> Android app {apkMeta}
            </p>
          </div>

          <div className={styles.heroVisual} aria-hidden="true">
            <img className={`${styles.heroShot} ${styles.heroShotBack}`} src={shotNewYear} alt="" width="540" height="960" />
            <img className={`${styles.heroShot} ${styles.heroShotFront}`} src={shotDiwali} alt="" width="540" height="960" />
            <img className={`${styles.heroShot} ${styles.heroShotSide}`} src={shotAnniversary} alt="" width="540" height="960" />
          </div>
        </section>

        <section className={styles.section} aria-labelledby="occasions-title">
          <h2 id="occasions-title" className={styles.sectionTitle}>
            One app for every occasion
          </h2>
          <p className={styles.sectionLead}>
            Type your own wish in your own words, pick an animation and export a video ready to share.
          </p>
          <ul className={styles.chips}>
            {OCCASIONS.map((occasion) => (
              <li key={occasion} className={styles.chip}>
                {occasion}
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="gallery-title">
          <h2 id="gallery-title" className={styles.sectionTitle}>
            Made with WishKaro
          </h2>
          <p className={styles.sectionLead}>Real previews from the editor – no mock-ups.</p>
          <ul className={styles.gallery}>
            {SHOTS.map((shot) => (
              <li key={shot.message} className={styles.galleryItem}>
                <img
                  src={shot.src}
                  alt={`${shot.message} wish animated with ${shot.look}`}
                  width="540"
                  height="960"
                  loading="lazy"
                  decoding="async"
                />
                <span className={styles.galleryCaption}>{shot.look}</span>
              </li>
            ))}
          </ul>
        </section>

        <section id="features" className={styles.section} aria-labelledby="features-title">
          <h2 id="features-title" className={styles.sectionTitle}>
            Everything you need to make a wish shine
          </h2>
          <ul className={styles.features}>
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className={styles.feature}>
                <span className={styles.featureIcon}>
                  <Icon size={22} aria-hidden />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="formats" className={styles.section} aria-labelledby="formats-title">
          <h2 id="formats-title" className={styles.sectionTitle}>
            Three export formats
          </h2>
          <p className={styles.sectionLead}>
            Every format is a vertical {OUTPUT_WIDTH} × {OUTPUT_HEIGHT} video at {EXPORT_DEFAULTS.fps} FPS.
          </p>
          <ul className={styles.formats}>
            {FORMATS.map(({ icon: Icon, title, specs, text, note }) => (
              <li key={title} className={styles.format}>
                <div className={styles.formatHead}>
                  <span className={styles.featureIcon}>
                    <Icon size={22} aria-hidden />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p className={styles.formatSpecs}>{specs}</p>
                  </div>
                </div>
                <p>{text}</p>
                {note && <p className={styles.formatNote}>{note}</p>}
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="platforms-title">
          <h2 id="platforms-title" className={styles.sectionTitle}>
            Web or Android – the same editor
          </h2>
          <div className={styles.platforms}>
            <article className={styles.platform}>
              <img src={uiDesktop} alt="WishKaro web editor on a desktop browser" width="1280" height="800" loading="lazy" decoding="async" />
              <div className={styles.platformBody}>
                <h3>
                  <Globe size={20} aria-hidden /> Web App
                </h3>
                <p>
                  Nothing to install. Open it in a recent Chrome or Edge browser; the editor shows which formats your
                  browser can export, and finished videos download to your device.
                </p>
              </div>
            </article>
            <article className={styles.platform}>
              <img src={uiPhone} alt="WishKaro editor on an Android phone" width="520" height="1125" loading="lazy" decoding="async" />
              <div className={styles.platformBody}>
                <h3>
                  <Smartphone size={20} aria-hidden /> Android App
                </h3>
                <p>
                  Videos save straight to {ANDROID_VIDEO_FOLDER} on your phone, ready for your gallery, and you can share
                  them to other apps. Works on foldables too.
                </p>
              </div>
            </article>
          </div>
        </section>

        <section id="install" className={styles.section} aria-labelledby="install-title">
          <h2 id="install-title" className={styles.sectionTitle}>
            Install the Android app
          </h2>
          <p className={styles.sectionLead}>
            WishKaro is installed directly from this website ({MIN_ANDROID} or newer).
          </p>
          <ol className={styles.steps}>
            {INSTALL_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className={styles.verify}>
            <ShieldCheck size={20} aria-hidden />
            <div>
              <p>
                <strong>Updating:</strong> download the newer APK and install it over the old one – your app stays signed
                with the same key, so nothing is lost.
              </p>
              {APK_SHA256 && (
                <p className={styles.checksum}>
                  SHA-256 of WishKaro.apk v{APK_VERSION}: <code>{APK_SHA256}</code>
                </p>
              )}
            </div>
          </div>
        </section>
      </main>

      <AppFooter />
    </div>
  )
}
