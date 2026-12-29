/** Llama a `lock` si no hay actividad en la app durante el tiempo indicado. */
export class AutoLock {
  private timer: NodeJS.Timeout | null = null
  constructor(private readonly minutes: () => number, private readonly lock: () => void) {}

  touch() {
    this.stop()
    this.timer = setTimeout(this.lock, this.minutes() * 60_000)
  }

  stop() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }
}
