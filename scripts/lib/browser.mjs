/** Chromium launch options: use the real GPU (≈60 fps instead of ≈5 with SwiftShader). NOGPU=1 → software rendering. */
export const gpuLaunch = process.env.NOGPU ? {} : { args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'] };
