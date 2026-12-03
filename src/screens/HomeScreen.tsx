import { useState } from 'react'
import { AddMealSheet } from '../components/AddMealSheet'
import { BottomSheet } from '../components/BottomSheet'
import { FavoritesSheet } from '../components/favorites/FavoritesSheet'
import { CalorieLegend } from '../components/home/CalorieLegend'
import { MealOfferDialog } from '../components/day/MealOfferDialog'
import { GameSheet } from '../components/game/GameSheet'
import { HoursSheet } from '../components/hours/HoursSheet'
import { TraceScreen } from '../components/trace/TraceScreen'
import { TrainingSheet } from '../components/training/TrainingSheet'
import type { MenuTarget } from '../components/home/HomeMenu'
import { CalorieRing } from '../components/home/CalorieRing'
import { GeminiBanner } from '../components/home/GeminiBanner'
import { InstallBanner } from '../components/InstallBanner'
import { HomeActions } from '../components/home/HomeActions'
import { HomeHeader } from '../components/home/HomeHeader'
import { MacroBlock } from '../components/home/MacroBlock'
import { RecipesSheet } from '../components/recipes/RecipesSheet'
import { Rise } from '../components/Rise'
import { BarcodeScanner } from '../components/scanner/BarcodeScanner'
import { PreListButton } from '../components/shopping/PreListSheet'
import { SortButton } from '../components/shopping/SortButton'
import { personEntry } from '../hooks/useHomeData'
import { useMeals } from '../hooks/useMeals'
import { useNeedsPrompt } from '../hooks/useNeedsForm'
import { useShoppingList } from '../hooks/useShoppingList'
import { useToday } from '../hooks/useToday'
import { isAdmin } from '../config/admins'
import { accentStyle } from '../config/colors'
import { useLocalSettings } from '../lib/localSettings'
import type { MealItem } from '../lib/nutrition'
import type { Profile } from '../lib/profiles'
import { useAppStore } from '../store/appStore'
import { DayDetailScreen } from './DayDetailScreen'
import { HistoryScreen } from './HistoryScreen'
import { LoansScreen } from './LoansScreen'
import { NeedsScreen } from './NeedsScreen'
import { SettingsScreen } from './SettingsScreen'
import { ShoppingScreen } from './ShoppingScreen'
import { WatchScreen } from './WatchScreen'

interface Props {
  me: Profile
  people: Profile[]
}

export function HomeScreen({ me, people }: Props) {
  const today = useToday()
  const meals = useMeals(people.map((person) => person.uid), today)
  const hasKey = useLocalSettings((s) => s.geminiKey !== '')
  const shopping = useShoppingList()
  const [viewedUid, setViewedUid] = useState(me.uid)
  const [scanning, setScanning] = useState(false)
  const [favorites, setFavorites] = useState(false)
  const overlay = useAppStore((s) => s.overlay)
  const setOverlay = useAppStore((s) => s.setOverlay)
  const openAdd = useAppStore((s) => s.openAdd)
  const settingsOnTop = useAppStore((s) => s.settingsOnTop)
  const closeSettings = useAppStore((s) => s.closeSettings)
  useNeedsPrompt(me.uid, me.needsSet)

  const accent = accentStyle(me.colorB)
  const hiddenMenu = [...me.hiddenMenu, ...(isAdmin(me.uid) ? [] : ['trace'])].filter((item) => item !== 'settings') as MenuTarget[]
  const mine = personEntry(me, meals)
  const entries = people.map((person) => personEntry(person, meals))
  const partner = people.find((person) => person.uid !== me.uid) ?? null
  const viewed = entries.find((entry) => entry.profile.uid === viewedUid) ?? mine
  const next = entries[(entries.indexOf(viewed) + 1) % entries.length]

  const addItems = (items: MealItem[]) => {
    setScanning(false)
    setFavorites(false)
    openAdd()
    const { appendItems, setAddStep } = useAppStore.getState()
    appendItems(items)
    setAddStep('review')
  }

  return (
    <main className="safe-screen flex h-full flex-col px-5">
      <Rise index={0}>
        <HomeHeader dateKey={today} onOpen={setOverlay} accent={accent} hidden={hiddenMenu} />
        <InstallBanner />
        {!hasKey && <GeminiBanner onPress={() => setOverlay('settings')} />}
      </Rise>
      <Rise index={1} className="mt-5">
        <MacroBlock
          entry={viewed}
          onToggle={next && next !== viewed ? () => setViewedUid(next.profile.uid) : undefined}
        />
      </Rise>
      <Rise index={2} className="my-3 flex min-h-0 flex-1">
        <CalorieRing left={entries[0] ?? mine} right={entries[1] ?? null} onOrb={() => setOverlay('day')} />
      </Rise>
      <Rise index={3}>
        <CalorieLegend entries={entries} />
      </Rise>
      <Rise index={4} className="pt-4 pb-3">
        <HomeActions
          shoppingCount={shopping.items.length}
          onScan={() => setScanning(true)}
          onAdd={() => openAdd()}
          onFavorites={() => setFavorites(true)}
          onShopping={() => setOverlay('shopping')}
          accent={accent}
        />
      </Rise>
      <BottomSheet open={overlay === 'day'} title="Journée" onClose={() => setOverlay(null)}>
        <DayDetailScreen me={me} people={people} />
      </BottomSheet>
      <BottomSheet open={overlay === 'history'} title="Historique" onClose={() => setOverlay(null)}>
        <HistoryScreen me={me} people={people} />
      </BottomSheet>
      <BottomSheet
        open={overlay === 'shopping'}
        title="Liste de courses"
        onClose={() => setOverlay(null)}
      >
        <div className="mb-4 flex justify-start gap-2">
          <SortButton items={shopping.items} />
          <PreListButton me={me} current={shopping.items} />
        </div>
        <ShoppingScreen me={me} partner={partner} items={shopping.items} denied={shopping.denied} />
      </BottomSheet>
      <BottomSheet open={overlay === 'loans'} title="Prêts" onClose={() => setOverlay(null)}>
        <LoansScreen me={me} partner={partner} />
      </BottomSheet>
      <BottomSheet open={overlay === 'watch'} title="Films et séries à voir" onClose={() => setOverlay(null)}>
        <WatchScreen me={me} partner={partner} />
      </BottomSheet>
      <BottomSheet open={overlay === 'needs'} title="Mes besoins" onClose={() => setOverlay(null)}>
        <NeedsScreen me={me} />
      </BottomSheet>
      <GameSheet open={overlay === 'game'} onClose={() => setOverlay(null)} />
      <HoursSheet me={me} open={overlay === 'hours'} onClose={() => setOverlay(null)} />
      <TrainingSheet me={me} open={overlay === 'training'} onClose={() => setOverlay(null)} />
      {isAdmin(me.uid) && <TraceScreen open={overlay === 'trace'} onClose={() => setOverlay(null)} />}
      <RecipesSheet me={me} partner={partner} />
      <AddMealSheet me={me} progress={{ kcal: mine.day.totals.kcal, goal: mine.day.goals.kcal }} />
      <BottomSheet open={overlay === 'settings' || settingsOnTop} title="Paramètres" onClose={closeSettings}>
        <SettingsScreen me={me} people={people} />
      </BottomSheet>
      <MealOfferDialog uid={me.uid} />
      <BarcodeScanner open={scanning} onClose={() => setScanning(false)} onAdd={(item) => addItems([item])} />
      <FavoritesSheet open={favorites} uid={me.uid} onClose={() => setFavorites(false)} onAdd={addItems} />
    </main>
  )
}
