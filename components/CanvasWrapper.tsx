'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'

const PatternCanvas = dynamic(() => import('./Canvas'), { ssr: false })

export default function CanvasWrapper() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 800, height: 600 })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const obs = new ResizeObserver(entries => {
      for (const entry of entries) {
        setSize({
          width: Math.floor(entry.contentRect.width),
          height: Math.floor(entry.contentRect.height),
        })
      }
    })

    obs.observe(el)
    setSize({ width: el.clientWidth, height: el.clientHeight })
    return () => obs.disconnect()
  }, [])

  return (
    <div ref={containerRef} className="w-full h-full overflow-hidden bg-gray-950">
      <PatternCanvas width={size.width} height={size.height} />
    </div>
  )
}
