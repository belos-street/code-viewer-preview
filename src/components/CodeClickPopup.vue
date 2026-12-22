<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { CodeClickPayload } from '@belos-street/code-viewer'
import { extractWordAt } from '../utils/code-lines'
import { copyTextToClipboard } from '../utils/clipboard'

const props = defineProps<{
  modelValue: boolean
  payload: CodeClickPayload | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const copied = ref(false)

const word = computed(() => (props.payload ? extractWordAt(props.payload.content, props.payload.column) : ''))

const rangeText = computed(() => {
  if (!props.payload) return ''
  const matched = props.payload.matchedRange
  if (matched) {
    return `命中列高亮区间 [${matched.startColumn}, ${matched.endColumn})`
  }
  return `点击偏移 column=${props.payload.column}（未命中高亮区间）`
})

const popupStyle = computed(() => {
  if (!props.payload) return { left: '8px', top: '8px' }
  const left = Math.min(Math.max(8, props.payload.position.x + 12), Math.max(8, window.innerWidth - 320))
  const top = Math.min(Math.max(8, props.payload.position.y + 14), Math.max(8, window.innerHeight - 170))
  return { left: `${left}px`, top: `${top}px` }
})

watch([() => props.modelValue, () => props.payload], () => {
  copied.value = false
})

const closePopup = () => {
  emit('update:modelValue', false)
}

const copyPopupLine = async () => {
  if (!props.payload) return
  copied.value = await copyTextToClipboard(props.payload.content)
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closePopup()
}

const handleOutsidePointerDown = (event: Event) => {
  const target = event.target as HTMLElement | null
  if (!target || target.closest('.code-click-popup')) return
  closePopup()
}

const removeListeners = () => {
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('pointerdown', handleOutsidePointerDown)
}

watch(
  () => props.modelValue,
  (visible) => {
    removeListeners()
    if (visible) {
      window.addEventListener('keydown', handleKeydown)
      window.addEventListener('pointerdown', handleOutsidePointerDown)
    }
  },
  { immediate: true }
)

onBeforeUnmount(removeListeners)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="modelValue && payload"
      class="code-click-popup"
      :style="popupStyle"
      data-testid="code-click-popup"
      @click.stop
    >
      <div class="ccp-head">
        <strong>L{{ payload.lineNumber }} : {{ payload.column + 1 }}</strong>
        <button type="button" class="ccp-close" aria-label="关闭浮窗" @click="closePopup">×</button>
      </div>
      <div class="ccp-row">词：<code data-testid="ccp-word">{{ word || '(空白/标点)' }}</code></div>
      <div class="ccp-range">{{ rangeText }}</div>
      <div class="ccp-actions">
        <button type="button" class="cv-btn ccp-btn" @click="copyPopupLine">
          {{ copied ? '已复制该行' : '复制该行' }}
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.code-click-popup {
  position: fixed;
  z-index: 9999;
  width: 290px;
  padding: 10px 12px;
  border: 1px solid var(--cv-border-strong);
  border-radius: var(--cv-radius);
  background: var(--cv-surface);
  color: var(--cv-text);
  box-shadow: 0 8px 28px rgba(15, 23, 42, 0.18);
  font-size: 12px;
}

.ccp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.ccp-head strong {
  font-family: var(--cv-font-mono);
  color: var(--cv-brand);
}

.ccp-close {
  border: 0;
  background: transparent;
  color: var(--cv-text-secondary);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  padding: 0 4px;
}

.ccp-row code {
  font-family: var(--cv-font-mono);
  background: var(--cv-surface-muted);
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 600;
}

.ccp-range {
  margin-top: 4px;
  color: var(--cv-text-secondary);
  font-size: 11px;
}

.ccp-actions {
  margin-top: 8px;
  display: flex;
  justify-content: flex-end;
}

.ccp-btn {
  min-height: 26px;
  font-size: 12px;
  padding: 2px 8px;
}
</style>
