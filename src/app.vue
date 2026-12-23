<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PlaygroundView from './views/playground-view.vue'
import ExamplesView from './views/examples-view.vue'
import DocsView from './views/docs-view.vue'
import ApiView from './views/api-view.vue'
import { createSiteI18n, provideSiteI18n, type SiteLocale } from './i18n'
import { parseSiteQuery, serializeSiteQuery } from './scenarios/registry'
import type { SiteUrlState, SiteView } from './scenarios/types'
import { copyTextToClipboard } from './utils/clipboard'

const DARK_STORAGE_KEY = 'cv-site-dark'
const LOCALE_STORAGE_KEY = 'cv-site-locale'

const readInitialDark = (): boolean => {
  try {
    const saved = localStorage.getItem(DARK_STORAGE_KEY)
    if (saved === '1') return true
    if (saved === '0') return false
  } catch {
    // localStorage 不可用时使用默认浅色
  }
  return false
}

const readInitialLocale = (): SiteLocale => {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY)
    if (saved === 'en' || saved === 'zh') return saved
  } catch {
    // 忽略存储异常
  }
  return 'zh'
}

const dark = ref(readInitialDark())
const i18n = createSiteI18n(readInitialLocale())
provideSiteI18n(i18n)

const applyDark = (isDark: boolean) => {
  document.documentElement.classList.toggle('dark', isDark)
  try {
    localStorage.setItem(DARK_STORAGE_KEY, isDark ? '1' : '0')
  } catch {
    // 忽略写入失败
  }
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  meta.content = isDark ? '#0d1117' : '#f6f8fb'
}

watch(dark, applyDark, { immediate: true })

watch(
  i18n.locale,
  (nextLocale) => {
    document.documentElement.lang = nextLocale === 'en' ? 'en' : 'zh-CN'
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale)
    } catch {
      // 忽略写入失败
    }
  },
  { immediate: true }
)

const urlState = ref<SiteUrlState>(parseSiteQuery(window.location.search))
const shareCopied = ref(false)

const navItems: Array<{ view: SiteView; key: 'navPlayground' | 'navExamples' | 'navDocs' | 'navApi' }> = [
  { view: 'playground', key: 'navPlayground' },
  { view: 'examples', key: 'navExamples' },
  { view: 'docs', key: 'navDocs' },
  { view: 'api', key: 'navApi' }
]

const currentView = computed(() => urlState.value.view)

const buildLocationUrl = (state: SiteUrlState): string => {
  return `${window.location.pathname}${serializeSiteQuery(state)}`
}

const navigate = (view: SiteView) => {
  if (currentView.value === view) return
  const nextState: SiteUrlState = { ...urlState.value, view }
  urlState.value = nextState
  window.history.pushState({}, '', buildLocationUrl(nextState))
  window.scrollTo({ top: 0, behavior: 'auto' })
}

const syncQuery = (patch: Partial<SiteUrlState>) => {
  const nextState: SiteUrlState = { ...urlState.value, ...patch, view: currentView.value }
  urlState.value = nextState
  window.history.replaceState({}, '', buildLocationUrl(nextState))
}

const handleLocationChange = () => {
  urlState.value = parseSiteQuery(window.location.search)
}

const toggleDark = () => {
  dark.value = !dark.value
}

const toggleLocale = () => {
  i18n.locale.value = i18n.locale.value === 'zh' ? 'en' : 'zh'
}

const copyShareUrl = async () => {
  const shareUrl = `${window.location.origin}${buildLocationUrl({ ...urlState.value, view: 'playground' })}`
  const ok = await copyTextToClipboard(shareUrl)
  shareCopied.value = ok
  if (ok) {
    setTimeout(() => {
      shareCopied.value = false
    }, 1800)
  }
}

onMounted(() => {
  window.addEventListener('popstate', handleLocationChange)
  window.addEventListener('hashchange', handleLocationChange)
})

onBeforeUnmount(() => {
  window.removeEventListener('popstate', handleLocationChange)
  window.removeEventListener('hashchange', handleLocationChange)
})
</script>

