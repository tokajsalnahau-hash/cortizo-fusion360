import type { ProfileGeometryInput } from '../data/cortizo';
import type { ResolvedCadDocument } from '../data/schema';
import type {
  KernelBuildOptions,
  KernelCapabilities,
  ProfileBuildParams,
  ProfileMetadata,
} from './kernelInterface';
import type { SceneMeshPacket } from './meshTypes';

import type {
  ShapedFrame3DBuildOptions,
  ShapedMember3DInput,
} from './backends/opencascade/shapedFrameBuilder';
import type { SketchFeatureBuildInput } from './backends/opencascade/sketchFeatureBuilder';

export type KernelRequest =
  | { readonly kind: 'init'; readonly requestId: number }
  | {
      readonly kind: 'build';
      readonly requestId: number;
      readonly document: ResolvedCadDocument;
      readonly options?: KernelBuildOptions;
    }
  | {
      readonly kind: 'build-profile';
      readonly requestId: number;
      readonly input: ProfileGeometryInput;
      readonly params: ProfileBuildParams;
    }
  | {
      readonly kind: 'build-shaped-frame';
      readonly requestId: number;
      readonly segments: readonly ShapedMember3DInput[];
      readonly options: ShapedFrame3DBuildOptions;
    }
  | {
      readonly kind: 'build-sketch-feature';
      readonly requestId: number;
      readonly input: SketchFeatureBuildInput;
    }
  | {
      readonly kind: 'export-step';
      readonly requestId: number;
      readonly document: ResolvedCadDocument;
    }
  | {
      readonly kind: 'import-step';
      readonly requestId: number;
      readonly stepContent: string;
      readonly name?: string;
    }
  | {
      readonly kind: 'export-iges';
      readonly requestId: number;
      readonly document: ResolvedCadDocument;
    }
  | { readonly kind: 'dispose'; readonly requestId: number };

export type KernelResponse =
  | { readonly kind: 'ready'; readonly requestId: number; readonly capabilities: KernelCapabilities }
  | { readonly kind: 'mesh'; readonly requestId: number; readonly scene: SceneMeshPacket }
  | {
      readonly kind: 'shaped-frame-mesh';
      readonly requestId: number;
      readonly scene: SceneMeshPacket;
      readonly source: 'contour' | 'equivalent';
      readonly approximate: boolean;
      readonly warningLabelCs: string | null;
      readonly memberCount: number;
    }
  | {
      readonly kind: 'sketch-feature-mesh';
      readonly requestId: number;
      readonly scene: SceneMeshPacket;
      readonly volumeMm3: number;
      readonly surfaceAreaMm2: number;
    }
  | {
      readonly kind: 'profile-mesh';
      readonly requestId: number;
      readonly scene: SceneMeshPacket;
      readonly metadata: ProfileMetadata;
    }
  | { readonly kind: 'text-export'; readonly requestId: number; readonly format: 'step' | 'iges'; readonly content: string }
  | { readonly kind: 'disposed'; readonly requestId: number }
  | { readonly kind: 'error'; readonly requestId: number; readonly message: string };

/**
 * Shromáždí podkladové ArrayBuffery sítí a hran pro zero-copy přenos přes postMessage.
 */
export function collectMeshTransferables(scene: SceneMeshPacket): Transferable[] {
  const buffers = new Set<ArrayBufferLike>();
  for (const part of scene.parts) {
    buffers.add(part.positions.buffer);
    buffers.add(part.normals.buffer);
    buffers.add(part.indices.buffer);
    for (const edge of part.edges) {
      buffers.add(edge.points.buffer);
    }
  }
  return Array.from(buffers);
}
