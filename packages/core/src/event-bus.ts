import mitt, { type Emitter } from 'mitt'
import type { CodeLine, CodeViewerThemeValue, LanguageProps, Plugin } from './types'

export enum EventName {
  SCROLL = 'scroll',
  THEME_CHANGED = 'theme-changed',
  LANGUAGE_CHANGED = 'language-changed',
  PLUGIN_INSTALLED = 'plugin-installed',
  PLUGIN_UNINSTALLED = 'plugin-uninstalled'
}

export type EventPayloads = {
  [EventName.SCROLL]: { scrollTop: number; visibleLines: readonly CodeLine[] }
  [EventName.THEME_CHANGED]: CodeViewerThemeValue
  [EventName.LANGUAGE_CHANGED]: LanguageProps | undefined
  [EventName.PLUGIN_INSTALLED]: Plugin
  [EventName.PLUGIN_UNINSTALLED]: Plugin
}

export function createEventBus(): Emitter<EventPayloads> {
  return mitt<EventPayloads>()
}
