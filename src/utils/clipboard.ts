/** 写入剪贴板并返回是否成功（非安全上下文或无权限时捕获异常返回 false） */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
