import { afterEach, describe, expect, it, vi } from 'vitest';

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
import { preloadGameImages, STATIC_GAME_IMAGE_URLS } from '@/lib/preloadGameImages';

describe('preloadGameImages (SC-BOARD-96)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('lists tourists, tile skins, traps, and in-play board affordances', () => {
    const urls = new Set(STATIC_GAME_IMAGE_URLS);
    for (const url of [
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
    ]) {
      expect(urls.has(url)).toBe(true);
    }
    expect(STATIC_GAME_IMAGE_URLS).toHaveLength(16);
  });

  it('decodes via Image.decode and swallows failures', async () => {
    const decode = vi.fn().mockRejectedValue(new Error('decode failed'));
    vi.stubGlobal(
      'Image',
      class {
        src = '';
        decode = decode;
      },
    );

    await expect(preloadGameImages(['cold-catapult.png'])).resolves.toBeUndefined();
    expect(decode).toHaveBeenCalledTimes(1);
  });

  it('awaits successful decode for each url', async () => {
    const decode = vi.fn().mockResolvedValue(undefined);
    const sources: string[] = [];
    vi.stubGlobal(
      'Image',
      class {
        decode = decode;
        set src(value: string) {
          sources.push(value);
        }
      },
    );

    await preloadGameImages(['a.png', 'b.png']);
    expect(sources).toEqual(['a.png', 'b.png']);
    expect(decode).toHaveBeenCalledTimes(2);
  });
});
