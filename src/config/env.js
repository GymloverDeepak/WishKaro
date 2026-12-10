// Single access point for build-time environment variables.
// Values are inlined by Vite at build time, so nothing here may be secret.

const env = import.meta.env

export const APP_NAME = env.VITE_APP_NAME || 'WishKaro'
export const PUBLIC_SITE_URL = env.VITE_PUBLIC_SITE_URL || ''
// Injected from package.json by vite.config.js.
export const APP_VERSION = env.VITE_APP_VERSION || '0.0.0'
export const IS_DEV = env.DEV
export const IS_PROD = env.PROD
