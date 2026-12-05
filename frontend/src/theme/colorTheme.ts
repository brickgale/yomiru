export const COLOR_THEME_STORAGE_KEY = 'yomiru-color-theme'
export const DEFAULT_COLOR_PRESET_ID = 'teal'

/** Space-separated HSL channels as used by the existing CSS variables, e.g. "180 65% 28%". */
export type HslChannels = string

export interface ColorThemeTokens {
  primary: HslChannels
  primaryForeground: HslChannels
  accent: HslChannels
}

export interface ColorPreset {
  id: string
  label: string
  light: ColorThemeTokens
  dark: ColorThemeTokens
}

export interface StoredColorTheme {
  presetId: string
  light: ColorThemeTokens
  dark: ColorThemeTokens
}

export const COLOR_PRESETS: readonly ColorPreset[] = [
  {
    id: 'teal',
    label: 'Teal',
    light: {
      primary: '180 65% 28%',
      primaryForeground: '0 0% 100%',
      accent: '180 55% 50%',
    },
    dark: {
      primary: '180 55% 50%',
      primaryForeground: '20 14.3% 4.1%',
      accent: '180 70% 70%',
    },
  },
  {
    id: 'indigo',
    label: 'Indigo',
    light: {
      primary: '243 75% 35%',
      primaryForeground: '0 0% 100%',
      accent: '234 89% 64%',
    },
    dark: {
      primary: '239 84% 70%',
      primaryForeground: '20 14.3% 4.1%',
      accent: '234 89% 78%',
    },
  },
  {
    id: 'rose',
    label: 'Rose',
    light: {
      primary: '347 77% 36%',
      primaryForeground: '0 0% 100%',
      accent: '347 81% 60%',
    },
    dark: {
      primary: '347 77% 65%',
      primaryForeground: '20 14.3% 4.1%',
      accent: '347 90% 78%',
    },
  },
  {
    id: 'amber',
    label: 'Amber',
    light: {
      primary: '28 80% 32%',
      primaryForeground: '0 0% 100%',
      accent: '36 92% 50%',
    },
    dark: {
      primary: '36 92% 58%',
      primaryForeground: '20 14.3% 4.1%',
      accent: '40 95% 72%',
    },
  },
  {
    id: 'emerald',
    label: 'Emerald',
    light: {
      primary: '161 84% 22%',
      primaryForeground: '0 0% 100%',
      accent: '160 84% 39%',
    },
    dark: {
      primary: '158 64% 52%',
      primaryForeground: '20 14.3% 4.1%',
      accent: '150 80% 70%',
    },
  },
  {
    id: 'violet',
    label: 'Violet',
    light: {
      primary: '271 81% 36%',
      primaryForeground: '0 0% 100%',
      accent: '271 81% 62%',
    },
    dark: {
      primary: '271 81% 68%',
      primaryForeground: '20 14.3% 4.1%',
      accent: '280 85% 80%',
    },
  },
] as const

export const DEFAULT_COLOR_PRESET = COLOR_PRESETS[0]

export function getColorPreset(id: string | null | undefined): ColorPreset {
  return COLOR_PRESETS.find(preset => preset.id === id) ?? DEFAULT_COLOR_PRESET
}

export function isColorPresetId(id: string): boolean {
  return COLOR_PRESETS.some(preset => preset.id === id)
}

function parseHslChannels(channels: HslChannels): { h: number; s: number; l: number } {
  const match = channels.trim().match(/^(-?[\d.]+)\s+(-?[\d.]+)%\s+(-?[\d.]+)%$/)
  if (!match) {
    throw new Error(`Invalid HSL channels: ${channels}`)
  }
  return { h: Number(match[1]), s: Number(match[2]), l: Number(match[3]) }
}

