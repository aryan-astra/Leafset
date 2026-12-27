export const appPlatform = import.meta.env?.VITE_LEAFSET_APP as 'desktop' | 'android' | undefined
export const android = appPlatform === 'android'
export const hosted = android || import.meta.env?.VITE_LEAFSET_HOSTED === 'true'
export const localSetup = import.meta.env?.VITE_LEAFSET_REPOSITORY + '#run-the-prepared-copy'
