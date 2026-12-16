import React from 'react';
import {
  FRONT_DOOR_POS,
  MAP_BOUNDS,
  MINIMAP_SEGMENTS,
  RELICS,
  WARDROBES,
  WELL_POS,
} from '../game/mapData';
import type { BellCue, ObjectiveStage, RelicId } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  collected: RelicId[];
  stage: ObjectiveStage;
  danger: number;
  bellCues: BellCue[];
  hiding: boolean;
}

const PAD = 1.6;
const VB_X = MAP_BOUNDS.minX - PAD;
const VB_Y = MAP_BOUNDS.minZ - PAD;
const VB_W = MAP_BOUNDS.maxX - MAP_BOUNDS.minX + PAD * 2;
const VB_H = MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ + PAD * 2;

export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerYaw,
  collected,
  stage,
  danger,
  bellCues,
  hiding,
}) => {
  // Player forward is (-sin(yaw), -cos(yaw)); in SVG, +Y is +Z (south), -Y is -Z (north)
  const deg = (-playerYaw * 180) / Math.PI;
  const glitch = danger > 0.62;
  const jitterX = glitch ? Math.sin(playerX * 19 + danger * 40) * 1.4 : 0;

  return (
    <div
      className="relative w-[92px] h-[116px] lg:w-[118px] lg:h-[148px] rounded-md border overflow-hidden bg-black/75 transition-colors duration-300 pointer-events-none"
      style={{
        background: 'rgba(12, 11, 9, 0.72)',
        borderColor: glitch ? 'rgba(190, 48, 38, 0.68)' : 'rgba(182, 152, 102, 0.32)',
        boxShadow: glitch
          ? '0 0 18px rgba(170, 28, 22, 0.38), inset 0 0 14px rgba(120, 16, 12, 0.35)'
          : '0 4px 16px rgba(0, 0, 0, 0.6), inset 0 0 12px rgba(0, 0, 0, 0.65)',
        transform: `translateX(${jitterX}px)`,
      }}
      aria-label="Rancangan rumah"
    >
      <svg
        viewBox={`${VB_X} ${VB_Y} ${VB_W} ${VB_H}`}
        className="w-full h-full"
        style={{ opacity: glitch ? 0.68 : 0.94 }}
      >
        {/* Courtyard subtle cool tint */}
        <rect
          x={MAP_BOUNDS.minX}
          y={MAP_BOUNDS.minZ}
          width={MAP_BOUNDS.maxX - MAP_BOUNDS.minX}
          height={-14.0 - MAP_BOUNDS.minZ}
          fill="rgba(56, 86, 112, 0.16)"
        />
        {/* Interior warm sepia tint */}
        <rect
          x={MAP_BOUNDS.minX}
          y={-14.0}
          width={MAP_BOUNDS.maxX - MAP_BOUNDS.minX}
          height={MAP_BOUNDS.maxZ + 14.0}
          fill="rgba(128, 102, 68, 0.12)"
        />
        {/* Subtle highlight for the 6 interconnected hallways */}
        <rect x={-3.0} y={-10.8} width={6.0} height={24.8} fill="rgba(218, 184, 128, 0.08)" />
        <rect x={-18.0} y={-14.0} width={42.0} height={3.2} fill="rgba(156, 186, 224, 0.08)" />
        <rect x={-14.8} y={-1.8} width={11.8} height={3.6} fill="rgba(218, 184, 128, 0.08)" />
        <rect x={3.0} y={-1.8} width={11.8} height={3.6} fill="rgba(218, 184, 128, 0.08)" />
        <rect x={18.0} y={-1.8} width={6.0} height={3.6} fill="rgba(218, 184, 128, 0.08)" />
        <rect x={-18.0} y={-10.8} width={3.2} height={24.8} fill="rgba(218, 184, 128, 0.06)" />
        <rect x={14.8} y={-10.8} width={3.2} height={24.8} fill="rgba(218, 184, 128, 0.06)" />
        <rect x={18.0} y={1.8} width={6.0} height={12.2} fill="rgba(218, 184, 128, 0.06)" />
        <rect x={18.0} y={-10.8} width={6.0} height={9.0} fill="rgba(218, 184, 128, 0.06)" />

        {/* Walls & windows */}
        {MINIMAP_SEGMENTS.map((s, i) => (
          <line
            key={i}
            x1={s.x1}
            y1={s.z1}
            x2={s.x2}
            y2={s.z2}
            stroke={
              s.kind === 'window'
                ? 'rgba(120, 168, 208, 0.5)'
                : s.kind === 'courtyard'
                ? 'rgba(130, 148, 122, 0.62)'
                : 'rgba(206, 184, 142, 0.72)'
            }
            strokeWidth={s.kind === 'window' ? 0.35 : 0.55}
            strokeDasharray={s.kind === 'window' ? '0.6 0.5' : undefined}
            strokeLinecap="square"
          />
        ))}

        {/* Hiding wardrobes (small subtle teal-ivory rectangles) */}
        {WARDROBES.map((w) => (
          <rect
            key={w.id}
            x={w.x - 0.58}
            y={w.z - 0.58}
            width={1.16}
            height={1.16}
            fill="rgba(132, 168, 186, 0.45)"
            stroke="rgba(195, 220, 232, 0.65)"
            strokeWidth={0.22}
          />
        ))}

        {/* Cursed Well */}
        <circle
          cx={WELL_POS.x}
          cy={WELL_POS.z}
          r={stage === 'well' ? 1.35 : 0.95}
          fill={stage === 'well' ? 'rgba(255, 92, 48, 0.35)' : 'rgba(90, 140, 180, 0.22)'}
          stroke={stage === 'well' ? '#ff7444' : 'rgba(138, 184, 218, 0.6)'}
          strokeWidth={stage === 'well' ? 0.55 : 0.32}
        />
        {stage === 'well' && (
          <circle
            cx={WELL_POS.x}
            cy={WELL_POS.z}
            r={2.2}
            fill="none"
            stroke="#ff7444"
            strokeWidth={0.35}
            opacity={0.75}
          />
        )}

        {/* Front Door */}
        <line
          x1={FRONT_DOOR_POS.x - 1.2}
          y1={FRONT_DOOR_POS.z}
          x2={FRONT_DOOR_POS.x + 1.2}
          y2={FRONT_DOOR_POS.z}
          stroke={stage === 'escape' ? '#6ef2a4' : '#b83c30'}
          strokeWidth={stage === 'escape' ? 1.25 : 0.75}
        />

        {/* Uncollected Relics */}
        {RELICS.map((r) => {
          if (collected.includes(r.id)) return null;
          return (
            <g key={r.id}>
              <circle cx={r.x} cy={r.z} r={1.25} fill="rgba(245, 185, 66, 0.22)" />
              <circle cx={r.x} cy={r.z} r={0.62} fill="#f6c254" />
            </g>
          );
        })}

        {/* Amena's brass-bell echo ripples */}
        {bellCues.map((c) => (
          <circle
            key={c.id}
            cx={c.x}
            cy={c.z}
            r={0.8 + c.age * 5.2}
            fill="none"
            stroke="#e04838"
            strokeWidth={0.42}
            opacity={Math.max(0, (1 - c.age) * 0.9)}
          />
        ))}

        {/* Player marker & vision cone */}
        <g transform={`translate(${playerX}, ${playerZ}) rotate(${deg})`}>
          <polygon
            points="0,0 -2.1,-4.2 2.1,-4.2"
            fill={hiding ? 'rgba(130, 195, 220, 0.16)' : 'rgba(255, 240, 200, 0.24)'}
          />
          <polygon
            points="0,-1.15 -0.8,0.85 0,0.45 0.8,0.85"
            fill={hiding ? '#9ad8ee' : '#fff5dc'}
          />
        </g>
      </svg>

      {/* Subtle red interference scanlines when Amena is very near */}
      {glitch && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'repeating-linear-gradient(0deg, rgba(185,25,20,0.18) 0px, rgba(185,25,20,0.18) 1px, transparent 1px, transparent 3px)',
          }}
        />
      )}
    </div>
  );
};
