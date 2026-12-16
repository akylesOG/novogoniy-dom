import { describe, expect, it } from 'vitest';
import { missingKeys, registerStrings, type Strings } from '../../src/core/i18n';

/** Every chore's strings (pure modules, safe to import in node). */
const choreMods = import.meta.glob<{ default: Strings }>('../../src/chores/*/i18n.ts', { eager: true });
/** Raw source of the scene files that register strings inline. */
const sceneSrc = import.meta.glob<string>(['../../src/scenes/Shop.ts', '../../src/scenes/Wardrobe.ts'], { eager: true, query: '?raw', import: 'default' });

/**
 * Shop / Wardrobe register their strings inside Phaser scene modules, which can't be imported in node.
 * Pull the `registerStrings('<ns>', { ... })` object literal out of the source and evaluate it.
 */
function sceneStrings(file: string): [string, Strings][] {
  const src = sceneSrc[`../../src/scenes/${file}`];
  if (!src) throw new Error('scene source not found: ' + file);
  const out: [string, Strings][] = [];
  const re = /registerStrings\('([\w.-]+)',\s*\{/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    let i = m.index + m[0].length - 1, depth = 0, quote = '';
    const start = i;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
      if (c === "'" || c === '"' || c === '`') quote = c;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) break;
    }
    out.push([m[1], new Function(`return (${src.slice(start, i + 1)})`)() as Strings]);
  }
  return out;
}

const namespaces: [string, Strings][] = [
  ...Object.entries(choreMods).map(([p, m]) => [p.split('/').at(-2)!, m.default] as [string, Strings]),
  ...sceneStrings('Shop.ts'),
  ...sceneStrings('Wardrobe.ts'),
];
for (const [ns, s] of namespaces) registerStrings(ns, s);

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('i18n', () => {
  it('finds all string tables', () => {
    const names = namespaces.map(([ns]) => ns);
    for (const ns of ['olivier', 'shuba', 'mandarins', 'table', 'tree', 'shovel', 'snowman', 'snowball', 'sled', 'sparklers', 'finale', 'shop', 'wardrobe']) {
      expect(names).toContain(ns);
    }
  });

  it('every key exists in both RU and EN (all namespaces + core)', () => {
    expect(missingKeys()).toEqual({ ru: [], en: [] });
    for (const [ns, s] of namespaces) {
      expect(Object.keys(s.en).sort(), `${ns}: EN keys`).toEqual(Object.keys(s.ru).sort());
    }
  });

  it('no empty strings, same {placeholders} in both languages', () => {
    for (const [ns, s] of namespaces) {
      for (const k of Object.keys(s.ru)) {
        expect(s.ru[k].trim(), `${ns}.${k} [ru]`).not.toBe('');
        expect(s.en[k]?.trim(), `${ns}.${k} [en]`).not.toBe('');
        expect(placeholders(s.en[k] ?? ''), `${ns}.${k} placeholders`).toEqual(placeholders(s.ru[k]));
      }
    }
  });

  it('typography: no space before ! ? and no straight double quotes', () => {
    for (const [ns, s] of namespaces) {
      for (const lang of ['ru', 'en'] as const) {
        for (const [k, v] of Object.entries(s[lang])) {
          expect(v, `${ns}.${k} [${lang}]`).not.toMatch(/\s[!?]/);
          expect(v, `${ns}.${k} [${lang}]`).not.toMatch(/"/);
          if (lang === 'ru') expect(v, `${ns}.${k} [ru] uses Latin “quotes”`).not.toMatch(/[“”]/);
        }
      }
    }
  });
});
