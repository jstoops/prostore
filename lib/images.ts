// Pictures come from this site or from UploadThing. next.config.ts uses these
// too, so that what can be saved can also be shown
export const IMAGE_HOSTS = ['utfs.io'];

export const MAX_IMAGES = 10;

// Not SVG, which can hold scripts
export const UPLOAD_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const;

export function isShopImage(address: string): boolean {
  if (/^\/(?![/\\])/.test(address)) return true;

  try {
    const { protocol, hostname, port } = new URL(address);
    return protocol === 'https:' && !port && IMAGE_HOSTS.includes(hostname);
  } catch {
    return false;
  }
}
