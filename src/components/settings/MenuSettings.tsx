import { isAdmin } from '../../config/admins'
import { saveSettings, type Profile } from '../../lib/profiles'
import { MENU_ITEMS } from '../home/HomeMenu'
import { SettingsGroup } from './SettingsGroup'

export function MenuSettings({ me }: { me: Profile }) {
  const items = MENU_ITEMS.filter((item) => item.target !== 'settings' && (item.target !== 'trace' || isAdmin(me.uid)))
  const toggle = (target: string) => {
    const hidden = me.hiddenMenu.includes(target) ? me.hiddenMenu.filter((item) => item !== target) : [...me.hiddenMenu, target]
    saveSettings(me.uid, { hiddenMenu: hidden })
  }

  return (
    <SettingsGroup title="Boutons du menu" footer="Désactive les boutons qui ne t’intéressent pas. Paramètres reste toujours visible.">
      {items.map(({ target, label, Icon }) => {
        const shown = !me.hiddenMenu.includes(target)
        return (
          <button
            key={target}
            type="button"
            role="switch"
            aria-checked={shown}
            onClick={() => toggle(target)}
            className="flex min-h-13 w-full items-center gap-3 px-4 py-2 text-left"
          >
            <span className={shown ? 'text-accent' : 'text-text-2'}>
              <Icon size={20} />
            </span>
            <span className={`flex-1 text-[17px] ${shown ? '' : 'text-text-2'}`}>{label}</span>
            <span className={`h-6 w-10 shrink-0 rounded-full p-0.5 transition-colors ${shown ? 'bg-accent' : 'bg-white/15'}`}>
              <span className={`block size-5 rounded-full bg-white transition-transform ${shown ? 'translate-x-4' : ''}`} />
            </span>
          </button>
        )
      })}
    </SettingsGroup>
  )
}
