import { draft } from './engine'
import { activePowers } from './powers'
import { pickOne } from './random'
import type { Game } from './types'

export function startRound(source: Game): Game {
  const game = draft(source)
  game.round += 1
  game.mime = null
  const alive = game.players.filter((player) => player.alive).map((player) => player.seat)
  const pool = alive.filter((seat) => game.players[seat]?.camp !== 'touriste')
  const starters = pool.length ? pool : alive
  const previous = game.starter ?? null
  const first = (previous === null ? pickOne(starters) : (starters.find((seat) => seat > previous) ?? starters[0])) ?? 0
  game.starter = first
  const at = alive.indexOf(first)
  game.order = [...alive.slice(at), ...alive.slice(0, at)]
  activePowers(game).forEach((power) => power.onRoundStart?.(game))
  game.phase = 'play'
  return game
}

export const roundEvents = (game: Game) => game.events.filter((event) => event.round === game.round)
