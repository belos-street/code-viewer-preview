import type { CodeClickPayload, CodeLine, LineViewModel } from '@belos-street/code-viewer-core'

const getClickColumn = (lineContentEl: HTMLElement, lineText: string, clientX: number, clientY: number): number => {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
  }

  let container: Node | null = null
  let offset = 0

  const rangeFromPoint = doc.caretRangeFromPoint?.(clientX, clientY)
  if (rangeFromPoint) {
    container = rangeFromPoint.startContainer
    offset = rangeFromPoint.startOffset
  } else {
    const position = doc.caretPositionFromPoint?.(clientX, clientY)
    if (position) {
      container = position.offsetNode
      offset = position.offset
    }
  }

  if (!container || (container !== lineContentEl && !lineContentEl.contains(container))) {
    return lineText.length
  }

  try {
    const range = document.createRange()
    range.selectNodeContents(lineContentEl)
    range.setEnd(container, offset)
    const length = range.toString().length
    return Math.max(0, Math.min(length, lineText.length))
  } catch {
    return lineText.length
  }
}

export function createCodeClickPayload(
  line: CodeLine,
  viewModel: LineViewModel | undefined,
  lineContentEl: HTMLElement,
  event: { clientX: number; clientY: number }
): CodeClickPayload {
  const column = getClickColumn(lineContentEl, line.content, event.clientX, event.clientY)
  const highlights = viewModel?.columnHighlights ?? line.meta?.columnHighlights
  const matched = highlights?.find((item) => column >= item.startColumn && column < item.endColumn)

  const payload: CodeClickPayload = {
    lineId: line.id,
    lineNumber: line.index,
    column,
    content: line.content,
    position: { x: event.clientX, y: event.clientY }
  }
  if (matched) {
    payload.matchedRange = { startColumn: matched.startColumn, endColumn: matched.endColumn }
  }
  if (line.meta) {
    payload.meta = line.meta
  }
  return payload
}
