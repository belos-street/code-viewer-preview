import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import SearchBar from '../search-bar.vue'
import { createSiteI18n, provideSiteI18n, type SiteLocale } from '../../i18n'

const CHINESE_PATTERN = /[\u4e00-\u9fff]/

const mountSearchBar = (locale: SiteLocale) => {
  const Host = defineComponent({
    setup() {
      provideSiteI18n(createSiteI18n(locale))
      return () =>
        h(SearchBar, {
          keyword: '',
          resultCount: 0,
          activeIndex: -1
        })
    }
  })
  return mount(Host)
}

describe('SearchBar i18n', () => {
  it('英文 locale 下可见文本与 aria-label / title 不残留中文', () => {
    const wrapper = mountSearchBar('en')
    expect(wrapper.text()).not.toMatch(CHINESE_PATTERN)
    expect(wrapper.text()).toContain('Regex')
    expect(wrapper.text()).toContain('Search')

    const attributes = wrapper
      .findAll('[aria-label], [title]')
      .flatMap((el) => [el.attributes('aria-label'), el.attributes('title')])
      .filter((value): value is string => Boolean(value))
    expect(attributes.length).toBeGreaterThan(0)
    for (const value of attributes) {
      expect(value).not.toMatch(CHINESE_PATTERN)
    }
  })

  it('中文 locale 保留中文标签', () => {
    const wrapper = mountSearchBar('zh')
    expect(wrapper.text()).toContain('搜索')
    expect(wrapper.text()).toContain('正则')
    expect(wrapper.find('[role="search"]').attributes('aria-label')).toBe('代码搜索')
  })
})
