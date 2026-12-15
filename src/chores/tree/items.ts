import { catalog } from '../../core/shop';
import { store } from '../../core/save';
import ballRed from './assets/orn_ball_red.svg?url';
import ballGold from './assets/orn_ball_gold.svg?url';
import ballBlue from './assets/orn_ball_blue.svg?url';
import icicle from './assets/orn_icicle.svg?url';
import pinecone from './assets/orn_pinecone.svg?url';
import bird from './assets/orn_bird.svg?url';
import cosmonaut from './assets/orn_cosmonaut.svg?url';
import corn from './assets/orn_corn.svg?url';
import bell from './assets/orn_bell.svg?url';
import redstar from './assets/top_redstar.svg?url';

/**
 * Everything that can go on the tree: the FREE starter set (always in the box) + owned shop items.
 * mount: 'hang' = loop at the top, hangs on a thread below the branch tip (pivot = top centre)
 *        'clip' = clothes-peg ornament standing on the branch (pivot = bottom centre)
 */
export type Mount = 'hang' | 'clip';
export interface TreeItem { id: string; kind: 'ornament' | 'topper'; texture: string; url: string; mount: Mount; copies: number; free: boolean }

const free = (name: string, url: string, mount: Mount, copies: number): TreeItem =>
  ({ id: `orn.${name}`, kind: 'ornament', texture: `tree.orn.${name}`, url, mount, copies, free: true });

export const FREE_ORNAMENTS: TreeItem[] = [
  free('ball_red', ballRed, 'hang', 4),
  free('ball_gold', ballGold, 'hang', 4),
  free('ball_blue', ballBlue, 'hang', 4),
  free('icicle', icicle, 'hang', 2),
  free('pinecone', pinecone, 'hang', 2),
  free('bird', bird, 'clip', 2),
  free('cosmonaut', cosmonaut, 'clip', 2),
  free('corn', corn, 'clip', 2),
  free('bell', bell, 'hang', 2),
];

export const DEFAULT_TOPPER: TreeItem = { id: 'topper.redstar', kind: 'topper', texture: 'tree.top.redstar', url: redstar, mount: 'clip', copies: 1, free: true };

/** Shop ornaments that are clipped on rather than hung (unknown ids default to 'hang'). */
const CLIP = new Set(['orn.owl', 'orn.clown', 'orn.snegurochka', 'orn.dedmoroz']);

function fromShop(kind: 'ornament' | 'topper'): TreeItem[] {
  const out: TreeItem[] = [];
  for (const it of catalog) {
    if (it.kind !== kind) continue;
    out.push({ id: it.id, kind, texture: it.texture, url: it.url, mount: kind === 'topper' || CLIP.has(it.id) ? 'clip' : 'hang', copies: 2, free: false });
  }
  return out;
}

/** Every known item (free + whole catalog), owned or not — for drawing saved decorations. */
export function allItems(): TreeItem[] {
  return [...FREE_ORNAMENTS, DEFAULT_TOPPER, ...fromShop('ornament'), ...fromShop('topper')];
}

export function itemFor(id: string): TreeItem | undefined {
  return allItems().find((i) => i.id === id);
}

/** What the box offers right now: free set + owned shop ornaments. */
export function boxOrnaments(): TreeItem[] {
  return [...FREE_ORNAMENTS, ...fromShop('ornament').filter((i) => store.owns(i.id))];
}

export function availableToppers(): TreeItem[] {
  return [DEFAULT_TOPPER, ...fromShop('topper').filter((i) => store.owns(i.id))];
}
