/**
 * Warm-decode static Game play artwork on mount (D9 / SC-BOARD-96).
 * Brand / lobby / pack media are intentionally out of scope.
 */
import tourist1 from '@/assets/tourists/tourist1.png';
import tourist2 from '@/assets/tourists/tourist2.png';
import tourist3 from '@/assets/tourists/tourist3.png';
import tourist4 from '@/assets/tourists/tourist4.png';
import grilleSrc from '@/assets/grilles/grille.png';
import catapultSrc from '@/assets/catapults/catapult.png';
import catapultBrokenSrc from '@/assets/catapults/catapult-broken.png';
import boardReturnIcon from '@/assets/board/return.png';
import boardFlagIcon from '@/assets/board/flag.png';
import boardFocusIcon from '@/assets/board/focus.png';
import boardRescueIcon from '@/assets/board/rescue.png';
import boardSayIcon from '@/assets/board/say.png';
import { TILE_SKINS } from '@/lib/tileSkins';

/** Static play URLs decoded on Game mount — tourists, tiles, traps, in-play affordances. */
export const STATIC_GAME_IMAGE_URLS: readonly string[] = [
  tourist1,
  tourist2,
  tourist3,
  tourist4,
  TILE_SKINS.start,
  TILE_SKINS.task,
  TILE_SKINS.taskFlipped,
  TILE_SKINS.finish,
  grilleSrc,
  catapultSrc,
  catapultBrokenSrc,
  boardReturnIcon,
  boardFlagIcon,
  boardFocusIcon,
  boardRescueIcon,
  boardSayIcon,
];

async function decodeUrl(url: string): Promise<void> {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
  } catch {
    // Ignore decode/load failures — do not block first paint fatally (D9).
  }
}

/** Decode static Game images; settles even when individual URLs fail. */
export async function preloadGameImages(
  urls: readonly string[] = STATIC_GAME_IMAGE_URLS,
): Promise<void> {
  await Promise.allSettled(urls.map((url) => decodeUrl(url)));
}
