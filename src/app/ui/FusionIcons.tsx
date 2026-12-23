import type { SVGProps } from 'react';

export type FusionIconProps = SVGProps<SVGSVGElement> & {
  readonly size?: number;
  readonly active?: boolean;
};

/**
 * Autodesk Fusion 360 & AutoCAD Crisp Vector SVG Icons
 * Všechny ikony jsou přesné CAD vektory s čistými hranami.
 */

export function FusionIconLogo({ size = 18, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} {...props}>
      <polygon points="4,4 12,2 20,6 20,18 12,22 4,18" fill="#141820" stroke="#0098ff" strokeWidth="1.5" />
      <polygon points="12,2 20,6 12,10 4,6" fill="#0098ff" fillOpacity="0.4" />
      <line x1="12" y1="10" x2="12" y2="22" stroke="#0098ff" strokeWidth="1.5" />
      <polygon points="12,10 20,6 20,18 12,22" fill="#ff7f00" fillOpacity="0.3" />
      <path d="M7 8 L17 8 L17 11 L10 11 L10 13 L15 13 L15 15 L10 15 L10 19 L7 19 Z" fill="#ffffff" />
    </svg>
  );
}

export function FusionIconSolid({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <polygon points="8,1 15,4.5 8,8 1,4.5" fill="#0098ff" fillOpacity="0.35" stroke="#0098ff" strokeWidth="1.2" strokeLinejoin="miter" />
      <polygon points="1,4.5 8,8 8,15 1,11.5" fill="#1e293b" stroke="#3b82f6" strokeWidth="1.2" strokeLinejoin="miter" />
      <polygon points="15,4.5 8,8 8,15 15,11.5" fill="#334155" stroke="#60a5fa" strokeWidth="1.2" strokeLinejoin="miter" />
    </svg>
  );
}

export function FusionIconSurface({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M2 13 C4 5, 8 11, 14 3" stroke="#ff7f00" strokeWidth="1.8" strokeLinecap="square" />
      <path d="M2 13 C7 11, 9 7, 14 3 L14 8 C9 12, 7 16, 2 13 Z" fill="#ff7f00" fillOpacity="0.25" />
      <circle cx="2" cy="13" r="1.5" fill="#ffffff" />
      <circle cx="14" cy="3" r="1.5" fill="#ffffff" />
    </svg>
  );
}

export function FusionIconSheetMetal({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <polygon points="1,11 6,11 11,3 15,3 15,5 12,5 7,13 1,13" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.2" />
      <line x1="6" y1="11" x2="8" y2="13" stroke="#0098ff" strokeWidth="1.2" strokeDasharray="1 1" />
    </svg>
  );
}

export function FusionIconManufacture({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="6" y="1" width="4" height="6" fill="#64748b" stroke="#94a3b8" strokeWidth="1" />
      <polygon points="5,7 11,7 9.5,12 6.5,12" fill="#0098ff" stroke="#38bdf8" strokeWidth="1" />
      <path d="M8 12 L8 15 M5 15 L11 15" stroke="#ef4444" strokeWidth="1.2" />
      <circle cx="8" cy="15" r="1" fill="#ef4444" />
    </svg>
  );
}

export function FusionIconInspect({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <line x1="1" y1="3" x2="1" y2="13" stroke="#38bdf8" strokeWidth="1.5" />
      <line x1="15" y1="3" x2="15" y2="13" stroke="#38bdf8" strokeWidth="1.5" />
      <line x1="1" y1="8" x2="15" y2="8" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="2 1" />
      <polygon points="4,6 1,8 4,10" fill="#38bdf8" />
      <polygon points="12,6 15,8 12,10" fill="#38bdf8" />
    </svg>
  );
}

export function FusionIconSketch({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="2" y="2" width="12" height="12" stroke="#22c55e" strokeWidth="1.2" strokeDasharray="2 2" fill="#22c55e" fillOpacity="0.08" />
      <polygon points="14,2 10,6 8,4 12,0" fill="#f59e0b" />
      <circle cx="8" cy="8" r="2" fill="#ef4444" />
    </svg>
  );
}

