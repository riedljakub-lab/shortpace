import { useEffect, useState } from 'react'

/**
 * Has the page been scrolled down? Switches on and off at different places: the header changes
 * height with it, which moves the page a little, and that must never switch it straight back.
 */
export function useScrolled(on = 24, off = 8) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const look = () => setScrolled((was) => window.scrollY > (was ? off : on))
    look()
    window.addEventListener('scroll', look, { passive: true })
    return () => window.removeEventListener('scroll', look)
  }, [on, off])
  return scrolled
}
