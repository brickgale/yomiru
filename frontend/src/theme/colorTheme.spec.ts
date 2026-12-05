import { afterEach, describe, expect, it } from 'vitest'
import {
  COLOR_PRESETS,
  COLOR_THEME_STORAGE_KEY,
  DEFAULT_COLOR_PRESET_ID,
  applyColorTheme,
  contrastRatio,
  getColorPreset,
  hslChannelsToHex,
  loadAndApplyColorTheme,
  readStoredColorTheme,
  resolveColorTheme,
} from './colorTheme'

class MemoryStorage implements Storage {
  private data = new Map<string, string>()
  get length() {
    return this.data.size
  }
  clear() {
    this.data.clear()
  }
  getItem(key: string) {
    return this.data.has(key) ? this.data.get(key)! : null
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.data.delete(key)
  }
  setItem(key: string, value: string) {
    this.data.set(key, value)
  }
}

function createDoc() {
  document.documentElement.className = ''
  document.head.innerHTML = `
    <meta name="theme-color" content="#197676" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  `
  document.body.innerHTML = ''
  return document
}

afterEach(() => {
  document.documentElement.className = ''
  document.documentElement.removeAttribute('style')
  document.getElementById('yomiru-color-theme')?.remove()
})

describe('color presets', () => {
  it('keeps teal as the default and matches the existing primary tokens', () => {
    const teal = getColorPreset(DEFAULT_COLOR_PRESET_ID)
    expect(teal.id).toBe('teal')
    expect(teal.light.primary).toBe('180 65% 28%')
    expect(teal.dark.primary).toBe('180 55% 50%')
    expect(hslChannelsToHex(teal.light.primary)).toBe('#197676')
  })

  it('falls back to teal for an unknown preset id', () => {
    expect(getColorPreset('not-a-theme').id).toBe('teal')
  })

  it('gives primary and primary-foreground at least WCAG AA contrast', () => {
    for (const preset of COLOR_PRESETS) {
      for (const [mode, tokens] of [
        ['light', preset.light],
        ['dark', preset.dark],
      ] as const) {
        const ratio = contrastRatio(tokens.primary, tokens.primaryForeground)
        expect(ratio, `${preset.id} ${mode}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
})

describe('applyColorTheme', () => {
  it('persists the preset and applies CSS variables, theme-color, and favicon', () => {
    const storage = new MemoryStorage()
    const doc = createDoc()

    const stored = applyColorTheme('rose', { persist: true, document: doc, storage })

    expect(stored.presetId).toBe('rose')
    expect(JSON.parse(storage.getItem(COLOR_THEME_STORAGE_KEY)!).presetId).toBe('rose')

    const style = doc.getElementById('yomiru-color-theme')
    expect(style?.textContent).toContain(stored.light.primary)
    expect(style?.textContent).toContain('--brand-accent:')
    expect(style?.textContent).toContain('--logo-primary:hsl(')
    expect(style?.textContent).not.toContain('--logo-accent')
    expect(doc.documentElement.style.getPropertyValue('--primary')).toBe(stored.light.primary)
    expect(doc.documentElement.style.getPropertyValue('--brand-accent')).toBe(stored.light.accent)
    expect(doc.documentElement.style.getPropertyValue('--logo-primary')).toBe(
      `hsl(${stored.light.primary})`
    )
    expect(doc.head.lastElementChild).toBe(style)

    const meta = doc.querySelector('meta[name="theme-color"]')
    expect(meta?.getAttribute('content')).toBe(hslChannelsToHex(stored.light.primary))

    const icon = doc.querySelector<HTMLLinkElement>('link[rel="icon"]')
    expect(icon?.href).toMatch(/^data:image\/svg\+xml/)
    expect(decodeURIComponent(icon!.href)).toContain(hslChannelsToHex(stored.light.primary))
  })

  it('uses dark-mode tokens for theme-color when the dark class is present', () => {
    const storage = new MemoryStorage()
    const doc = createDoc()
    doc.documentElement.classList.add('dark')

    const stored = applyColorTheme('indigo', { document: doc, storage })
    const meta = doc.querySelector('meta[name="theme-color"]')
    expect(meta?.getAttribute('content')).toBe(hslChannelsToHex(stored.dark.primary))
  })

  it('can apply without writing storage', () => {
    const storage = new MemoryStorage()
    applyColorTheme('amber', { persist: false, storage })
    expect(storage.getItem(COLOR_THEME_STORAGE_KEY)).toBeNull()
  })
})

describe('loadAndApplyColorTheme', () => {
  it('restores a previously saved preset', () => {
    const storage = new MemoryStorage()
    applyColorTheme('emerald', { persist: true, storage })

    const doc = createDoc()
    const loaded = loadAndApplyColorTheme({ document: doc, storage })

    expect(loaded.presetId).toBe('emerald')
    expect(doc.getElementById('yomiru-color-theme')?.textContent).toContain(loaded.light.primary)
  })

  it('defaults to teal when storage is empty or invalid', () => {
    const storage = new MemoryStorage()
    expect(resolveColorTheme(storage).presetId).toBe('teal')

    storage.setItem(COLOR_THEME_STORAGE_KEY, '{not json')
    expect(readStoredColorTheme(storage)).toBeNull()
    expect(loadAndApplyColorTheme({ storage, persist: false }).presetId).toBe('teal')
  })
  it('uses the global document when no document option is passed', () => {
    applyColorTheme('rose')
    expect(document.documentElement.style.getPropertyValue('--primary')).toBe(
      getColorPreset('rose').light.primary
    )
    expect(localStorage.getItem(COLOR_THEME_STORAGE_KEY)).toContain('"presetId":"rose"')
  })
})
