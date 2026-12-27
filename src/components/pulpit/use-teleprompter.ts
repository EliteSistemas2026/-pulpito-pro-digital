'use client'

import * as React from 'react'

/** Rolagem contínua e suave para leitura em modo teleprompter. */
export function useTeleprompter(containerRef: React.RefObject<HTMLElement | null>, speedPxPerSec: number) {
  const [active, setActive] = React.useState(false)
  const [paused, setPaused] = React.useState(false)
  const [direction, setDirection] = React.useState<1 | -1>(1)
  const speedRef = React.useRef(speedPxPerSec)
  React.useEffect(() => { speedRef.current = speedPxPerSec }, [speedPxPerSec])

  React.useEffect(() => {
    if (!active || paused) return
    let frame = 0
    let last = performance.now()
    const step = (now: number) => {
      const delta = Math.min(0.1, (now - last) / 1000)
      last = now
      const el = containerRef.current
      if (el) {
        const max = el.scrollHeight - el.clientHeight
        const next = el.scrollTop + direction * speedRef.current * delta
        el.scrollTop = Math.max(0, Math.min(max, next))
        if ((direction === 1 && next >= max) || (direction === -1 && next <= 0)) {
          setActive(false)
          return
        }
      }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [active, paused, direction, containerRef])

  const start = React.useCallback(() => { setActive(true); setPaused(false) }, [])
  const stop = React.useCallback(() => { setActive(false); setPaused(false) }, [])
  const toggle = React.useCallback(() => {
    if (!active) { setActive(true); setPaused(false) }
    else setPaused((p) => !p)
  }, [active])
  const reverse = React.useCallback(() => setDirection((d) => d === 1 ? -1 : 1), [])

  return { active, paused, direction, start, stop, toggle, reverse, setActive, setPaused }
}