export function hslChannelsToHex(channels: HslChannels): string {
  const { h, s, l } = parseHslChannels(channels)
  const sat = s / 100
  const lig = l / 100
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const color = lig - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/** Relative luminance (sRGB) of an HSL token, 0–1. */
export function hslRelativeLuminance(channels: HslChannels): number {
  const { h, s, l } = parseHslChannels(channels)
  const sat = s / 100
  const lig = l / 100
  const a = sat * Math.min(lig, 1 - lig)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    return lig - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
  }
  const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const r = toLinear(channel(0))
  const g = toLinear(channel(8))
  const b = toLinear(channel(4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: HslChannels, b: HslChannels): number {
  const l1 = hslRelativeLuminance(a)
  const l2 = hslRelativeLuminance(b)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

export function colorThemeStyleText(theme: Pick<StoredColorTheme, 'light' | 'dark'>): string {
  const decl = (tokens: ColorThemeTokens) =>
    `--primary:${tokens.primary};--primary-foreground:${tokens.primaryForeground};--brand-accent:${tokens.accent};--logo-accent:hsl(${tokens.accent});`
  return `:root{${decl(theme.light)}}.dark{${decl(theme.dark)}}`
}

export function toStoredColorTheme(preset: ColorPreset): StoredColorTheme {
  return {
    presetId: preset.id,
    light: { ...preset.light },
    dark: { ...preset.dark },
  }
}

export function readStoredColorTheme(
  storage: Pick<Storage, 'getItem'> | null | undefined = defaultStorage()
): StoredColorTheme | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(COLOR_THEME_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredColorTheme>
    if (!parsed || typeof parsed !== 'object' || typeof parsed.presetId !== 'string') {
      return null
    }
    const preset = getColorPreset(parsed.presetId)
    // Always rehydrate from the catalog so token tweaks ship to existing installs.
    return toStoredColorTheme(preset)
  } catch {
    return null
  }
}

export function resolveColorTheme(
  storage: Pick<Storage, 'getItem'> | null | undefined = defaultStorage()
): StoredColorTheme {
  return readStoredColorTheme(storage) ?? toStoredColorTheme(DEFAULT_COLOR_PRESET)
}

const STYLE_ID = 'yomiru-color-theme'

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function isDarkScheme(doc: Document = document): boolean {
  return doc.documentElement.classList.contains('dark')
}

function faviconMarkSvg(primaryHex: string, accentHex: string): string {
  // Marie's mark, on a rounded primary tile. Mask blacks/whites are left as cutouts.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${primaryHex}"/><defs><mask id="m"><rect x="0" y="0" width="512" height="512" fill="#fff"/><g transform="translate(0 -8)"><polygon points="124,174 230,212 230,262 124,226" fill="#000" stroke="#000" stroke-width="14" stroke-linejoin="round"/><polygon points="124,248 168,263 168,326 124,312" fill="#000" stroke="#000" stroke-width="14" stroke-linejoin="round"/><polygon points="188,270 230,284 230,350 188,335" fill="#000" stroke="#000" stroke-width="14" stroke-linejoin="round"/><g transform="translate(512 0) scale(-1 1)"><polygon points="124,174 230,212 230,262 124,226" fill="#000" stroke="#000" stroke-width="14" stroke-linejoin="round"/><polygon points="124,248 168,263 168,326 124,312" fill="#000" stroke="#000" stroke-width="14" stroke-linejoin="round"/><polygon points="188,270 230,284 230,350 188,335" fill="#000" stroke="#000" stroke-width="14" stroke-linejoin="round"/></g></g></mask></defs><g mask="url(#m)"><g transform="translate(0 -8)"><polygon points="104,146 248,198 248,382 104,334" fill="#fff" stroke="#fff" stroke-width="20" stroke-linejoin="round"/><g transform="translate(512 0) scale(-1 1)"><polygon points="104,146 248,198 248,382 104,334" fill="#fff" stroke="#fff" stroke-width="20" stroke-linejoin="round"/></g></g></g><g transform="translate(0 -8)"><path d="M352 158 L378 149 L378 168 L350 178Z" fill="${accentHex}" fill-opacity=".72"/><path d="M350 177 L378 167 V247 L364 236 L350 257Z" fill="${accentHex}"/></g></svg>`
}

export function buildThemedFaviconDataUrl(tokens: ColorThemeTokens): string {
  const svg = faviconMarkSvg(hslChannelsToHex(tokens.primary), hslChannelsToHex(tokens.accent))
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export interface ApplyColorThemeOptions {
  persist?: boolean
  document?: Document
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
}

/**
 * Apply a curated colour preset to CSS variables, theme-color, and the favicon.
 * Persists the selection in localStorage (same device-local pattern as useDark).
 */
export function applyColorTheme(
  presetId: string,
  options: ApplyColorThemeOptions = {}
): StoredColorTheme {
  const persist = options.persist ?? true
  const doc =
    options.document === undefined
      ? typeof document === 'undefined'
        ? undefined
        : document
      : options.document
  const storage = options.storage === undefined ? defaultStorage() : options.storage
  const stored = toStoredColorTheme(getColorPreset(presetId))

  if (storage && persist) {
    storage.setItem(COLOR_THEME_STORAGE_KEY, JSON.stringify(stored))
  }

  if (doc) {
    let style = doc.getElementById(STYLE_ID) as HTMLStyleElement | null
    if (!style) {
      style = doc.createElement('style')
      style.id = STYLE_ID
    }
    style.textContent = colorThemeStyleText(stored)
    doc.head.appendChild(style)

    updateDocumentChrome(doc, stored)
  }

  return stored
}

function assignTokens(el: HTMLElement, tokens: ColorThemeTokens) {
  // Inline properties beat the bundled :root defaults regardless of stylesheet order.
  el.style.setProperty('--primary', tokens.primary)
  el.style.setProperty('--primary-foreground', tokens.primaryForeground)
  el.style.setProperty('--brand-accent', tokens.accent)
  el.style.setProperty('--logo-accent', `hsl(${tokens.accent})`)
}

function updateDocumentChrome(doc: Document, stored: StoredColorTheme) {
  const tokens = isDarkScheme(doc) ? stored.dark : stored.light
  assignTokens(doc.documentElement, tokens)
  const themeColor = hslChannelsToHex(tokens.primary)
  let meta = doc.querySelector('meta[name="theme-color"]')
  if (!meta) {
    meta = doc.createElement('meta')
    meta.setAttribute('name', 'theme-color')
    doc.head.appendChild(meta)
  }
  meta.setAttribute('content', themeColor)

  const faviconHref = buildThemedFaviconDataUrl(tokens)
  const links = doc.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')
  if (links.length === 0) {
    const link = doc.createElement('link')
    link.rel = 'icon'
    link.type = 'image/svg+xml'
    link.href = faviconHref
    doc.head.appendChild(link)
  } else {
    links.forEach(link => {
      link.type = 'image/svg+xml'
      link.href = faviconHref
    })
  }
}

/** Refresh theme-color and favicon after the light/dark class changes. */
export function syncColorThemeChrome(
  options: Pick<ApplyColorThemeOptions, 'document' | 'storage'> = {}
) {
  const doc = options.document
  if (!doc) return
  const storage = options.storage === undefined ? defaultStorage() : options.storage
  updateDocumentChrome(doc, resolveColorTheme(storage))
}

export function watchColorScheme(
  options: Pick<ApplyColorThemeOptions, 'document' | 'storage'> = {}
): () => void {
  const doc = options.document
  if (!doc) return () => {}
  const target = doc.documentElement
  const observer = new MutationObserver(mutations => {
    if (mutations.some(mutation => mutation.attributeName === 'class')) {
      syncColorThemeChrome(options)
    }
  })
  observer.observe(target, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

export function loadAndApplyColorTheme(options: ApplyColorThemeOptions = {}): StoredColorTheme {
  const storage = options.storage === undefined ? defaultStorage() : options.storage
  const stored = resolveColorTheme(storage)
  return applyColorTheme(stored.presetId, { ...options, storage })
}