export function FusionIconExtrude({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="2" y="8" width="12" height="6" fill="#1e293b" stroke="#0098ff" strokeWidth="1.2" />
      <line x1="8" y1="8" x2="8" y2="2" stroke="#0098ff" strokeWidth="1.6" />
      <polygon points="6,4 8,1 10,4" fill="#0098ff" />
    </svg>
  );
}

export function FusionIconMiterCut({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <polygon points="1,14 1,5 10,5 14,1 14,14" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
      <line x1="2" y1="14" x2="13" y2="3" stroke="#f59e0b" strokeWidth="1.8" />
      <text x="3" y="11" fill="#f59e0b" fontSize="7" fontWeight="bold">45°</text>
    </svg>
  );
}

export function FusionIconButtCut({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="2" y="2" width="12" height="12" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.2" />
      <line x1="8" y1="2" x2="8" y2="14" stroke="#0098ff" strokeWidth="1.8" />
      <text x="9" y="10" fill="#0098ff" fontSize="7" fontWeight="bold">90°</text>
    </svg>
  );
}

export function FusionIconMilling({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="1" y="8" width="14" height="7" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
      <rect x="5" y="8" width="6" height="4" fill="#a855f7" fillOpacity="0.4" stroke="#a855f7" strokeWidth="1.2" />
      <line x1="8" y1="1" x2="8" y2="7" stroke="#cbd5e1" strokeWidth="2" />
      <polygon points="6,6 10,6 8,8" fill="#a855f7" />
    </svg>
  );
}

export function FusionIconGasket({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M3 2 C7 2, 7 8, 12 8 C14 8, 14 14, 12 14 C7 14, 7 8, 3 8 Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.4" />
      <circle cx="8" cy="8" r="1.5" fill="#38bdf8" />
    </svg>
  );
}

export function FusionIconCleat({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M2 2 L6 2 L6 10 L14 10 L14 14 L2 14 Z" fill="#64748b" stroke="#94a3b8" strokeWidth="1.2" />
      <circle cx="4" cy="4" r="1" fill="#0098ff" />
      <circle cx="12" cy="12" r="1" fill="#0098ff" />
    </svg>
  );
}

export function FusionIconHardwareLock({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="5" y="1" width="6" height="14" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
      <circle cx="8" cy="5" r="1.5" fill="#f59e0b" />
      <polygon points="11,9 14,9 13,11 11,11" fill="#f59e0b" />
      <polygon points="11,12 14,12 13,14 11,14" fill="#f59e0b" />
    </svg>
  );
}

export function FusionIconComponent({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="1" y="5" width="9" height="9" fill="#1e293b" stroke="#0098ff" strokeWidth="1.2" />
      <rect x="6" y="1" width="9" height="9" fill="#334155" stroke="#38bdf8" strokeWidth="1.2" />
    </svg>
  );
}

export function FusionIconJoint({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <circle cx="5" cy="8" r="3.5" stroke="#22c55e" strokeWidth="1.4" />
      <circle cx="11" cy="8" r="3.5" stroke="#0098ff" strokeWidth="1.4" />
      <line x1="5" y1="8" x2="11" y2="8" stroke="#ffffff" strokeWidth="1.2" />
    </svg>
  );
}

export function FusionIconOrigin({ size = 16, className = '', ...props }: FusionIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <circle cx="8" cy="8" r="2" fill="#ffffff" />
      <line x1="8" y1="8" x2="15" y2="8" stroke="#ef4444" strokeWidth="1.6" />
      <line x1="8" y1="8" x2="8" y2="1" stroke="#22c55e" strokeWidth="1.6" />
      <line x1="8" y1="8" x2="3" y2="13" stroke="#3b82f6" strokeWidth="1.6" />
    </svg>
  );
}
