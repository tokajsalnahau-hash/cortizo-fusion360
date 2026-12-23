import { useState } from 'react';
import {
  Camera,
  Check,
  Grid3x3,
  Hand,
  Maximize2,
  Monitor,
  MousePointer2,
  Orbit,
  Search,
} from 'lucide-react';
import type { CameraProjectionMode, DisplayStyle } from '../../render/FusionSceneManager';

export interface NavigationBarProps {
  readonly displayStyle: DisplayStyle;
  readonly onChangeDisplayStyle: (style: DisplayStyle) => void;
  readonly cameraMode?: CameraProjectionMode;
  readonly onChangeCameraMode?: (mode: CameraProjectionMode) => void;
  readonly showDimensions?: boolean;
  readonly onToggleDimensions?: () => void;
  readonly showCenterOfMass?: boolean;
  readonly onToggleCenterOfMass?: () => void;
  readonly showJointMarkers?: boolean;
  readonly onToggleJointMarkers?: () => void;
  readonly onZoomExtents: () => void;
  readonly showGrid: boolean;
  readonly onToggleGrid: () => void;
  readonly snapEnabled: boolean;
  readonly onToggleSnap: () => void;
  readonly onSetHomeView: () => void;
  readonly onChangeNavMode?: (mode: 'orbit' | 'pan' | 'zoom') => void;
  readonly onLookAt?: () => void;
}

/**
 * Autodesk Fusion 360 Dark Theme Navigation & Display Settings Bar
 * Ostré hrany (0px border-radius), tmavá lišta (#181b22, border #2d3340)
 * Obsahuje: Orbit, Look At, Pan, Zoom, Fit (F), Display Settings (Visual Style, Camera, Object Visibility), Grid & Snaps
 */
