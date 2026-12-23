import { useState } from 'react';
import { ChevronDown, Home, RotateCcw, RotateCw } from 'lucide-react';

export interface ViewCubeProps {
  /** Unit direction vector from target to camera (synced from 3D OrbitControls) */
  readonly cameraDirection: readonly [number, number, number];
  readonly projection?: 'perspective' | 'orthographic';
  readonly onSelectDirection: (dx: number, dy: number, dz: number) => void;
  readonly onRotateStep: (dAzimuthDeg: number, dPolarDeg: number) => void;
  readonly onHome: () => void;
  readonly onToggleProjection?: (mode: 'perspective' | 'orthographic') => void;
}

/**
 * Autodesk Fusion 360 Dark Theme ViewCube (Pohledová kostka)
 * - Interaktivní 3D orientační krychle s ostrými hranami (0px radius)
 * - Tmavé CAD stěny: HORNÍ, PŘEDNÍ, PRAVÝ, LEVÝ, ZADNÍ, DOLNÍ
 * - Domeček (Home) pro výchozí izometrický pohled
 * - Tlačítka pro rotaci o 90°
 * - Přepínač projekce Perspektiva / Ortografická
 */
export function ViewCube({
  cameraDirection,
  projection = 'perspective',
  onSelectDirection,
  onRotateStep,
  onHome,
  onToggleProjection,
}: ViewCubeProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dx, dy, dz] = cameraDirection;

  const yawDeg = (Math.atan2(dx, dz) * 180) / Math.PI;
  const pitchDeg = (Math.asin(Math.max(-1, Math.min(1, dy))) * 180) / Math.PI;

  const half = 28;
  const faces: ReadonlyArray<{
    readonly label: string;
    readonly title: string;
    readonly transform: string;
    readonly dir: readonly [number, number, number];
  }> = [
    { label: 'PŘEDNÍ', title: 'Pohled zepředu (Front)', transform: `translateZ(${half}px)`, dir: [0, 0.02, 1] },
    { label: 'ZADNÍ', title: 'Pohled zezadu (Back)', transform: `rotateY(180deg) translateZ(${half}px)`, dir: [0, 0.02, -1] },
    { label: 'PRAVÝ', title: 'Pohled zprava (Right)', transform: `rotateY(90deg) translateZ(${half}px)`, dir: [1, 0.02, 0] },
    { label: 'LEVÝ', title: 'Pohled zleva (Left)', transform: `rotateY(-90deg) translateZ(${half}px)`, dir: [-1, 0.02, 0] },
    { label: 'HORNÍ', title: 'Pohled shora (Top)', transform: `rotateX(90deg) translateZ(${half}px)`, dir: [0, 1, 0.01] },
    { label: 'DOLNÍ', title: 'Pohled zdola (Bottom)', transform: `rotateX(-90deg) translateZ(${half}px)`, dir: [0, -1, 0.01] },
  ];

  const presets: ReadonlyArray<{
    readonly label: string;
    readonly title: string;
    readonly dir: readonly [number, number, number];
  }> = [
    { label: 'ISO', title: 'Izometrický roh (Top-Front-Right)', dir: [0.72, 0.58, 0.85] },
    { label: 'P-H', title: 'Hrana Přední–Horní', dir: [0, 0.72, 0.72] },
    { label: 'Pr-P', title: 'Hrana Pravá–Přední', dir: [0.72, 0.1, 0.72] },
    { label: 'L-H', title: 'Hrana Levá–Horní', dir: [-0.72, 0.72, 0] },
  ];

  return (
    <div
      data-testid="viewcube"
      className="pointer-events-auto absolute top-3 right-4 z-30 flex flex-col items-end gap-1 select-none font-sans"
      aria-label="Pohledová kostka Fusion 360"
    >
      {/* Horní lištička ViewCube: Home, Rotace, Projekce */}
      <div className="flex items-center gap-1 bg-[#181b22]/90 p-0.5 shadow-md backdrop-blur border border-[#2d3340]">
        <button
          type="button"
          title="Výchozí izometrický pohled (Home)"
          onClick={onHome}
          className="cursor-pointer p-1 text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
        >
          <Home className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Otočit vlevo o 90°"
          onClick={() => onRotateStep(-90, 0)}
          className="cursor-pointer p-1 text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Otočit vpravo o 90°"
          onClick={() => onRotateStep(90, 0)}
          className="cursor-pointer p-1 text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>

        {/* Dropdown projekce */}
        {onToggleProjection && (
          <div className="relative">
            <button
              type="button"
              title="Přepnout perspektivní / ortografickou kameru"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex cursor-pointer items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-medium text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
            >
              <span>{projection === 'orthographic' ? 'ORTHO' : 'PERSP'}</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-1 w-36 border border-[#2d3340] bg-[#181b22] py-1 text-[11px] shadow-xl z-50">
                <button
                  type="button"
                  onClick={() => {
                    onToggleProjection('perspective');
                    setMenuOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between px-2.5 py-1 text-left hover:bg-[#20242d] hover:text-[#0098ff] ${
                    projection === 'perspective' ? 'font-semibold text-[#0098ff]' : 'text-[#cbd5e1]'
                  }`}
                >
                  Perspektiva
                  {projection === 'perspective' && <span>✓</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleProjection('orthographic');
                    setMenuOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between px-2.5 py-1 text-left hover:bg-[#20242d] hover:text-[#0098ff] ${
                    projection === 'orthographic' ? 'font-semibold text-[#0098ff]' : 'text-[#cbd5e1]'
                  }`}
                >
                  Ortografická
                  {projection === 'orthographic' && <span>✓</span>}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3D Kostka */}
      <div
        className="relative flex h-[82px] w-[82px] items-center justify-center"
        style={{ perspective: '360px' }}
      >
        <div
          className="relative h-[56px] w-[56px] transition-transform duration-100"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${-pitchDeg}deg) rotateY(${-yawDeg}deg)`,
          }}
        >
          {faces.map((face) => (
            <button
              key={face.label}
              type="button"
              title={face.title}
              onClick={() => onSelectDirection(face.dir[0], face.dir[1], face.dir[2])}
              style={{ transform: face.transform }}
              className="absolute inset-0 flex cursor-pointer items-center justify-center border border-[#3b4354] bg-[#20242d]/95 text-[9px] font-bold text-[#e2e8f0] shadow-inner transition-colors hover:bg-[#0098ff] hover:text-white"
            >
              {face.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rychlé předvolby rohů */}
      <div className="flex flex-wrap justify-end gap-1 text-[10px]">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            title={p.title}
            onClick={() => onSelectDirection(p.dir[0], p.dir[1], p.dir[2])}
            className="cursor-pointer border border-[#2d3340] bg-[#181b22]/90 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[#94a3b8] shadow-sm backdrop-blur hover:bg-[#20242d] hover:text-[#0098ff]"
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
