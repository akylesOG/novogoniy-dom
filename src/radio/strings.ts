import { isAndroid, isIOS } from '../core/device';
import { lang, registerStrings, scoped } from '../core/i18n';
import { pluralRu } from './names';

/** Radio strings: keys become `radio.<key>`. Registered on import. */
export const RADIO_STRINGS = {
  ru: {
    title: 'Радиола',
    add: '＋  Добавить песни',
    empty: 'Добавь свои любимые песни: сохрани их в «Файлы» на iPhone и нажми «Добавить». Песни хранятся только на твоём телефоне.',
    emptyAndroid: 'Добавь свои любимые песни: нажми «Добавить» и выбери их в папке «Загрузки» или «Музыка». Песни хранятся только на твоём телефоне.',
    emptyOther: 'Добавь свои любимые песни: нажми «Добавить» и выбери музыкальные файлы. Песни хранятся только на этом устройстве.',
    mineEmpty: 'Свои песни: сохрани их в «Файлы» на iPhone и нажми «Добавить».',
    mineEmptyAndroid: 'Свои песни: нажми «Добавить» и выбери их в «Загрузках» или «Музыке».',
    mineEmptyOther: 'Свои песни: нажми «Добавить» и выбери музыкальные файлы.',
    builtinSection: 'Новогодние мелодии',
    mineSection: 'Мои песни',
    preparing: 'Настраиваю…',
    artistDefault: 'Новогодняя радиола',
    renderFail: 'Мелодия не включилась — попробуй ещё раз',
    hiddenTag: 'скрыта',
    hide: 'Скрыть',
    show: 'Показать',
    importing: 'Добавляю песни… {n} из {total}',
    added: 'Добавлено: {n}',
    dupes: 'уже были: {n}',
    notAudio: 'не песни: {n}',
    failed: 'не получилось: {n}',
    nothingAdded: 'Новых песен не нашлось',
    quota: 'На телефоне закончилось место для песен. Убери пару песен или освободи память на телефоне.',
    playErr: 'Эта песня не играет — включаю следующую',
    allErr: 'Песни не включаются. Попробуй файлы mp3 или m4a.',
    removeAsk: 'Убрать «{title}» из радиолы?',
    edit: 'Править',
    done: 'Готово',
    shuffleOn: 'Вперемешку',
    shuffleOff: 'По порядку',
    paused: 'Пауза',
    volumeHint: 'Громкость — кнопками сбоку iPhone',
    album: 'Новогодний уют',
  },
  en: {
    title: 'Record player',
    add: '＋  Add songs',
    empty: 'Add your favourite songs: save them to the Files app on your iPhone and tap “Add”. The songs stay only on your phone.',
    emptyAndroid: 'Add your favourite songs: tap “Add” and pick them from your Downloads or Music folder. The songs stay only on your phone.',
    emptyOther: 'Add your favourite songs: tap “Add” and pick some music files. The songs stay only on this device.',
    mineEmpty: 'Your own songs: save them to the Files app on your iPhone and tap “Add”.',
    mineEmptyAndroid: 'Your own songs: tap “Add” and pick them from Downloads or Music.',
    mineEmptyOther: 'Your own songs: tap “Add” and pick some music files.',
    builtinSection: 'New Year melodies',
    mineSection: 'My songs',
    preparing: 'Tuning in…',
    artistDefault: 'New Year record player',
    renderFail: 'The melody didn’t start — try again',
    hiddenTag: 'hidden',
    hide: 'Hide',
    show: 'Show',
    importing: 'Adding songs… {n} of {total}',
    added: 'Added: {n}',
    dupes: 'already here: {n}',
    notAudio: 'not songs: {n}',
    failed: 'failed: {n}',
    nothingAdded: 'No new songs found',
    quota: 'Your phone is out of space for songs. Remove a couple of songs or free up some storage on your phone.',
    playErr: 'This song won’t play — moving on to the next one',
    allErr: 'The songs won’t play. Try mp3 or m4a files.',
    removeAsk: 'Remove “{title}” from the record player?',
    edit: 'Edit',
    done: 'Done',
    shuffleOn: 'Shuffle',
    shuffleOff: 'In order',
    paused: 'Paused',
    volumeHint: 'Use the iPhone side buttons for volume',
    album: 'Cozy New Year',
  },
};

registerStrings('radio', RADIO_STRINGS);

export const tt = scoped('radio');

/** Where the player's own songs come from on this device (iPhone: the Files app; Android: Downloads / Music). */
export function emptyText(short: boolean): string {
  const k = short ? 'mineEmpty' : 'empty';
  return tt(isIOS ? k : isAndroid ? `${k}Android` : `${k}Other`);
}

/** "7 песен" / "7 songs". */
export function songCount(n: number): string {
  return lang() === 'ru' ? `${n} ${pluralRu(n, ['песня', 'песни', 'песен'])}` : `${n} ${n === 1 ? 'song' : 'songs'}`;
}
