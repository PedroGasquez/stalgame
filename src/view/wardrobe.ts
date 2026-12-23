import type * as THREE from 'three';
import type { ClassId } from '../sim/types';
import { type HeroArt, loadHero } from './sprites';

const brought = new Map<ClassId, Promise<HeroArt>>();

/**
 * The pictures of a class, brought once in the life of the page. The match and the village draw
 * the hero with the same ones, so they are never twice in the graphics card.
 */
export function clothesOf(classId: ClassId, upload?: (texture: THREE.Texture) => void): Promise<HeroArt> {
  let art = brought.get(classId);
  if (!art) {
    art = loadHero(upload, classId);
    brought.set(classId, art);
    art.catch(() => brought.delete(classId)); // so that it can be asked for again
  }
  return art;
}
