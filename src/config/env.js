// Single access point for build-time environment variables.
// Values are inlined by Vite at build time, so nothing here may be secret.

const env = import.meta.env

export const APP_NAME = env.VITE_APP_NAME || 'FireText – Celebration Maker'
export const PUBLIC_SITE_URL = env.VITE_PUBLIC_SITE_URL || ''
export const IS_DEV = env.DEV
export const IS_PROD = env.PROD
