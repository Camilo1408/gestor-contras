import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AutoLock } from '../../src/main/autolock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('bloquea a los 5 minutos sin uso y la actividad reinicia la cuenta', () => {
  const lock = vi.fn()
  const auto = new AutoLock(() => 5, lock)
  auto.touch()
  vi.advanceTimersByTime(4 * 60_000)
  auto.touch()
  vi.advanceTimersByTime(5 * 60_000 - 1)
  expect(lock).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(lock).toHaveBeenCalledOnce()
})
