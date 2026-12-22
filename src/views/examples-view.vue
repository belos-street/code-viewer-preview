<script setup lang="ts">
import { ref, type Component } from 'vue'
import { scenarioTags, scenarios } from '../scenarios/registry'
import { useSiteI18n } from '../i18n'
import BasicsScenarioCard from './examples/basics-scenario-card.vue'
import SearchScenarioCard from './examples/search-scenario-card.vue'
import DefectsScenarioCard from './examples/defects-scenario-card.vue'
import LargeFileScenarioCard from './examples/large-file-scenario-card.vue'
import CustomPluginScenarioCard from './examples/custom-plugin-scenario-card.vue'

defineProps<{
  siteDark: boolean
}>()

const { t } = useSiteI18n()
const activeTag = ref('')

const cardComponentMap: Record<string, Component> = {
  basics: BasicsScenarioCard,
  search: SearchScenarioCard,
  defects: DefectsScenarioCard,
  'large-file': LargeFileScenarioCard,
  'custom-plugin': CustomPluginScenarioCard
}

const cardEntries = scenarios
  .map((scenario) => ({
    id: scenario.id,
    tags: scenario.tags,
    component: cardComponentMap[scenario.id]
  }))
  .filter((entry): entry is { id: string; tags: string[]; component: Component } => Boolean(entry.component))

const isCardVisible = (entry: { tags: string[] }): boolean =>
  activeTag.value === '' || entry.tags.includes(activeTag.value)
</script>

<template>
  <div class="examples-view">
    <div class="examples-toolbar cv-card">
      <h1 class="examples-title">主题场景</h1>
      <div class="tag-filters" role="group" aria-label="按标签筛选场景">
        <button
          type="button"
          class="cv-btn"
          :class="{ 'cv-btn-active': activeTag === '' }"
          :aria-pressed="activeTag === ''"
          @click="activeTag = ''"
        >
          {{ t('tagFilterAll') }}
        </button>
        <button
          v-for="tag in scenarioTags"
          :key="tag"
          type="button"
          class="cv-btn"
          :class="{ 'cv-btn-active': activeTag === tag }"
          :aria-pressed="activeTag === tag"
          @click="activeTag = tag"
        >
          {{ tag }}
        </button>
      </div>
    </div>

    <component
      :is="entry.component"
      v-for="entry in cardEntries"
      v-show="isCardVisible(entry)"
      :key="entry.id"
      :site-dark="siteDark"
    />
  </div>
</template>

<style scoped>
.examples-view {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.examples-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
}

.examples-title {
  font-size: 18px;
  font-weight: 700;
}

.tag-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
</style>
