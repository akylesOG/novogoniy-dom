import Phaser from 'phaser';

/**
 * Phaser reads every canvas texture back into a JS pixel array as soon as it is added (for its getPixel / setPixel API,
 * which this game never uses). All our art is painted into canvases, so that meant a slow GPU read-back per painting and
 * a second copy of every texture in memory. Skip that one read; an explicit `texture.update()` still fills the array.
 */
const proto = Phaser.Textures.TextureManager.prototype;
const addCanvas = proto.addCanvas;
proto.addCanvas = function (this: Phaser.Textures.TextureManager, key: string, source: HTMLCanvasElement, skipCache?: boolean) {
  // same options Phaser asks for: they matter only when this is the canvas's first context
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) return addCanvas.call(this, key, source, skipCache);
  (ctx as { getImageData: unknown }).getImageData = () => null;
  try { return addCanvas.call(this, key, source, skipCache); } finally { delete (ctx as { getImageData?: unknown }).getImageData; }
} as typeof addCanvas;
