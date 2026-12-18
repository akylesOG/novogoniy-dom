import { describe, expect, it } from 'vitest';
import { audioType, parseSongName, pluralRu, shuffled } from '../../src/radio/names';
import { RADIO_STRINGS } from '../../src/radio/strings';
import { defaultSave, migrate } from '../../src/core/save';

describe('radio: song names', () => {
  it('splits "Artist — Title" (em dash, en dash, hyphen with spaces)', () => {
    expect(parseSongName('Frank Sinatra — Have Yourself a Merry Little Christmas.m4a'))
      .toEqual({ artist: 'Frank Sinatra', title: 'Have Yourself a Merry Little Christmas' });
    expect(parseSongName('ABBA – Happy New Year.mp3')).toEqual({ artist: 'ABBA', title: 'Happy New Year' });
    expect(parseSongName('Wham! - Last Christmas.aac')).toEqual({ artist: 'Wham!', title: 'Last Christmas' });
  });
  it('keeps hyphenated words and titles without an artist', () => {
    expect(parseSongName('Jingle Bells.m4a')).toEqual({ title: 'Jingle Bells' });
    expect(parseSongName('Rock-a-bye.wav')).toEqual({ title: 'Rock-a-bye' });
    expect(parseSongName('Santa Claus Is Comin\' to Town.m4a')).toEqual({ title: 'Santa Claus Is Comin\' to Town' });
  });
  it('cleans track numbers and underscores', () => {
    expect(parseSongName('03. Jingle_Bells.mp3')).toEqual({ title: 'Jingle Bells' });
    expect(parseSongName('1999.mp3')).toEqual({ title: '1999' });
  });
  it('guesses the MIME type when iOS leaves it empty', () => {
    expect(audioType('a.m4a', '')).toBe('audio/mp4');
    expect(audioType('a.mp3', '')).toBe('audio/mpeg');
    expect(audioType('a.wav', 'audio/x-wav')).toBe('audio/x-wav');
    expect(audioType('notes.txt', 'text/plain')).toBeNull();
  });
});

describe('radio: helpers', () => {
  it('Russian plurals', () => {
    expect([1, 2, 5, 11, 21, 22, 25, 112].map((n) => pluralRu(n, ['песня', 'песни', 'песен'])))
      .toEqual(['песня', 'песни', 'песен', 'песен', 'песня', 'песни', 'песен', 'песен']);
  });
  it('shuffle keeps every item and never starts with the current one', () => {
    for (let i = 0; i < 50; i++) {
      const s = shuffled(['a', 'b', 'c', 'd'], 'a');
      expect([...s].sort()).toEqual(['a', 'b', 'c', 'd']);
      expect(s[0]).not.toBe('a');
    }
  });
  it('RU and EN strings have the same keys', () => {
    expect(Object.keys(RADIO_STRINGS.en).sort()).toEqual(Object.keys(RADIO_STRINGS.ru).sort());
  });
});

describe('radio: save field', () => {
  it('defaults and migration', () => {
    expect(defaultSave().radio).toEqual({ on: false, shuffle: false, current: null, volume: 0.8 });
    expect(migrate({ version: 1 }).radio).toEqual(defaultSave().radio);
    expect(migrate({ version: 1, radio: { on: true, shuffle: 'x', current: 5, volume: 7 } }).radio)
      .toEqual({ on: true, shuffle: false, current: null, volume: 1 });
  });
});
