import { defineConfig, presetUno } from 'unocss'

export default defineConfig({
  presets: [presetUno()],
  shortcuts: {
    'site-card': 'rounded-[var(--cv-radius)] border border-[var(--cv-border)] bg-[var(--cv-surface)]',
    'site-muted-text': 'text-[var(--cv-text-secondary)]',
    'site-badge':
      'inline-flex items-center rounded-full border border-[var(--cv-border)] bg-[var(--cv-surface-muted)] px-2 py-0.5 text-xs text-[var(--cv-text-secondary)]'
  }
})
