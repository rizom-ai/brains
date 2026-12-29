export { drawIconPng } from "./icon-png";

export interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
}

/** The opaque iOS home-screen icon, then the PNGs listed in the manifest. */
export const DRAWN_ICONS = [
  { path: "/apple-touch-icon.png", size: 180, opaque: true, listed: false },
  { path: "/icon-192.png", size: 192, opaque: false, listed: true },
  { path: "/icon-512.png", size: 512, opaque: false, listed: true },
] as const;

export const TOUCH_ICON_PATH: string = DRAWN_ICONS[0].path;
