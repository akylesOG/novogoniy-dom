/**
 * Built-in radio songs: titles + composers (eager, tiny). The note data, arranger and renderer live in a lazily
 * loaded chunk (./library.ts) — imported only when the radio needs to render a song.
 */
import type { SongMeta } from './types';


export const SONGS: SongMeta[] = [
  { id: 'jingle', title: { ru: 'Бубенцы (Jingle Bells)', en: 'Jingle Bells' }, composer: { ru: 'Дж. Пирпонт, 1857', en: 'J. L. Pierpont, 1857' }, basis: 'Published 1857; composer d. 1893.' },
  { id: 'yolochka', title: { ru: 'В лесу родилась ёлочка', en: 'A Little Fir Tree (V lesu rodilas yolochka)' }, composer: { ru: 'Л. Бекман, 1905', en: 'L. Bekman, 1905' }, basis: 'Melody published 1905 (pre-1931, PD in the US); composer d. 1939 (PD in Russia since 2010). Melody only, no lyrics.' },
  { id: 'silent', title: { ru: 'Тихая ночь', en: 'Silent Night' }, composer: { ru: 'Ф. Грубер, 1818', en: 'F. X. Gruber, 1818' }, basis: 'Composed 1818; composer d. 1863.' },
  { id: 'deck', title: { ru: 'Укрась дом (Deck the Halls)', en: 'Deck the Halls' }, composer: { ru: 'уэльская народная мелодия', en: 'Welsh traditional' }, basis: 'Traditional Welsh tune (16th–18th c.).' },
  { id: 'sugarplum', title: { ru: 'Танец Феи Драже', en: 'Dance of the Sugar Plum Fairy' }, composer: { ru: 'П. И. Чайковский, «Щелкунчик»', en: 'P. I. Tchaikovsky, The Nutcracker' }, basis: 'The Nutcracker, 1892; composer d. 1893.' },
  { id: 'wewish', title: { ru: 'Весёлого Рождества (We Wish You a Merry Christmas)', en: 'We Wish You a Merry Christmas' }, composer: { ru: 'английская народная мелодия', en: 'English traditional' }, basis: 'Traditional West Country carol.' },
  { id: 'tannenbaum', title: { ru: 'О ёлочка (O Tannenbaum)', en: 'O Christmas Tree' }, composer: { ru: 'немецкая народная мелодия', en: 'German traditional' }, basis: 'Traditional German folk tune (19th c. form).' },
  { id: 'shchedryk', title: { ru: 'Щедрик (Колядка)', en: 'Shchedryk (Carol of the Bells)' }, composer: { ru: 'М. Леонтович, 1914', en: 'M. Leontovych, 1914' }, basis: "Leontovych's choral setting 1914/1916; composer d. 1921. Not Wilhousky's 1936 English lyric arrangement." },
];