export function NavigationBar(props: NavigationBarProps) {
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
  const [activeNavTool, setActiveNavTool] = useState<'orbit' | 'lookAt' | 'pan' | 'zoom'>('orbit');

  const activeCameraMode: CameraProjectionMode = props.cameraMode ?? 'perspective';

  return (
    <div
      data-testid="navigation-pill"
      className="pointer-events-auto absolute bottom-11 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 border border-[#2d3340] bg-[#181b22]/95 px-2 py-1 shadow-xl backdrop-blur-md select-none text-xs text-[#cbd5e1] font-sans"
    >
      {/* Orbit */}
      <button
        type="button"
        title="Orbit (Otáčení pohledu levým tlačítkem)"
        onClick={() => {
          setActiveNavTool('orbit');
          props.onChangeNavMode?.('orbit');
        }}
        className={`flex h-7 w-7 cursor-pointer items-center justify-center transition-colors ${
          activeNavTool === 'orbit'
            ? 'bg-[#0098ff] text-white shadow-xs'
            : 'text-[#94a3b8] hover:bg-[#20242d] hover:text-[#0098ff]'
        }`}
      >
        <Orbit className="h-4 w-4" />
      </button>

      {/* Look At */}
      <button
        type="button"
        title="Look At (Zaměřit vybraný díl nebo čelní pohled)"
        onClick={() => {
          setActiveNavTool('lookAt');
          if (props.onLookAt) props.onLookAt();
          else props.onSetHomeView();
        }}
        className={`flex h-7 w-7 cursor-pointer items-center justify-center transition-colors ${
          activeNavTool === 'lookAt'
            ? 'bg-[#0098ff] text-white shadow-xs'
            : 'text-[#94a3b8] hover:bg-[#20242d] hover:text-[#0098ff]'
        }`}
      >
        <MousePointer2 className="h-4 w-4" />
      </button>

      {/* Pan */}
      <button
        type="button"
        title="Pan (Posun pohledu levým tlačítkem)"
        onClick={() => {
          setActiveNavTool('pan');
          props.onChangeNavMode?.('pan');
        }}
        className={`flex h-7 w-7 cursor-pointer items-center justify-center transition-colors ${
          activeNavTool === 'pan'
            ? 'bg-[#0098ff] text-white shadow-xs'
            : 'text-[#94a3b8] hover:bg-[#20242d] hover:text-[#0098ff]'
        }`}
      >
        <Hand className="h-4 w-4" />
      </button>

      {/* Zoom */}
      <button
        type="button"
        title="Zoom (Přiblížení tažením levým tlačítkem)"
        onClick={() => {
          setActiveNavTool('zoom');
          props.onChangeNavMode?.('zoom');
        }}
        className={`flex h-7 w-7 cursor-pointer items-center justify-center transition-colors ${
          activeNavTool === 'zoom'
            ? 'bg-[#0098ff] text-white shadow-xs'
            : 'text-[#94a3b8] hover:bg-[#20242d] hover:text-[#0098ff]'
        }`}
      >
        <Search className="h-4 w-4" />
      </button>

      {/* Fit View (F) */}
      <button
        type="button"
        title="Fit (Přizpůsobit pohled celému modelu - klávesa F)"
        onClick={props.onZoomExtents}
        className="flex h-7 w-7 cursor-pointer items-center justify-center text-[#94a3b8] hover:bg-[#20242d] hover:text-[#0098ff]"
      >
        <Maximize2 className="h-4 w-4" />
      </button>

      {/* Svislý oddělovač */}
      <div className="mx-0.5 h-4 w-[1px] bg-[#2d3340]" />

      {/* Display Settings Menu (Monitor Icon) */}
      <div className="relative">
        <button
          type="button"
          title="Display Settings (Vizuální styl, Kamera, Viditelnost prvků)"
          onClick={() => setDisplayMenuOpen((o) => !o)}
          className={`flex h-7 cursor-pointer items-center gap-1 px-2 text-[10.5px] font-medium text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff] ${
            displayMenuOpen ? 'bg-[#20242d] text-[#0098ff]' : ''
          }`}
        >
          <Monitor className="h-3.5 w-3.5" />
          <span>Display Settings</span>
        </button>

        {displayMenuOpen && (
          <div className="absolute bottom-9 left-1/2 -translate-x-1/2 w-64 border border-[#2d3340] bg-[#14161c] p-1.5 text-[11px] shadow-2xl z-50 space-y-2">
            {/* 1. Visual Style */}
            <div>
              <div className="px-2 py-0.5 font-bold text-[10px] uppercase tracking-wider text-[#64748b]">
                Visual Style (Styl zobrazení)
              </div>
              {(
                [
                  { id: 'shaded-edges', label: 'Shaded with Visible Edges Only' },
                  { id: 'hidden-line', label: 'Shaded with Hidden Edges (Rentgen)' },
                  { id: 'wireframe', label: 'Wireframe (Drátový model)' },
                  { id: 'shaded', label: 'Shaded (Pouze stínovaný)' },
                ] as const
              ).map((style) => (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => props.onChangeDisplayStyle(style.id)}
                  className={`flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left hover:bg-[#20242d] hover:text-[#0098ff] ${
                    props.displayStyle === style.id ? 'font-semibold text-[#0098ff]' : 'text-[#cbd5e1]'
                  }`}
                >
                  <span>{style.label}</span>
                  {props.displayStyle === style.id && <Check className="h-3 w-3" />}
                </button>
              ))}
            </div>

            <div className="border-t border-[#242934]" />

            {/* 2. Camera Mode */}
            <div>
              <div className="flex items-center gap-1 px-2 py-0.5 font-bold text-[10px] uppercase tracking-wider text-[#64748b]">
                <Camera className="h-3 w-3" />
                <span>Camera (Kamera)</span>
              </div>
              {(
                [
                  { id: 'perspective', label: 'Perspective (Perspektivní)' },
                  { id: 'orthographic', label: 'Orthographic (Ortografická)' },
                  { id: 'perspective-ortho-faces', label: 'Perspective with Ortho Faces' },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => props.onChangeCameraMode?.(cam.id)}
                  className={`flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left hover:bg-[#20242d] hover:text-[#0098ff] ${
                    activeCameraMode === cam.id ? 'font-semibold text-[#0098ff]' : 'text-[#cbd5e1]'
                  }`}
                >
                  <span>{cam.label}</span>
                  {activeCameraMode === cam.id && <Check className="h-3 w-3" />}
                </button>
              ))}
            </div>

            <div className="border-t border-[#242934]" />

            {/* 3. Object Visibility */}
            <div>
              <div className="px-2 py-0.5 font-bold text-[10px] uppercase tracking-wider text-[#64748b]">
                Object Visibility
              </div>
              <button
                type="button"
                onClick={() => props.onToggleDimensions?.()}
                className="flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#20242d]"
              >
                <span>Kóty a 3D táhla (Dimensions)</span>
                <span className="font-mono text-[10px] text-[#0098ff]">
                  {props.showDimensions !== false ? 'ZAP' : 'VYP'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => props.onToggleJointMarkers?.()}
                className="flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#20242d]"
              >
                <span>Body spojů (Joints)</span>
                <span className="font-mono text-[10px] text-[#0098ff]">
                  {props.showJointMarkers ? 'ZAP' : 'VYP'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => props.onToggleCenterOfMass?.()}
                className="flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#20242d]"
              >
                <span>Těžiště modelu (Center of Mass)</span>
                <span className="font-mono text-[10px] text-[#0098ff]">
                  {props.showCenterOfMass ? 'ZAP' : 'VYP'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Grid & Snaps */}
      <button
        type="button"
        title={props.showGrid ? 'Skrýt podlahovou mřížku' : 'Zobrazit podlahovou mřížku'}
        onClick={props.onToggleGrid}
        className={`flex h-7 cursor-pointer items-center gap-1 px-2 text-[10.5px] font-medium transition-colors ${
          props.showGrid
            ? 'bg-[#0098ff]/20 text-[#0098ff] font-semibold border border-[#0098ff]/40'
            : 'text-[#94a3b8] hover:bg-[#20242d]'
        }`}
      >
        <Grid3x3 className="h-3.5 w-3.5" />
        <span>Mřížka</span>
      </button>

      <button
        type="button"
        title="Přichytávání ke kótám (Snap)"
        onClick={props.onToggleSnap}
        className={`flex h-7 cursor-pointer items-center px-2 text-[10.5px] font-medium transition-colors ${
          props.snapEnabled
            ? 'bg-[#0098ff]/20 text-[#0098ff] font-semibold border border-[#0098ff]/40'
            : 'text-[#64748b] hover:bg-[#20242d]'
        }`}
      >
        <span>SNAP {props.snapEnabled ? 'ON' : 'OFF'}</span>
      </button>
    </div>
  );
}
