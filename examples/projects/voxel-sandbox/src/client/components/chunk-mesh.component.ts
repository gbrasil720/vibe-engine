/** CONCEITUAL. Uma entidade por chunk visível: liga a malha ao chunk de origem. */
import { defineComponent, t } from '@vibe-engine/engine';

export const ChunkMesh = defineComponent('ChunkMesh', {
  key: t.string(),
  faceCount: t.int({ default: 0 }),
  pending: t.boolean({ default: false, doc: 'meshing em andamento no worker' }),
});
