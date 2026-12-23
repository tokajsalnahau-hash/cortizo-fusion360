export type CameraPreset = 'iso' | 'top' | 'front' | 'right';
export type SelectionMode = 'auto' | 'face' | 'edge';

export interface RenderOptions {
  readonly showEdges: boolean;
  readonly wireframe: boolean;
  readonly showGrid: boolean;
  readonly selectionMode: SelectionMode;
}

export type MeasureMode = 'off' | 'distance' | 'angle' | 'area';
export type MeasureSnapKind = 'vertex' | 'midpoint' | 'edge' | 'face';

export interface PinnedMeasurement3D {
  readonly id: string;
  readonly kind: 'distance' | 'angle' | 'area';
  readonly label: string;
  readonly points: readonly (readonly [number, number, number])[];
  readonly visible: boolean;
}

export interface MeasurementVisualState {
  readonly mode: MeasureMode;
  readonly pointA: readonly [number, number, number] | null;
  readonly pointB: readonly [number, number, number] | null;
  readonly pointC: readonly [number, number, number] | null;
  readonly areaPoints?: readonly (readonly [number, number, number])[];
  readonly previewPoint?: readonly [number, number, number] | null;
  readonly previewSnapKind?: MeasureSnapKind | null;
  readonly showAxisDeltas?: boolean;
}

export interface ProjectedScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

export interface PickResult {
  readonly kind: 'face' | 'edge';
  readonly partId: string;
  readonly partName: string;
  readonly faceId: string | null;
  readonly edgeId: string | null;
  readonly semanticId?: string;
  readonly triangleIndex?: number;
  readonly worldPoint: readonly [number, number, number];
  readonly snappedPoint?: readonly [number, number, number];
  readonly snapKind?: MeasureSnapKind;
}

export interface HighlightState {
  readonly selectedPartId: string | null;
  readonly selectedFaceId: string | null;
  readonly selectedEdgeId: string | null;
  readonly hoveredPartId: string | null;
  readonly hoveredFaceId: string | null;
  readonly hoveredEdgeId: string | null;
}

export interface ViewportSnapshot {
  readonly ready: boolean;
  readonly softwareRenderer: boolean;
  readonly partCount: number;
  readonly triangleCount: number;
  readonly contextLost: boolean;
}

export interface ToolpathPreviewSegment {
  readonly kind: 'rapid' | 'plunge' | 'cut' | 'retract';
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
}

export interface ScalarFieldOverlayData {
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
  readonly displacementVectors: Float32Array;
  readonly values: Float32Array;
  readonly minValue: number;
  readonly maxValue: number;
  readonly deformationScale: number;
}
