import { useEffect, type ComponentType, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { Overlay } from '../../store/appStore'
import { ChefHatIcon } from '../icons/ChefHatIcon'
import { ClockIcon } from '../icons/ClockIcon'
import { DumbbellIcon } from '../icons/DumbbellIcon'
import { FilmIcon } from '../icons/FilmIcon'
import { GearIcon } from '../icons/GearIcon'
import { HandshakeIcon } from '../icons/HandshakeIcon'
import { MaskIcon } from '../icons/MaskIcon'
import { PencilIcon } from '../icons/PencilIcon'
import { StatsIcon } from '../icons/StatsIcon'
import { TargetIcon } from '../icons/TargetIcon'

export type MenuTarget = Extract<Overlay, 'loans' | 'recipes' | 'watch' | 'game' | 'hours' | 'trace' | 'training' | 'history' | 'needs' | 'settings'>

export interface MenuItem {
  target: MenuTarget
  label: string
  Icon: ComponentType<{ size?: number }>
}

export const MENU_ITEMS: MenuItem[] = [
  { target: 'loans', label: 'Prêts', Icon: HandshakeIcon },
  { target: 'recipes', label: 'Recettes', Icon: ChefHatIcon },
  { target: 'watch', label: 'Films et séries', Icon: FilmIcon },
  { target: 'game', label: 'Jeu de l’imposteur', Icon: MaskIcon },
  { target: 'training', label: 'Training', Icon: DumbbellIcon },
  { target: 'hours', label: 'Horaires', Icon: ClockIcon },
  { target: 'trace', label: 'Calque de dessin', Icon: PencilIcon },
  { target: 'history', label: 'Statistiques', Icon: StatsIcon },
  { target: 'needs', label: 'Mes besoins', Icon: TargetIcon },
  { target: 'settings', label: 'Paramètres', Icon: GearIcon },
]

const FIRST = 34
const STEP = 58
const MIN_STEP = 44
const BRANCH = 22
const TAIL = 30
const SLIDE = { type: 'spring', stiffness: 420, damping: 34 } as const
const HUB = 'grid size-11 shrink-0 place-items-center rounded-full bg-accent text-black shadow-accent'

const LINE = 'absolute left-0 h-[2px] w-full rounded-full bg-current'
const FLAT = { y: 0, rotate: 0 }

function MenuLines({ cross }: { cross: boolean }) {
  return (
    <span className="relative block h-3.5 w-[18px]">
      <motion.span className={`${LINE} top-0`} initial={FLAT} animate={cross ? { y: 6, rotate: 45 } : FLAT} exit={FLAT} />
      <motion.span
        className={`${LINE} top-[6px]`}
        initial={{ opacity: 1, scaleX: 1 }}
        animate={cross ? { opacity: 0, scaleX: 0.2 } : { opacity: 1, scaleX: 1 }}
        exit={{ opacity: 1, scaleX: 1 }}
      />
      <motion.span className={`${LINE} top-[12px]`} initial={FLAT} animate={cross ? { y: -6, rotate: -45 } : FLAT} exit={FLAT} />
    </span>
  )
}

export function MenuButton({ open, onOpen, style }: { open: boolean; onOpen: (anchor: DOMRect) => void; style: CSSProperties }) {
  return (
    <button
      type="button"
      aria-label="Ouvrir le menu"
      aria-expanded={open}
      onClick={(event) => onOpen(event.currentTarget.getBoundingClientRect())}
      className={`press ${HUB}`}
      style={style}
    >
      <MenuLines cross={false} />
    </button>
  )
}

interface MenuProps {
  anchor: DOMRect | null
  hidden: MenuTarget[]
  onClose: () => void
  onSelect: (target: MenuTarget) => void
  style: CSSProperties
}

export function MenuPanel({ anchor, hidden, onClose, onSelect, style }: MenuProps) {
  const reduce = useReducedMotion() === true
  const open = anchor !== null
  const items = MENU_ITEMS.filter((item) => !hidden.includes(item.target))

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {anchor && (
        <div className="fixed inset-0 z-30" style={style}>
          <button type="button" aria-label="Fermer le menu" onClick={onClose} className="absolute inset-0 cursor-default" />
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-[min(100vw,460px)] bg-[linear-gradient(to_left,rgba(0,0,0,0.88),rgba(0,0,0,0.76)_50%,rgba(0,0,0,0.42)_78%,transparent)] backdrop-blur-[3px] [mask-image:linear-gradient(to_left,#000_62%,transparent)]"
            initial={{ opacity: 0, x: reduce ? 0 : 60 }}
            animate={{ opacity: 1, x: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
            exit={{ opacity: 0, x: reduce ? 0 : 60, transition: { duration: 0.26, delay: 0.1 } }}
          />
          <nav aria-label="Menu">
            <Rail anchor={anchor} reduce={reduce} items={items} />
            {items.map((item, index) => (
              <motion.div
                key={item.target}
                className="absolute flex -translate-y-1/2 items-center"
                style={{ right: railRight(anchor) + BRANCH - 4, top: itemTop(anchor, index, items.length) }}
                initial={{ x: reduce ? 0 : '110vw', opacity: 0 }}
                animate={{ x: 0, opacity: 1, transition: { ...SLIDE, delay: 0.08 + index * 0.06 } }}
                exit={{ x: reduce ? 0 : '110vw', opacity: 0, transition: { duration: 0.22, delay: (items.length - 1 - index) * 0.03 } }}
              >
                <button
                  type="button"
                  autoFocus={index === 0}
                  onClick={() => onSelect(item.target)}
                  className="press flex items-center gap-2.5 rounded-full px-3 py-2 text-[24px] leading-none font-semibold tracking-[-0.01em] whitespace-nowrap text-accent [text-shadow:0_0_18px_color-mix(in_srgb,var(--color-accent)_45%,transparent)] outline-none focus-visible:bg-white/10"
                >
                  <span className="text-accent/75 drop-shadow-[0_0_6px_color-mix(in_srgb,var(--color-accent)_45%,transparent)]">
                    <item.Icon size={21} />
                  </span>
                  {item.label}
                </button>
              </motion.div>
            ))}
          </nav>
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={onClose}
            className={`absolute ${HUB}`}
            style={{ left: anchor.left, top: anchor.top }}
          >
            <MenuLines cross />
          </button>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

const railRight = (rect: DOMRect) => window.innerWidth - (rect.left + rect.width / 2)
const stepFor = (rect: DOMRect, count: number) =>
  Math.max(MIN_STEP, Math.min(STEP, (window.innerHeight - rect.bottom - FIRST - TAIL - 24) / Math.max(1, count - 1)))
const itemTop = (rect: DOMRect, index: number, count: number) => rect.bottom + FIRST + index * stepFor(rect, count)

function Rail({ anchor, reduce, items }: { anchor: DOMRect; reduce: boolean; items: MenuItem[] }) {
  const top = anchor.bottom + 4
  const height = itemTop(anchor, items.length - 1, items.length) + TAIL - top
  const right = railRight(anchor)

  return (
    <div aria-hidden="true" className="pointer-events-none absolute" style={{ right, top, height, width: 0 }}>
      <motion.div
        className="absolute inset-y-0 -left-px w-[2px] origin-top rounded-full bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--color-accent)_70%,transparent),color-mix(in_srgb,var(--color-accent)_35%,transparent)_70%,transparent)]"
        initial={{ scaleY: 0 }}
        animate={{ scaleY: 1, transition: { duration: reduce ? 0 : 0.4, ease: 'easeOut' } }}
        exit={{ scaleY: 0, transition: { duration: 0.2, delay: 0.1 } }}
      />
      {!reduce && (
        <motion.div
          className="absolute -left-[1.5px] h-16 w-[3px] rounded-full bg-[linear-gradient(to_bottom,transparent,color-mix(in_srgb,var(--color-accent)_60%,white),transparent)] blur-[0.5px]"
          initial={{ y: -64, opacity: 0 }}
          animate={{ y: [-64, height], opacity: [0, 1, 1, 0], transition: { duration: 2.6, ease: 'easeInOut', repeat: Infinity, delay: 0.5 } }}
          exit={{ opacity: 0 }}
        />
      )}
      {items.map((item, index) => {
        const y = itemTop(anchor, index, items.length) - top
        return (
          <div key={item.target} className="absolute" style={{ top: y }}>
            <motion.span
              className="absolute top-0 right-0 h-[1.5px] origin-right -translate-y-1/2 rounded-full bg-accent/50"
              style={{ width: BRANCH }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1, transition: { duration: 0.25, delay: 0.16 + index * 0.06 } }}
              exit={{ scaleX: 0, transition: { duration: 0.12 } }}
            />
            <motion.span
              className="absolute top-0 left-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_10px_color-mix(in_srgb,var(--color-accent)_80%,transparent)]"
              initial={{ scale: 0 }}
              animate={
                reduce
                  ? { scale: 1 }
                  : { scale: [0, 1.3, 1, 1.25, 1], transition: { duration: 2.4, times: [0, 0.12, 0.2, 0.6, 1], repeat: Infinity, repeatDelay: 0.4, delay: 0.16 + index * 0.06 } }
              }
              exit={{ scale: 0, transition: { duration: 0.12 } }}
            />
          </div>
        )
      })}
    </div>
  )
}
