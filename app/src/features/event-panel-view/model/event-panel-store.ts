import { create } from 'zustand'
import { browserPreferenceStorage } from '@shared/preferences/preferences'
import { readPanelPreferences, writePanelPreferences, type PanelPreferences } from './panel-preferences'

interface EventPanelState extends PanelPreferences {
  setDefaultExpanded: (defaultExpanded: boolean) => void
}

export const useEventPanelStore = create<EventPanelState>((set, get) => {
  const update = (next: Partial<PanelPreferences>) => {
    writePanelPreferences(browserPreferenceStorage(), { ...get(), ...next })
    set(next)
  }

  return {
    ...readPanelPreferences(browserPreferenceStorage()),

    setDefaultExpanded: (defaultExpanded) => update({ defaultExpanded }),
  }
})
