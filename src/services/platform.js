import { Capacitor } from '@capacitor/core'

/** 'web' | 'android' | 'ios' */
export const getPlatform = () => Capacitor.getPlatform()

/** True inside the Capacitor native shell (APK), false in a browser. */
export const isNativePlatform = () => Capacitor.isNativePlatform()
