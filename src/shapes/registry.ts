import type { SceneId } from '../types';
import type { ShapeProvider } from './ShapeProvider';
import { melodyProvider } from './melody';
import { twelveGodsProvider } from './twelveGods';
import { weddingProvider } from './wedding';

export const SCENES: ShapeProvider[] = [
  twelveGodsProvider,
  melodyProvider,
  weddingProvider,
];

export function getScene(id: SceneId): ShapeProvider {
  return SCENES.find((scene) => scene.id === id) ?? SCENES[0];
}

export function getSceneIndex(id: SceneId): number {
  const index = SCENES.findIndex((scene) => scene.id === id);
  return index < 0 ? 0 : index;
}
