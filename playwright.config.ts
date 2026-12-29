import { defineConfig } from '@playwright/test'
export default defineConfig({ testDir: 'tests/e2e', fullyParallel: true, workers: 4, timeout: 45_000, expect: { timeout: 8000 }, reporter: 'list' })
