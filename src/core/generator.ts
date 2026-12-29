import { randomInt } from 'node:crypto'
import { z } from 'zod'

export const generatorSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('password'), length: z.number().int().min(8).max(128),
    upper: z.boolean(), digits: z.boolean(), symbols: z.boolean(),
  }),
  z.object({ mode: z.literal('phrase'), words: z.number().int().min(4).max(10) }),
])
export type GeneratorOptions = z.infer<typeof generatorSchema>

// Sin caracteres que se confunden al leerlos (l, I, O, 0, 1).
const SETS = {
  lower: 'abcdefghijkmnopqrstuvwxyz', upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digits: '23456789', symbols: '!@#$%&*+-_=?.:;',
}
const CONSONANTS = 'bcdfglmnprstvz'
const VOWELS = 'aeiou'
const pick = (s: string) => s[randomInt(s.length)]!

export function generate(o: GeneratorOptions): string {
  if (o.mode === 'phrase') {
    // Palabras inventadas de tres sílabas: 70^3 posibilidades cada una (~18 bits).
    const word = () => Array.from({ length: 3 }, () => pick(CONSONANTS) + pick(VOWELS)).join('')
    return Array.from({ length: o.words }, word).join('-')
  }
  const sets = [SETS.lower, ...(o.upper ? [SETS.upper] : []), ...(o.digits ? [SETS.digits] : []), ...(o.symbols ? [SETS.symbols] : [])]
  const all = sets.join('')
  // Se repite hasta incluir todos los grupos: así la distribución sigue siendo uniforme.
  for (;;) {
    const out = Array.from({ length: o.length }, () => pick(all)).join('')
    if (sets.every((s) => [...out].some((c) => s.includes(c)))) return out
  }
}