<template>
  <div class="site-shell">
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" href="#" aria-label="code-viewer 首页" @click.prevent="navigate('playground')">
          <span class="brand-mark" aria-hidden="true">&lt;/&gt;</span>
          <span class="brand-name">code-viewer</span>
          <span class="brand-badge">Core + Vue 3</span>
        </a>

        <nav class="main-nav" aria-label="主导航">
          <button
            v-for="item in navItems"
            :key="item.view"
            type="button"
            class="nav-tab"
            :class="{ active: currentView === item.view }"
            :aria-current="currentView === item.view ? 'page' : undefined"
            :data-nav="item.view"
            @click="navigate(item.view)"
          >
            {{ i18n.t(item.key) }}
          </button>
        </nav>

        <div class="header-actions">
          <a
            class="cv-btn github-link"
            href="https://github.com/belos-street/code-viewer-preview"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub 仓库"
          >
            GitHub ↗
          </a>
          <button
            type="button"
            class="cv-btn"
            data-testid="toggle-dark"
            :aria-pressed="dark"
            @click="toggleDark"
          >
            {{ dark ? i18n.t('siteLight') : i18n.t('siteDark') }}
          </button>
          <button type="button" class="cv-btn locale-btn" aria-label="切换中英文" @click="toggleLocale">
            {{ i18n.locale.value === 'zh' ? 'EN' : '中' }}
          </button>
        </div>
      </div>
    </header>

    <main class="site-main">
      <PlaygroundView
        v-if="currentView === 'playground'"
        :initial-state="urlState"
        :site-dark="dark"
        :share-copied="shareCopied"
        @sync-query="syncQuery"
        @copy-share="copyShareUrl"
      />
      <ExamplesView v-else-if="currentView === 'examples'" :site-dark="dark" />
      <DocsView v-else-if="currentView === 'docs'" />
      <ApiView v-else />
    </main>

    <footer class="site-footer">
      <span>@belos-street/code-viewer · {{ i18n.t('footerText') }}</span>
    </footer>
  </div>
</template>

<style scoped>
.site-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--cv-bg);
  color: var(--cv-text);
}

.site-header {
  position: sticky;
  top: 0;
  z-index: 20;
  border-bottom: 1px solid var(--cv-border);
  background: var(--cv-header-bg);
  backdrop-filter: blur(8px);
}

.header-inner {
  max-width: 1440px;
  margin: 0 auto;
  min-height: 56px;
  padding: 8px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 18px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--cv-text);
  text-decoration: none;
}

.brand:hover {
  text-decoration: none;
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 28px;
  border-radius: 7px;
  background: var(--cv-brand);
  color: #ffffff;
  font-family: var(--cv-font-mono);
  font-size: 12px;
  font-weight: 700;
}

.brand-name {
  font-family: var(--cv-font-mono);
  font-weight: 700;
  font-size: 15px;
}

.brand-badge {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--cv-brand-soft);
  color: var(--cv-brand);
  font-weight: 600;
}

.main-nav {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.nav-tab {
  padding: 6px 12px;
  border: 0;
  border-radius: var(--cv-radius-sm);
  background: transparent;
  color: var(--cv-text-secondary);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.nav-tab:hover {
  color: var(--cv-text);
  background: var(--cv-surface-muted);
}

.nav-tab.active {
  color: var(--cv-brand);
  background: var(--cv-brand-soft);
  font-weight: 600;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.github-link {
  text-decoration: none;
}

.locale-btn {
  min-width: 44px;
}

.site-main {
  flex: 1;
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  padding: 18px 20px 32px;
}

.site-footer {
  border-top: 1px solid var(--cv-border);
  padding: 16px 20px;
  text-align: center;
  font-size: 12px;
  color: var(--cv-text-secondary);
  background: var(--cv-surface);
}

@media (max-width: 767px) {
  .header-inner {
    padding: 8px 12px;
    justify-content: center;
  }
  .brand {
    width: 100%;
    justify-content: center;
  }
  .site-main {
    padding: 12px 12px 24px;
  }
  .github-link {
    display: none;
  }
}
</style>
