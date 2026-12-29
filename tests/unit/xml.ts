import { DOMParser } from '@xmldom/xmldom'

type El = { tagName: string; textContent: string | null; childNodes: ArrayLike<unknown> }
const kids = (e: El, name?: string) => (Array.from(e.childNodes) as El[]).filter((c) => c.tagName && (!name || c.tagName === name))
const text = (e: El, name: string) => kids(e, name)[0]?.textContent ?? ''

/** Lee lo imprescindible del XML que exporta keepassxc-cli. */
export function XMLParser(xml: string) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml').documentElement as unknown as El
  const fieldsOf = (e: El) => Object.fromEntries(kids(e, 'String').map((s) => [text(s, 'Key'), text(s, 'Value')])) as Record<string, string>
  const entries: { group: string; tags: string[]; expires: boolean; fields: Record<string, string>; history: string[] }[] = []
  const walk = (g: El) => {
    for (const e of kids(g, 'Entry')) {
      const h = kids(e, 'History')[0]
      entries.push({
        group: text(g, 'Name'), tags: text(e, 'Tags').split(/[;,]/), expires: text(kids(e, 'Times')[0]!, 'Expires') === 'True',
        fields: fieldsOf(e), history: h ? kids(h, 'Entry').map((x) => fieldsOf(x).Password!) : [],
      })
    }
    kids(g, 'Group').forEach(walk)
  }
  walk(kids(kids(doc, 'Root')[0]!, 'Group')[0]!)
  return { entries }
}
