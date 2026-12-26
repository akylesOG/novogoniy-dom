import { debug } from './debug';
import { store, type Lang } from './save';

export type Dict = Record<string, string>;
export interface Strings { ru: Dict; en: Dict }

/** Core UI strings. Features register their own namespace via registerStrings(). */
const core: Strings = {
  ru: {
    'app.title': 'Новогодний уют',
    'start.tap': 'Нажми, чтобы начать',
    'start.pickKid': 'Кто будет готовиться к празднику?',
    'kid.boy': 'Мальчик',
    'kid.girl': 'Девочка',
    'ui.back': 'Назад',
    'ui.done': 'Готово',
    'ui.continue': 'Дальше',
    'ui.settings': 'Настройки',
    'ui.shop': 'Лавка',
    'ui.wardrobe': 'Гардероб',
    'ui.stars': 'Звёзды',
    'ui.doneToday': 'Сделано сегодня',
    'ui.again': 'Ещё раз',
    'settings.lang': 'Язык',
    'settings.music': 'Музыка',
    'settings.sfx': 'Звуки',
    'settings.picture': 'Картинка', 'settings.picture.auto': 'авто', 'settings.picture.high': 'красивая', 'settings.picture.low': 'быстрая',
    'settings.export': 'Сохранить прогресс',
    'settings.import': 'Вернуть прогресс',
    'settings.exportHint': 'Сохрани этот код в заметках — по нему можно вернуть весь прогресс',
    'settings.importPrompt': 'Вставь сюда код сохранения',
    'settings.importOk': 'Прогресс загружен!',
    'settings.importFail': 'Код не подошёл',
    'settings.reset': 'Начать заново',
    'settings.ignoreMute': 'Звук в беззвучном режиме',
    'settings.ignoreMuteHint': 'Игра будет звучать, даже если iPhone на беззвучном',
    'complete.title': 'Готово!',
    'complete.stars': '+{n} ★',
    'complete.paidToday': 'Звёзды за это сегодня уже получены',
    'device.backAgain': 'Нажми ещё раз, чтобы выйти',
    'device.rotate': 'Поверни телефон',
    'update.loading': 'Загружаю новое, подожди…',
    'update.ready': 'Есть новое! Нажми',
    'device.install': 'Установить на телефон',
    'device.iosTip': 'Чтобы играть как в приложении: «Поделиться» → «На экран „Домой“»',
    'on': 'вкл',
    'off': 'выкл',
  },
  en: {
    'app.title': 'Cozy New Year',
    'start.tap': 'Tap to start',
    'start.pickKid': 'Who is getting ready for the holiday?',
    'kid.boy': 'Boy',
    'kid.girl': 'Girl',
    'ui.back': 'Back',
    'ui.done': 'Done',
    'ui.continue': 'Continue',
    'ui.settings': 'Settings',
    'ui.shop': 'Shop',
    'ui.wardrobe': 'Wardrobe',
    'ui.stars': 'Stars',
    'ui.doneToday': 'Done today',
    'ui.again': 'Again',
    'settings.lang': 'Language',
    'settings.music': 'Music',
    'settings.sfx': 'Sounds',
    'settings.picture': 'Picture', 'settings.picture.auto': 'auto', 'settings.picture.high': 'pretty', 'settings.picture.low': 'fast',
    'settings.export': 'Back up progress',
    'settings.import': 'Restore backup',
    'settings.exportHint': 'Keep this code in your notes — it brings all your progress back',
    'settings.importPrompt': 'Paste your save code',
    'settings.importOk': 'Progress restored!',
    'settings.importFail': 'That code didn’t work',
    'settings.reset': 'Start over',
    'settings.ignoreMute': 'Sound in silent mode',
    'settings.ignoreMuteHint': 'The game plays sound even when the iPhone is on silent',
    'complete.title': 'Done!',
    'complete.stars': '+{n} ★',
    'complete.paidToday': 'Today’s stars for this are already yours',
    'device.backAgain': 'Press again to exit',
    'device.rotate': 'Turn your phone upright',
    'update.loading': 'Loading what’s new, please wait…',
    'update.ready': 'Something new! Tap here',
    'device.install': 'Install on your phone',
    'device.iosTip': 'To play it like an app: Share → Add to Home Screen',
    'on': 'on',
    'off': 'off',
  },
};

const tables: Strings = { ru: { ...core.ru }, en: { ...core.en } };

/** Register strings under a namespace: keys become `${ns}.${key}`. */
export function registerStrings(ns: string, s: Strings): void {
  for (const lang of ['ru', 'en'] as const) {
    for (const [k, v] of Object.entries(s[lang])) tables[lang][`${ns}.${k}`] = v;
  }
}

export function lang(): Lang {
  return debug.lang ?? store.get().lang;
}

/** Translate. `{name}` placeholders are filled from vars. Missing key → falls back to the other language, then the key. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const l = lang();
  let s = tables[l][key] ?? tables[l === 'ru' ? 'en' : 'ru'][key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** Namespaced translator, e.g. const tt = scoped('olivier'); tt('title'). */
export function scoped(ns: string): (key: string, vars?: Record<string, string | number>) => string {
  return (key, vars) => t(`${ns}.${key}`, vars);
}

/** For tests: list keys present in one language but missing in the other. */
export function missingKeys(): { ru: string[]; en: string[] } {
  const ru = Object.keys(tables.en).filter((k) => !(k in tables.ru));
  const en = Object.keys(tables.ru).filter((k) => !(k in tables.en));
  return { ru, en };
}
