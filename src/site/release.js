// Android release metadata, injected by scripts/build-web.mjs from the signed
// APK it publishes at APK_URL. Values are public (size and checksum only).
import { APP_VERSION } from '@/config/env'

const env = import.meta.env

export const APK_URL = '/downloads/WishKaro.apk'
export const APK_VERSION = APP_VERSION
export const APK_SIZE_BYTES = Number(env.VITE_APK_SIZE_BYTES) || 0
export const APK_SHA256 = env.VITE_APK_SHA256 || ''
export const MIN_ANDROID = 'Android 8.0'

/** @param {number} bytes */
export const formatMegabytes = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`
