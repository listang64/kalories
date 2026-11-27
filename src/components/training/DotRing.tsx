import { memo, type ReactNode } from 'react'
import { motion } from 'motion/react'

const DOTS = 60

interface Props {
  size: number
  filled: number
  color: string
  children: ReactNode
}

const position = (index: number, radius: number) => {
  const angle = (index / DOTS) * 2 * Math.PI - Math.PI / 2
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
}

const Dot = memo(function Dot({ index, radius, dot, color }: { index: number; radius: number; dot: number; color: string }) {
  const { x, y } = position(index, radius)
  return (
    <motion.span
      className="absolute top-1/2 left-1/2 rounded-full"
      style={{ width: dot, height: dot, marginLeft: x - dot / 2, marginTop: y - dot / 2, background: color, boxShadow: `0 0 ${dot}px ${color}` }}
      initial={{ opacity: 0, scale: 0.2, x: x * 0.35, y: y * 0.35 }}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
    />
  )
})

export function DotRing({ size, filled, color, children }: Props) {
  const dot = Math.max(5, size * 0.03)
  const radius = size / 2 - dot
  const count = Math.max(0, Math.min(DOTS, Math.floor(filled * DOTS + 1e-6)))

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {Array.from({ length: DOTS }, (_, i) => {
        const { x, y } = position(i, radius)
        return (
          <span
            key={`track-${i}`}
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 rounded-full bg-white/10"
            style={{ width: dot * 0.6, height: dot * 0.6, marginLeft: x - dot * 0.3, marginTop: y - dot * 0.3 }}
          />
        )
      })}
      {Array.from({ length: count }, (_, i) => (
        <Dot key={i} index={i} radius={radius} dot={dot} color={color} />
      ))}
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  )
}
