import { describe, expect, it } from 'vitest';
import { FIRS, forecast } from '../../src/chores/balloon/data';
import { Flight } from '../../src/chores/balloon/sim';

const gear = { burner: 0, tank: 0, warm: 0, rope: 0 };
const fly = (f: Flight, s: number, hold: boolean): string[] => { const ev: string[] = []; for (let i = 0; i < s * 60; i++) { f.tick(hold, false); ev.push(...f.ev.splice(0).map((e) => e.e)); } return ev; };

describe('balloon: nobody is stuck for good', () => {
  it('caught in a fir with an empty bottle, she slides down the branches', () => {
    const fir = FIRS[1], f = new Flight(forecast(0), gear); f.pad = null; f.x = fir.x; f.y = fir.y - 100 * fir.s; f.gas = 0; f.snag = 1; f.T = 0.3;
    const ev = fly(f, 4, true); expect(ev).toContain('free'); expect(f.snag).toBe(0);
  });
  it('wedged between stones with no gas, a last sip turns up', () => {
    const f = new Flight(forecast(0), gear); f.pad = null; f.x = 3970; f.y = 3362; f.gas = 0; f.T = 0.36;
    const ev = fly(f, 8, true); expect(ev).toContain('spare'); expect(f.gas).toBeGreaterThan(0);
    fly(f, 6, true); expect(f.y).toBeLessThan(3300);
  });
  it('a parcel lying on a ledge drags: the wind pushes the balloon much less', () => {
    const f = new Flight(forecast(0), gear); f.pad = null; const p = { x: 1100, y: 3150 - f.rope + 10 }; f.x = p.x; f.y = p.y; expect(f.drag()).toBe(true); f.y -= 200; expect(f.drag()).toBe(false);
  });
});
