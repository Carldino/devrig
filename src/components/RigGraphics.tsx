'use client';

import type { DragEvent } from 'react';
import type { HardwarePart, PartCategory } from '@/types/hardware';

export interface RigLayerProps {
  part?: HardwarePart | null;
  isPowered?: boolean;
  hasError?: boolean;
  isSelected?: boolean;
  isHovered?: boolean;
}

/**
 * Reusable high-detail 9-blade axial cooling fan rotor in SVG coordinates.
 */
function AxialFanAssembly({
  cx,
  cy,
  radius,
  spinning = false,
  slow = false,
  accentColor = '#10b981',
  showWireGrille = false,
}: {
  cx: number;
  cy: number;
  radius: number;
  spinning?: boolean;
  slow?: boolean;
  accentColor?: string;
  showWireGrille?: boolean;
}) {
  const bladeCount = 9;
  const innerHub = radius * 0.3;
  const outerTip = radius * 0.9;

  return (
    <g>
      {/* Fan Shroud Cavity */}
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        fill="#070a0f"
        stroke="#273244"
        strokeWidth="2"
      />
      <circle
        cx={cx}
        cy={cy}
        r={radius - 3}
        fill="none"
        stroke="#151d2a"
        strokeWidth="1.5"
      />

      {/* Curved 9-Blade Impeller */}
      <g
        className={
          spinning
            ? slow
              ? 'animate-rig-fan-slow'
              : 'animate-rig-fan'
            : undefined
        }
      >
        {Array.from({ length: bladeCount }).map((_, idx) => {
          const angle = (idx * 360) / bladeCount;
          return (
            <path
              key={idx}
              d={`M ${cx} ${cy - innerHub * 0.6}
                  C ${cx + radius * 0.28} ${cy - radius * 0.45},
                    ${cx + radius * 0.36} ${cy - outerTip * 0.85},
                    ${cx + radius * 0.08} ${cy - outerTip}
                  C ${cx - radius * 0.14} ${cy - outerTip * 0.95},
                    ${cx - radius * 0.16} ${cy - radius * 0.48},
                    ${cx - radius * 0.05} ${cy - innerHub * 0.6} Z`}
              fill="url(#rig-fan-blade-grad)"
              stroke="#3b4963"
              strokeWidth="0.6"
              transform={`rotate(${angle} ${cx} ${cy})`}
            />
          );
        })}

        {/* Central Brushless Motor Hub */}
        <circle
          cx={cx}
          cy={cy}
          r={innerHub}
          fill="url(#rig-metal-dark)"
          stroke="#475569"
          strokeWidth="1.2"
        />
        <circle
          cx={cx}
          cy={cy}
          r={innerHub * 0.48}
          fill="none"
          stroke={spinning ? accentColor : '#64748b'}
          strokeWidth="1.4"
        />
      </g>

      {/* Optional Circular PSU Wire Fan Grille */}
      {showWireGrille && (
        <g pointerEvents="none" opacity="0.82">
          <line
            x1={cx - radius * 0.88}
            y1={cy - radius * 0.88}
            x2={cx + radius * 0.88}
            y2={cy + radius * 0.88}
            stroke="#475569"
            strokeWidth="1.4"
          />
          <line
            x1={cx + radius * 0.88}
            y1={cy - radius * 0.88}
            x2={cx - radius * 0.88}
            y2={cy + radius * 0.88}
            stroke="#475569"
            strokeWidth="1.4"
          />
          {[0.38, 0.62, 0.85].map((scale) => (
            <circle
              key={scale}
              cx={cx}
              cy={cy}
              r={radius * scale}
              fill="none"
              stroke="#64748b"
              strokeWidth="1.2"
            />
          ))}
        </g>
      )}
    </g>
  );
}

/**
 * Side-profile case airflow fan (for front intake stack & rear exhaust wall).
 */
function SideProfileCaseFan({
  x,
  y,
  width,
  height,
  spinning = false,
  ledColor = '#34d399',
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  spinning?: boolean;
  ledColor?: string;
}) {
  const cx = x + width / 2;
  const cy = y + height / 2;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx="5"
        fill="#131a26"
        stroke="#2c394e"
        strokeWidth="1.5"
      />
      {/* Perspective Elliptical Rotor Aperture */}
      <ellipse
        cx={cx}
        cy={cy}
        rx={width * 0.34}
        ry={height * 0.43}
        fill="#070a10"
        stroke={spinning ? ledColor : '#253142'}
        strokeWidth="1.3"
        opacity={spinning ? 0.95 : 0.7}
      />
      {/* Angled Blade Louvers */}
      {[-0.3, -0.15, 0, 0.15, 0.3].map((offset, idx) => (
        <ellipse
          key={idx}
          cx={cx}
          cy={cy + height * offset}
          rx={width * 0.26}
          ry={4.5}
          fill={spinning ? '#94a3b8' : '#475569'}
          opacity={spinning ? 0.55 : 0.75}
        />
      ))}
      {/* Motor Stator Frame & Hub */}
      <rect
        x={cx - 4}
        y={cy - 8}
        width="8"
        height="16"
        rx="3"
        fill="#293548"
        stroke="#64748b"
        strokeWidth="0.8"
      />
      {/* Corner Mounting Screws */}
      <circle cx={x + 5} cy={y + 6} r="1.6" fill="#64748b" />
      <circle cx={x + width - 5} cy={y + 6} r="1.6" fill="#64748b" />
      <circle cx={x + 5} cy={y + height - 6} r="1.6" fill="#64748b" />
      <circle cx={x + width - 5} cy={y + height - 6} r="1.6" fill="#64748b" />
    </g>
  );
}

/**
 * Shared SVG linear & radial gradients for metallic hardware textures.
 */
export function RigSvgDefs() {
  return (
    <defs>
      <linearGradient id="rig-chassis-steel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#232d3f" />
        <stop offset="50%" stopColor="#161d29" />
        <stop offset="100%" stopColor="#0e131c" />
      </linearGradient>
      <linearGradient id="rig-chamber-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#0b0f17" />
        <stop offset="100%" stopColor="#070a10" />
      </linearGradient>
      <linearGradient id="rig-metal-light" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#f1f5f9" />
        <stop offset="45%" stopColor="#cbd5e1" />
        <stop offset="100%" stopColor="#64748b" />
      </linearGradient>
      <linearGradient id="rig-metal-dark" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="100%" stopColor="#141b26" />
      </linearGradient>
      <linearGradient id="rig-fan-blade-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#64748b" />
        <stop offset="100%" stopColor="#1e293b" />
      </linearGradient>
      <linearGradient id="rig-copper-pipe" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#92400e" />
        <stop offset="45%" stopColor="#f59e0b" />
        <stop offset="80%" stopColor="#d97706" />
        <stop offset="100%" stopColor="#78350f" />
      </linearGradient>
      <linearGradient id="rig-pcb-surface" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#121a27" />
        <stop offset="55%" stopColor="#0d1420" />
        <stop offset="100%" stopColor="#0a1019" />
      </linearGradient>
      <linearGradient id="rig-rgb-spectrum" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#34d399" />
        <stop offset="50%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#a855f7" />
      </linearGradient>
      <filter id="rig-led-glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="3.5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  );
}

/**
 * 1. Detailed 2D Dark Steel Mid-Tower PC Case Interior (880x680 master coordinates).
 */
export function DetailedPCChassis({
  part,
  isPowered = false,
  hasError = false,
}: RigLayerProps) {
  const isWoodFront = Boolean(part?.id.includes('north'));
  const isItx = part?.formFactor === 'ITX';
  const powerLed = !isPowered ? '#475569' : hasError ? '#f43f5e' : '#34d399';

  return (
    <g>
      {/* Machined Aluminum & Rubber Anti-Vibration Case Feet */}
      <g>
        <rect
          x="104"
          y="632"
          width="74"
          height="16"
          rx="4"
          fill="url(#rig-metal-dark)"
          stroke="#334155"
          strokeWidth="1.2"
        />
        <rect x="114" y="646" width="54" height="6" rx="2" fill="#05070b" />
        <rect
          x="702"
          y="632"
          width="74"
          height="16"
          rx="4"
          fill="url(#rig-metal-dark)"
          stroke="#334155"
          strokeWidth="1.2"
        />
        <rect x="712" y="646" width="54" height="6" rx="2" fill="#05070b" />
      </g>

      {/* Outer Anodized Steel Mid-Tower Frame */}
      <rect
        x="52"
        y="24"
        width="776"
        height="610"
        rx="16"
        fill="url(#rig-chassis-steel)"
        stroke="#38475f"
        strokeWidth="2.5"
      />
      {/* Inner Beveled Lip */}
      <rect
        x="62"
        y="34"
        width="756"
        height="590"
        rx="11"
        fill="none"
        stroke="#0b0f17"
        strokeWidth="2"
      />

      {/* Top Front I/O Cluster & Illuminated Power Button */}
      <rect
        x="668"
        y="27"
        width="126"
        height="13"
        rx="4"
        fill="#0b1018"
        stroke="#273244"
      />
      <circle
        cx="684"
        cy="33.5"
        r="4"
        fill={powerLed}
        filter={isPowered ? 'url(#rig-led-glow)' : undefined}
      />
      <rect x="700" y="31" width="18" height="4" rx="1" fill="#1d4ed8" />
      <rect x="724" y="31" width="18" height="4" rx="1" fill="#334155" />
      <rect x="748" y="31.5" width="11" height="3" rx="1.5" fill="#475569" />
      <circle cx="772" cy="33.5" r="2.2" fill="#475569" />

      {/* Main Interior Dark Chamber */}
      <rect
        x="72"
        y="46"
        width="736"
        height="566"
        rx="8"
        fill="url(#rig-chamber-bg)"
        stroke="#1e2736"
        strokeWidth="1.5"
      />

      {/* Top Radiator / Exhaust Honeycomb Mesh Ceiling */}
      <rect
        x="156"
        y="47"
        width="516"
        height="16"
        fill="#0d131d"
        stroke="#1d2738"
      />
      {Array.from({ length: 28 }).map((_, idx) => (
        <rect
          key={`ceil-${idx}`}
          x={168 + idx * 18}
          y={51}
          width="10"
          height="8"
          rx="2"
          fill="#06080d"
        />
      ))}

      {/* Recessed Motherboard Standoff Tray */}
      <rect
        x="138"
        y="76"
        width={isItx ? 350 : 434}
        height={isItx ? 300 : 392}
        rx="8"
        fill="#0d131d"
        stroke="#1f2a3c"
        strokeWidth="1.5"
      />
      {/* CPU Cooler Backplate Service Cutout */}
      <rect
        x="266"
        y="138"
        width="136"
        height="122"
        rx="10"
        fill="#070a10"
        stroke="#1b2434"
        strokeWidth="1.5"
      />
      {/* 9 Brass Hex Motherboard Standoffs */}
      {[
        [154, 92],
        [354, 92],
        [552, 92],
        [154, 268],
        [354, 268],
        [552, 268],
        [154, 448],
        [354, 448],
        [552, 448],
      ].map(([sx, sy], idx) => (
        <g key={`standoff-${idx}`}>
          <circle
            cx={sx}
            cy={sy}
            r="4.2"
            fill="#d97706"
            stroke="#78350f"
            strokeWidth="1"
          />
          <circle cx={sx} cy={sy} r="1.8" fill="#090d14" />
        </g>
      ))}

      {/* Dual Vertical Rubber Cable-Routing Grommets */}
      {[124, 272].map((gy) => (
        <g key={`grommet-${gy}`}>
          <rect
            x="584"
            y={gy}
            width="32"
            height="112"
            rx="10"
            fill="#06080d"
            stroke="#263246"
            strokeWidth="2"
          />
          <line
            x1="600"
            y1={gy + 10}
            x2="600"
            y2={gy + 102}
            stroke="#161e2b"
            strokeWidth="2"
          />
          {Array.from({ length: 5 }).map((_, flap) => (
            <line
              key={flap}
              x1="590"
              y1={gy + 20 + flap * 18}
              x2="610"
              y2={gy + 20 + flap * 18}
              stroke="#1a2332"
              strokeWidth="1.5"
            />
          ))}
        </g>
      ))}

      {/* Right-Side 2.5" SSD Mounting Sleds & Airflow Wall */}
      <rect
        x="634"
        y="86"
        width="96"
        height="374"
        rx="8"
        fill="#0b1018"
        stroke="#1b2434"
      />
      {[110, 260].map((by, idx) => (
        <g key={`ssd-sled-${by}`}>
          <rect
            x="646"
            y={by}
            width="72"
            height="112"
            rx="6"
            fill="#0e1520"
            stroke="#233044"
            strokeDasharray="4 3"
          />
          <text
            x="682"
            y={by + 58}
            textAnchor="middle"
            fill="#334155"
            fontSize="9"
            fontFamily="var(--font-jetbrains-mono), monospace"
          >
            2.5&quot; BAY 0{idx + 1}
          </text>
        </g>
      ))}

      {/* Rear 120mm Exhaust Fan (Upper-Left Chassis Wall) */}
      <SideProfileCaseFan
        x={78}
        y={108}
        width={34}
        height={118}
        spinning={isPowered}
        ledColor={hasError ? '#f43f5e' : '#34d399'}
      />

      {/* Rear 7-Slot Perforated PCIe Expansion Brackets */}
      <g>
        {Array.from({ length: 7 }).map((_, slotIdx) => (
          <g key={`pcie-cover-${slotIdx}`}>
            <rect
              x="74"
              y={294 + slotIdx * 23}
              width="22"
              height="18"
              rx="2"
              fill="#1b2332"
              stroke="#2e3b52"
              strokeWidth="1"
            />
            <line
              x1="78"
              y1={303 + slotIdx * 23}
              x2="90"
              y2={303 + slotIdx * 23}
              stroke="#090d14"
              strokeWidth="2"
            />
            <circle
              cx="99"
              cy={303 + slotIdx * 23}
              r="2.5"
              fill="#94a3b8"
              stroke="#334155"
              strokeWidth="0.8"
            />
          </g>
        ))}
      </g>

      {/* Front Panel Bezel (Walnut Slats for North / Perforated Mesh Default) + 3x 120mm Front Intake Fans */}
      <g>
        <rect
          x="782"
          y="50"
          width="24"
          height="558"
          rx="4"
          fill="#121824"
          stroke="#253042"
        />
        {isWoodFront
          ? Array.from({ length: 24 }).map((_, idx) => (
              <rect
                key={`walnut-${idx}`}
                x="786"
                y={62 + idx * 22}
                width="16"
                height="14"
                rx="2"
                fill={idx % 2 === 0 ? '#92400e' : '#78350f'}
              />
            ))
          : Array.from({ length: 34 }).map((_, idx) => (
              <rect
                key={`front-mesh-${idx}`}
                x="788"
                y={60 + idx * 16}
                width="12"
                height="8"
                rx="2"
                fill="#070a10"
              />
            ))}

        {/* Triple 120mm Front Intake Fans */}
        {[82, 212, 342].map((fy) => (
          <SideProfileCaseFan
            key={`intake-${fy}`}
            x={742}
            y={fy}
            width={36}
            height={118}
            spinning={isPowered}
            ledColor={hasError ? '#f43f5e' : '#34d399'}
          />
        ))}
      </g>

      {/* Lower PSU Shroud Partition & Display Cutout Window */}
      <g>
        <rect
          x="74"
          y="482"
          width="666"
          height="128"
          rx="6"
          fill="#121924"
          stroke="#273449"
          strokeWidth="1.8"
        />
        {/* Chamfered Shroud Top Lip */}
        <line
          x1="76"
          y1="486"
          x2="738"
          y2="486"
          stroke="#3b4c68"
          strokeWidth="1.5"
        />
        {/* Shroud Top Cable Grommets & Ventilation Louvers */}
        <rect
          x="304"
          y="480"
          width="62"
          height="10"
          rx="4"
          fill="#06080d"
          stroke="#2a364b"
        />
        {Array.from({ length: 12 }).map((_, idx) => (
          <rect
            key={`shroud-louver-${idx}`}
            x={452 + idx * 20}
            y="492"
            width="12"
            height="4"
            rx="1.5"
            fill="#080c12"
          />
        ))}

        {/* PSU Display Window Cutout */}
        <rect
          x="92"
          y="500"
          width="320"
          height="100"
          rx="10"
          fill="#070a10"
          stroke="#253246"
          strokeWidth="1.6"
        />

        {/* Subtle Studio Branding on Right Shroud */}
        <rect
          x="452"
          y="516"
          width="262"
          height="68"
          rx="8"
          fill="#0d131d"
          stroke="#1d2738"
        />
        <text
          x="472"
          y="546"
          fill="#64748b"
          fontSize="12"
          fontWeight="600"
          letterSpacing="0.14em"
          fontFamily="var(--font-inter), sans-serif"
        >
          {part ? part.name.toUpperCase() : 'DEVRIG CHASSIS'}
        </text>
        <text
          x="472"
          y="566"
          fill="#3b4c68"
          fontSize="10"
          letterSpacing="0.08em"
          fontFamily="var(--font-jetbrains-mono), monospace"
        >
          SUPPORTS {(part?.supportedFormFactors ?? ['ATX', 'mATX', 'ITX']).join(' / ')}
        </text>
      </g>

      {/* Tempered Glass Corner Mounting Thumbscrews */}
      {[
        [66, 40],
        [814, 40],
        [66, 618],
        [814, 618],
      ].map(([rx, ry], idx) => (
        <g key={`rivet-${idx}`}>
          <circle
            cx={rx}
            cy={ry}
            r="5.5"
            fill="url(#rig-metal-dark)"
            stroke="#64748b"
            strokeWidth="1.2"
          />
          <line
            x1={rx - 2.5}
            y1={ry}
            x2={rx + 2.5}
            y2={ry}
            stroke="#94a3b8"
            strokeWidth="1"
          />
        </g>
      ))}
    </g>
  );
}

/**
 * 2. Detailed Motherboard PCB with VRM Heatsinks, Traces, Capacitors, DIMMs, PCIe, M.2 & Debug LEDs.
 */
export function DetailedMotherboard({
  part,
  isPowered = false,
  hasError = false,
}: RigLayerProps) {
  const isItx = part?.formFactor === 'ITX';
  const isMatx = part?.formFactor === 'mATX';
  const boardWidth = isItx ? 336 : 418;
  const boardHeight = isItx ? 276 : isMatx ? 338 : 380;
  const traceColor = part?.ramType === 'DDR5' ? '#1e3a5f' : '#1b3d38';
  const accentColor = part?.ramType === 'DDR5' ? '#38bdf8' : '#10b981';

  return (
    <g>
      {/* Multi-Layer Matte PCB */}
      <rect
        x="144"
        y="82"
        width={boardWidth}
        height={boardHeight}
        rx="8"
        fill="url(#rig-pcb-surface)"
        stroke="#2a3950"
        strokeWidth="2"
      />

      {/* Precision Silkscreen & Copper Bus Traces */}
      <g stroke={traceColor} strokeWidth="1.3" fill="none" opacity="0.9">
        <path d="M 388 184 L 414 184 L 424 174" />
        <path d="M 388 194 L 416 194 L 424 186" />
        <path d="M 388 204 L 418 204 L 424 198" />
        <path d="M 388 214 L 418 214 L 424 210" />
        <path d="M 324 256 L 324 296 L 290 314" />
        <path d="M 336 256 L 336 298 L 310 314" />
        <path d="M 348 256 L 348 338" />
        {!isItx && (
          <>
            <path d="M 372 256 L 372 294 L 492 368" />
            <path d="M 220 332 L 220 404 L 456 404" />
          </>
        )}
      </g>

      {/* Rear Stainless I/O Shroud Armor */}
      <rect
        x="150"
        y="108"
        width="50"
        height="148"
        rx="5"
        fill="url(#rig-metal-dark)"
        stroke="#475569"
        strokeWidth="1.4"
      />
      <line
        x1="162"
        y1="118"
        x2="162"
        y2="244"
        stroke={accentColor}
        strokeWidth="2"
        opacity="0.7"
      />
      <text
        x="182"
        y="194"
        fill="#94a3b8"
        fontSize="10"
        fontWeight="700"
        letterSpacing="0.16em"
        transform="rotate(-90 182 194)"
        fontFamily="var(--font-jetbrains-mono), monospace"
      >
        {part?.chipset ?? 'DEVRIG'}
      </text>

      {/* Left & Top Milled VRM Heatsinks */}
      <g>
        <rect
          x="206"
          y="116"
          width="38"
          height="136"
          rx="4"
          fill="#1e293b"
          stroke="#475569"
          strokeWidth="1.2"
        />
        {Array.from({ length: 9 }).map((_, fin) => (
          <rect
            key={`vrm-l-${fin}`}
            x="211"
            y={124 + fin * 14}
            width="28"
            height="5"
            rx="1"
            fill="#64748b"
          />
        ))}

        <rect
          x="256"
          y="92"
          width="144"
          height="28"
          rx="4"
          fill="#1e293b"
          stroke="#475569"
          strokeWidth="1.2"
        />
        {Array.from({ length: 8 }).map((_, fin) => (
          <rect
            key={`vrm-t-${fin}`}
            x={266 + fin * 17}
            y="97"
            width="8"
            height="18"
            rx="1"
            fill="#64748b"
          />
        ))}
      </g>

      {/* VRM Power Stage Ferrite Chokes & Solid Polymer Capacitors */}
      <g>
        {Array.from({ length: 6 }).map((_, idx) => (
          <g key={`choke-v-${idx}`}>
            <rect
              x="250"
              y={136 + idx * 19}
              width="12"
              height="12"
              rx="2"
              fill="#334155"
              stroke="#64748b"
              strokeWidth="0.8"
            />
            <circle
              cx="269"
              cy={142 + idx * 19}
              r="4"
              fill="url(#rig-metal-light)"
              stroke="#475569"
              strokeWidth="0.7"
            />
          </g>
        ))}
        {Array.from({ length: 5 }).map((_, idx) => (
          <g key={`choke-h-${idx}`}>
            <rect
              x={276 + idx * 22}
              y="124"
              width="13"
              height="10"
              rx="2"
              fill="#334155"
              stroke="#64748b"
              strokeWidth="0.8"
            />
            <circle
              cx={282 + idx * 22}
              cy="140"
              r="3.6"
              fill="url(#rig-metal-light)"
            />
          </g>
        ))}
      </g>

      {/* 8-Pin EPS CPU Power Header (Top-Left) */}
      <rect
        x="166"
        y="88"
        width="34"
        height="14"
        rx="2"
        fill="#070a10"
        stroke="#475569"
        strokeWidth="1.2"
      />

      {/* Detailed CPU Socket Retention Frame & Load Lever */}
      <g>
        <rect
          x="280"
          y="148"
          width="108"
          height="108"
          rx="8"
          fill="#263244"
          stroke="#64748b"
          strokeWidth="1.5"
        />
        <rect
          x="290"
          y="158"
          width="88"
          height="88"
          rx="4"
          fill="#111824"
          stroke="#475569"
        />
        {/* Gold Micro-Pin Array Grid */}
        <rect
          x="298"
          y="166"
          width="72"
          height="72"
          fill="#b45309"
          opacity="0.32"
        />
        <rect
          x="318"
          y="186"
          width="32"
          height="32"
          rx="2"
          fill="#0b1018"
          stroke="#334155"
        />
        {/* Socket Retention Lever Arm */}
        <path
          d="M 392 156 L 398 156 L 398 250 L 388 256"
          fill="none"
          stroke="#94a3b8"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>

      {/* 4 Vertical DDR DIMM Slots with Locking Clips */}
      {[420, 436, 452, 468].map((dx, idx) => (
        <g key={`dimm-slot-${dx}`}>
          <rect
            x={dx}
            y="114"
            width="10"
            height="168"
            rx="2"
            fill={idx % 2 === 1 ? '#172234' : '#0a0f17'}
            stroke="#3b4c66"
            strokeWidth="1.1"
          />
          {/* Top & Bottom Ejector Latches */}
          <rect x={dx - 1} y="108" width="12" height="6" rx="1.5" fill="#cbd5e1" />
          <rect x={dx - 1} y="282" width="12" height="6" rx="1.5" fill="#cbd5e1" />
          {/* DDR Key Bridge */}
          <rect x={dx + 1} y="188" width="8" height="4" fill="#475569" />
        </g>
      ))}

      {/* 24-Pin ATX Main Power Receptacle */}
      {!isItx && (
        <g>
          <rect
            x="534"
            y="164"
            width="20"
            height="82"
            rx="3"
            fill="#070a10"
            stroke="#475569"
            strokeWidth="1.4"
          />
          {Array.from({ length: 10 }).map((_, pin) => (
            <rect
              key={`atx-pin-${pin}`}
              x="538"
              y={170 + pin * 7.2}
              width="5"
              height="4"
              fill="#d97706"
              opacity="0.7"
            />
          ))}
        </g>
      )}

      {/* EZ-Debug Status LED Cluster (CPU / DRAM / VGA / BOOT) */}
      {!isItx && (
        <g>
          <rect
            x="506"
            y="114"
            width="48"
            height="38"
            rx="4"
            fill="#090d14"
            stroke="#243044"
          />
          {(['CPU', 'DRAM', 'VGA', 'BOOT'] as const).map((lbl, idx) => {
            const ly = 122 + idx * 7.5;
            const ledColor = !isPowered
              ? '#334155'
              : hasError
                ? idx < 2
                  ? '#f43f5e'
                  : '#fbbf24'
                : '#34d399';
            return (
              <g key={lbl}>
                <circle
                  cx="514"
                  cy={ly}
                  r="2.2"
                  fill={ledColor}
                  filter={isPowered ? 'url(#rig-led-glow)' : undefined}
                />
                <text
                  x="521"
                  y={ly + 2.5}
                  fill="#64748b"
                  fontSize="6.5"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {lbl}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* Reinforced Steel-Armored Primary PCIe x16 Slot + Retention Wing */}
      <g>
        <rect
          x="170"
          y="310"
          width="266"
          height="16"
          rx="3"
          fill="#0b1018"
          stroke="#94a3b8"
          strokeWidth="2"
        />
        <line
          x1="176"
          y1="318"
          x2="428"
          y2="318"
          stroke="#d97706"
          strokeWidth="1.5"
          strokeDasharray="3 2"
        />
        <path
          d="M 436 308 L 450 313 L 450 323 L 436 328 Z"
          fill="#38bdf8"
          opacity="0.85"
        />
      </g>

      {/* M.2 NVMe Slot Bay */}
      <g>
        <rect
          x="268"
          y="340"
          width="168"
          height="28"
          rx="4"
          fill="#0a1018"
          stroke="#223044"
          strokeWidth="1.2"
        />
        {/* Right M-Key Connector */}
        <rect
          x="422"
          y="343"
          width="11"
          height="22"
          rx="2"
          fill="#1e293b"
          stroke="#475569"
        />
        {/* Left Standoff Post */}
        <circle
          cx="277"
          cy="354"
          r="4.5"
          fill="#d97706"
          stroke="#78350f"
          strokeWidth="1"
        />
        <text
          x="348"
          y="357"
          textAnchor="middle"
          fill="#334155"
          fontSize="8.5"
          fontFamily="var(--font-jetbrains-mono), monospace"
        >
          M2_1 PCIe 4.0 x4
        </text>
      </g>

      {/* Lower Expansion Slots, CMOS Battery & Chipset Heatsink */}
      {!isItx && (
        <g>
          {/* CR2032 Lithium Coin Battery */}
          <circle
            cx="216"
            cy="358"
            r="14"
            fill="url(#rig-metal-light)"
            stroke="#475569"
            strokeWidth="1.8"
          />
          <text
            x="216"
            y="361"
            textAnchor="middle"
            fill="#334155"
            fontSize="6.5"
            fontWeight="700"
            fontFamily="var(--font-jetbrains-mono), monospace"
          >
            CR2032
          </text>

          {/* Secondary PCIe Slots */}
          <rect
            x="170"
            y="386"
            width="92"
            height="11"
            rx="2"
            fill="#080c12"
            stroke="#334155"
          />
          {!isMatx && (
            <rect
              x="170"
              y="424"
              width="246"
              height="13"
              rx="2"
              fill="#080c12"
              stroke="#334155"
            />
          )}

          {/* Brushed Chipset Cooler Block */}
          <rect
            x="458"
            y={isMatx ? 352 : 368}
            width="86"
            height="64"
            rx="6"
            fill="url(#rig-metal-dark)"
            stroke="#475569"
            strokeWidth="1.5"
          />
          <line
            x1="468"
            y1={isMatx ? 404 : 420}
            x2="534"
            y2={isMatx ? 364 : 380}
            stroke={isPowered && !hasError ? accentColor : '#475569'}
            strokeWidth="2.5"
            filter={isPowered && !hasError ? 'url(#rig-led-glow)' : undefined}
          />
          <text
            x="501"
            y={isMatx ? 388 : 404}
            textAnchor="middle"
            fill="#cbd5e1"
            fontSize="9"
            fontWeight="700"
            letterSpacing="0.12em"
            fontFamily="var(--font-jetbrains-mono), monospace"
          >
            {part?.socket ?? 'ATX'}
          </text>
        </g>
      )}
    </g>
  );
}

/**
 * 3. Detailed CPU with Brushed Nickel IHS, Substrate & Retention Bracket.
 */
export function DetailedCPU({ part }: RigLayerProps) {
  const isIntel = part?.brand === 'Intel';
  const badgeColor = isIntel ? '#0284c7' : '#ea580c';

  return (
    <g>
      {/* Fiberglass Package Substrate */}
      <rect
        x="292"
        y="160"
        width="84"
        height="84"
        rx="6"
        fill="#0f5132"
        stroke="#198754"
        strokeWidth="1.5"
      />
      {/* Gold Pin-1 Orientation Triangle */}
      <polygon points="295,241 304,241 295,232" fill="#fbbf24" />

      {/* Brushed-Nickel Integrated Heat Spreader (IHS) */}
      <rect
        x="300"
        y="168"
        width="68"
        height="68"
        rx="8"
        fill="url(#rig-metal-light)"
        stroke="#64748b"
        strokeWidth="1.6"
      />
      {/* Stepped IHS Side Ears */}
      <rect x="297" y="186" width="74" height="32" rx="4" fill="url(#rig-metal-light)" />

      {/* Laser-Etched Markings */}
      <rect
        x="312"
        y="181"
        width="44"
        height="11"
        rx="2.5"
        fill={badgeColor}
      />
      <text
        x="334"
        y="189.5"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="7.5"
        fontWeight="700"
        letterSpacing="0.08em"
        fontFamily="var(--font-inter), sans-serif"
      >
        {isIntel ? 'INTEL CORE' : 'AMD RYZEN'}
      </text>
      <text
        x="334"
        y="206"
        textAnchor="middle"
        fill="#1e293b"
        fontSize="8"
        fontWeight="700"
        fontFamily="var(--font-jetbrains-mono), monospace"
      >
        {part?.socket ?? 'CPU'}
      </text>
      <text
        x="334"
        y="218"
        textAnchor="middle"
        fill="#475569"
        fontSize="7"
        fontFamily="var(--font-jetbrains-mono), monospace"
      >
        {part?.cores ? `${part.cores}C · ${part.tdp}W` : `${part?.tdp ?? 65}W`}
      </text>
    </g>
  );
}

/**
 * 4. Detailed CPU Cooler — Layered Fin Tower, Dual-Tower, or 240mm AIO Liquid Block + Radiator.
 */
export function DetailedCpuCooler({
  part,
  isPowered = false,
}: RigLayerProps) {
  const coolerType = part?.coolerType ?? 'Air Cooler';

  if (coolerType === 'AIO Liquid') {
    return (
      <g>
        {/* Top-Mounted 240mm Aluminum Radiator & Dual Fans */}
        <g>
          <rect
            x="226"
            y="50"
            width="284"
            height="26"
            rx="4"
            fill="#141b26"
            stroke="#3b4c66"
            strokeWidth="1.5"
          />
          {Array.from({ length: 32 }).map((_, fin) => (
            <line
              key={`rad-fin-${fin}`}
              x1={238 + fin * 8.2}
              y1="54"
              x2={238 + fin * 8.2}
              y2="72"
              stroke="#334155"
              strokeWidth="1.2"
            />
          ))}
          {/* Radiator End-Tank */}
          <rect
            x="484"
            y="50"
            width="28"
            height="26"
            rx="3"
            fill="#1e293b"
            stroke="#475569"
          />
        </g>

        {/* Dual Braided Coolant Sleeves Sweeping from Pump Block to Radiator */}
        <path
          d="M 366 184 C 430 165, 468 118, 492 76"
          fill="none"
          stroke="#0f172a"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 366 184 C 430 165, 468 118, 492 76"
          fill="none"
          stroke="#334155"
          strokeWidth="6"
          strokeDasharray="3 3"
          strokeLinecap="round"
        />
        <path
          d="M 368 206 C 446 192, 488 134, 504 76"
          fill="none"
          stroke="#0f172a"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 368 206 C 446 192, 488 134, 504 76"
          fill="none"
          stroke="#475569"
          strokeWidth="6"
          strokeDasharray="3 3"
          strokeLinecap="round"
        />

        {/* Mounting Bracket Ears */}
        {[
          [292, 160],
          [376, 160],
          [292, 244],
          [376, 244],
        ].map(([bx, by], idx) => (
          <circle
            key={`aio-screw-${idx}`}
            cx={bx}
            cy={by}
            r="5"
            fill="url(#rig-metal-light)"
            stroke="#334155"
          />
        ))}

        {/* Circular Machined AIO Pump Block with Infinity-Mirror LED Ring */}
        <circle
          cx="334"
          cy="202"
          r="46"
          fill="url(#rig-metal-dark)"
          stroke="#475569"
          strokeWidth="2"
        />
        <circle cx="334" cy="202" r="37" fill="#070a10" />
        <circle
          cx="334"
          cy="202"
          r="30"
          fill="none"
          stroke={isPowered ? '#38bdf8' : '#334155'}
          strokeWidth="3.5"
          filter={isPowered ? 'url(#rig-led-glow)' : undefined}
        />
        <circle
          cx="334"
          cy="202"
          r="19"
          fill="none"
          stroke={isPowered ? '#34d399' : '#1e293b'}
          strokeWidth="2"
        />
        <text
          x="334"
          y="205"
          textAnchor="middle"
          fill={isPowered ? '#e0f2fe' : '#64748b'}
          fontSize="9"
          fontWeight="700"
          letterSpacing="0.1em"
          fontFamily="var(--font-jetbrains-mono), monospace"
        >
          AIO
        </text>
      </g>
    );
  }

  if (coolerType === 'Dual-Tower Air') {
    return (
      <g>
        {/* Left & Right Layered Aluminum Fin Stacks */}
        {[264, 358].map((tx) => (
          <g key={`tower-${tx}`}>
            <rect
              x={tx}
              y="136"
              width="46"
              height="132"
              rx="5"
              fill="#1e293b"
              stroke="#64748b"
              strokeWidth="1.5"
            />
            {Array.from({ length: 16 }).map((_, fin) => (
              <line
                key={`dt-fin-${fin}`}
                x1={tx + 4}
                y1={144 + fin * 7.8}
                x2={tx + 42}
                y2={144 + fin * 7.8}
                stroke="#cbd5e1"
                strokeWidth="1.6"
                opacity="0.8"
              />
            ))}
            {/* 6 Copper Heatpipe Caps */}
            {[tx + 11, tx + 23, tx + 35].map((px) => (
              <g key={`dt-pipe-${px}`}>
                <circle
                  cx={px}
                  cy="146"
                  r="3.8"
                  fill="url(#rig-copper-pipe)"
                  stroke="#78350f"
                />
                <circle
                  cx={px}
                  cy="258"
                  r="3.8"
                  fill="url(#rig-copper-pipe)"
                  stroke="#78350f"
                />
              </g>
            ))}
          </g>
        ))}

        {/* Central 120mm Axial Fan */}
        <AxialFanAssembly
          cx={334}
          cy={202}
          radius={44}
          spinning={isPowered}
          accentColor="#38bdf8"
        />
      </g>
    );
  }

  // Standard / Mid-Range Tower Air Cooler
  return (
    <g>
      {/* Brushed Heatsink Fin Array */}
      <rect
        x="274"
        y="142"
        width="120"
        height="120"
        rx="10"
        fill="#1e293b"
        stroke="#64748b"
        strokeWidth="1.6"
      />
      {Array.from({ length: 13 }).map((_, fin) => (
        <line
          key={`air-fin-${fin}`}
          x1="282"
          y1={150 + fin * 8.6}
          x2="386"
          y2={150 + fin * 8.6}
          stroke="#94a3b8"
          strokeWidth="1.4"
          opacity="0.65"
        />
      ))}

      {/* 4 Copper Heatpipe End-Caps Top & Bottom */}
      {[294, 318, 350, 374].map((px) => (
        <g key={`air-pipe-${px}`}>
          <circle
            cx={px}
            cy="140"
            r="4"
            fill="url(#rig-copper-pipe)"
            stroke="#78350f"
            strokeWidth="1"
          />
          <circle
            cx={px}
            cy="264"
            r="4"
            fill="url(#rig-copper-pipe)"
            stroke="#78350f"
            strokeWidth="1"
          />
        </g>
      ))}

      {/* Central 120mm 9-Blade PWM Fan */}
      <AxialFanAssembly
        cx={334}
        cy={202}
        radius={48}
        spinning={isPowered}
        accentColor="#34d399"
      />
    </g>
  );
}

/**
 * 5. Detailed Dual-Channel DDR RAM Modules Seated in Slots A2 & B2.
 */
export function DetailedRAM({
  part,
  isPowered = false,
  hasError = false,
}: RigLayerProps) {
  const isDdr5 = part?.ramType === 'DDR5';

  return (
    <g>
      {[435, 467].map((rx) => (
        <g key={`ram-module-${rx}`}>
          {/* Textured Brushed Heatspreader */}
          <rect
            x={rx}
            y="112"
            width="12"
            height="172"
            rx="2.5"
            fill={isDdr5 ? '#1e293b' : '#273244'}
            stroke="#94a3b8"
            strokeWidth="1.2"
          />
          {/* Heatspreader Machined Notches */}
          {[132, 162, 212, 242].map((ny) => (
            <line
              key={ny}
              x1={rx + 2}
              y1={ny}
              x2={rx + 7}
              y2={ny}
              stroke="#64748b"
              strokeWidth="1.5"
            />
          ))}
          {/* Diffused Spine Lightbar */}
          <rect
            x={rx + 7.5}
            y="118"
            width="3"
            height="160"
            rx="1.5"
            fill={
              !isPowered
                ? '#475569'
                : hasError
                  ? '#f43f5e'
                  : 'url(#rig-rgb-spectrum)'
            }
            filter={isPowered ? 'url(#rig-led-glow)' : undefined}
          />
          {/* Engaged White Locking Latches */}
          <rect
            x={rx - 1}
            y="107"
            width="14"
            height="5"
            rx="1.5"
            fill="#f8fafc"
          />
          <rect
            x={rx - 1}
            y="284"
            width="14"
            height="5"
            rx="1.5"
            fill="#f8fafc"
          />
        </g>
      ))}
    </g>
  );
}

/**
 * 6. Detailed Horizontal Dual-Fan PCIe Graphics Card with Backplate, Heatpipes & Fans.
 */
export function DetailedGPU({ part, isPowered = false }: RigLayerProps) {
  const isRadeon =
    part?.name.toLowerCase().includes('radeon') ||
    part?.brand === 'Sapphire';
  const brandAccent = isRadeon ? '#f43f5e' : '#10b981';

  return (
    <g>
      {/* Rear Dual-Slot Stainless PCIe Bracket */}
      <rect
        x="72"
        y="292"
        width="18"
        height="94"
        rx="2"
        fill="url(#rig-metal-light)"
        stroke="#475569"
        strokeWidth="1.2"
      />
      <rect x="76" y="306" width="8" height="16" rx="1.5" fill="#0f172a" />
      <rect x="76" y="330" width="8" height="16" rx="1.5" fill="#0f172a" />
      <rect x="76" y="354" width="8" height="16" rx="1.5" fill="#0f172a" />

      {/* Exposed Copper Heatpipes Between Backplate & Shroud */}
      <rect
        x="114"
        y="302"
        width="334"
        height="6"
        rx="3"
        fill="url(#rig-copper-pipe)"
      />

      {/* Brushed Anodized Top Backplate */}
      <rect
        x="90"
        y="294"
        width="386"
        height="10"
        rx="3"
        fill="url(#rig-metal-dark)"
        stroke="#64748b"
        strokeWidth="1.2"
      />

      {/* Main Sculpted Dual-Fan Shroud */}
      <rect
        x="90"
        y="306"
        width="386"
        height="84"
        rx="9"
        fill="#141c28"
        stroke="#3b4c66"
        strokeWidth="1.8"
      />
      {/* Angular Geometric Shroud Contour Lines */}
      <path
        d="M 102 314 L 148 314 L 160 324 M 462 314 L 414 314 L 402 324 M 266 314 L 300 314"
        fill="none"
        stroke="#334155"
        strokeWidth="1.6"
      />
      <path
        d="M 102 382 L 148 382 L 160 372 M 462 382 L 414 382 L 402 372"
        fill="none"
        stroke="#334155"
        strokeWidth="1.6"
      />

      {/* Illuminated Brand LED Strip */}
      <rect
        x="112"
        y="297"
        width="92"
        height="4"
        rx="2"
        fill={isPowered ? brandAccent : '#334155'}
        filter={isPowered ? 'url(#rig-led-glow)' : undefined}
      />

      {/* 8-Pin PCIe Power Header + Power-Good LED */}
      <rect
        x="420"
        y="293"
        width="32"
        height="11"
        rx="2"
        fill="#070a10"
        stroke="#475569"
      />
      <circle
        cx="458"
        cy="299"
        r="2.4"
        fill={isPowered ? '#34d399' : '#475569'}
        filter={isPowered ? 'url(#rig-led-glow)' : undefined}
      />

      {/* Dual High-Detail 9-Blade Axial GPU Fans */}
      <AxialFanAssembly
        cx={204}
        cy={348}
        radius={35}
        spinning={isPowered}
        accentColor={brandAccent}
      />
      <AxialFanAssembly
        cx={360}
        cy={348}
        radius={35}
        spinning={isPowered}
        accentColor={brandAccent}
      />
    </g>
  );
}

/**
 * 7. Detailed Storage — M.2 2280 NVMe SSD (on board) or 2.5" SATA SSD (in drive sled).
 */
export function DetailedStorage({ part, isPowered = false }: RigLayerProps) {
  const isSata = part?.storageInterface === 'SATA SSD';

  if (isSata) {
    return (
      <g>
        {/* SATA Data Cable Routing from Sled to Motherboard */}
        <path
          d="M 646 196 C 608 196, 594 344, 558 344"
          fill="none"
          stroke="#e11d48"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        {/* 2.5" Brushed Metal SATA SSD Mounted in Bay 01 */}
        <rect
          x="646"
          y="112"
          width="72"
          height="108"
          rx="6"
          fill="url(#rig-metal-dark)"
          stroke="#64748b"
          strokeWidth="1.6"
        />
        <rect
          x="654"
          y="124"
          width="56"
          height="82"
          rx="4"
          fill="#0c121c"
          stroke="#273449"
        />
        <rect x="660" y="132" width="44" height="8" rx="2" fill="#0284c7" />
        <text
          x="682"
          y="162"
          textAnchor="middle"
          fill="#e2e8f0"
          fontSize="9"
          fontWeight="700"
          fontFamily="var(--font-inter), sans-serif"
        >
          SATA SSD
        </text>
        <text
          x="682"
          y="176"
          textAnchor="middle"
          fill="#94a3b8"
          fontSize="8.5"
          fontFamily="var(--font-jetbrains-mono), monospace"
        >
          {part?.storageCapacityGB ?? 480}GB
        </text>
        <circle
          cx="682"
          cy="196"
          r="2.5"
          fill={isPowered ? '#34d399' : '#334155'}
          filter={isPowered ? 'url(#rig-led-glow)' : undefined}
        />
      </g>
    );
  }

  // M.2 2280 NVMe SSD Mounted in Motherboard M2_1 Slot
  const gb = part?.storageCapacityGB ?? 1000;
  const capLabel = gb >= 1000 ? `${gb / 1000}TB NVMe` : `${gb}GB NVMe`;

  return (
    <g>
      {/* Gold M-Key Edge Fingers */}
      <rect x="418" y="345" width="7" height="18" rx="1" fill="#f59e0b" />

      {/* Matte Black M.2 2280 PCB */}
      <rect
        x="276"
        y="341"
        width="145"
        height="26"
        rx="3"
        fill="#0c131d"
        stroke="#38bdf8"
        strokeWidth="1.2"
      />

      {/* Metallic NVMe Controller ASIC */}
      <rect
        x="394"
        y="345"
        width="18"
        height="18"
        rx="2"
        fill="url(#rig-metal-light)"
        stroke="#475569"
      />

      {/* NAND Flash Packages & Branded Technical Label */}
      <rect
        x="292"
        y="344"
        width="96"
        height="20"
        rx="2"
        fill="#131c2b"
        stroke="#2c3c54"
      />
      <rect x="294" y="346" width="4" height="16" rx="1" fill="#38bdf8" />
      <text
        x="342"
        y="357"
        textAnchor="middle"
        fill="#e2e8f0"
        fontSize="8.5"
        fontWeight="600"
        fontFamily="var(--font-jetbrains-mono), monospace"
      >
        {capLabel}
      </text>

      {/* Semicircular Standoff Mounting Screw & Activity LED */}
      <circle
        cx="277"
        cy="354"
        r="4"
        fill="url(#rig-metal-light)"
        stroke="#475569"
      />
      <circle
        cx="286"
        cy="347"
        r="1.8"
        fill={isPowered ? '#34d399' : '#334155'}
        filter={isPowered ? 'url(#rig-led-glow)' : undefined}
      />
    </g>
  );
}

/**
 * 8. Detailed PSU with Circular Wire-Grille Fan & Textured Braided Cable Bundles.
 */
export function DetailedPSU({
  part,
  isPowered = false,
  hasGpu = false,
  hasMotherboard = false,
}: RigLayerProps & { hasGpu?: boolean; hasMotherboard?: boolean }) {
  const isGold = part?.efficiencyRating === '80+ Gold';
  const isBronze = part?.efficiencyRating === '80+ Bronze';
  const badgeColor = isGold ? '#fbbf24' : isBronze ? '#d97706' : '#cbd5e1';

  return (
    <g>
      {/* Textured Braided Power Cable Bundles Routing to Motherboard & GPU */}
      <g>
        {/* 24-Pin Main ATX Sleeved Bundle -> Upper Rubber Grommet -> Motherboard 24-Pin */}
        <path
          d={
            hasMotherboard
              ? 'M 382 536 C 460 536, 598 480, 600 218 C 600 198, 575 204, 550 204'
              : 'M 382 536 C 455 536, 588 475, 598 228'
          }
          fill="none"
          stroke="#0b0f17"
          strokeWidth="15"
          strokeLinecap="round"
        />
        <path
          d={
            hasMotherboard
              ? 'M 382 536 C 460 536, 598 480, 600 218 C 600 198, 575 204, 550 204'
              : 'M 382 536 C 455 536, 588 475, 598 228'
          }
          fill="none"
          stroke={isPowered ? '#10b981' : '#334155'}
          strokeWidth="9"
          strokeDasharray="3 4"
          strokeLinecap="round"
          opacity={isPowered ? 0.75 : 0.85}
        />

        {/* 8-Pin PCIe GPU Power Bundle -> Shroud Pass-Through -> GPU 8-Pin Header */}
        <path
          d={
            hasGpu
              ? 'M 378 558 C 430 558, 336 510, 336 480 C 336 430, 436 370, 436 302'
              : 'M 378 558 C 420 558, 340 520, 336 484'
          }
          fill="none"
          stroke="#0b0f17"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d={
            hasGpu
              ? 'M 378 558 C 430 558, 336 510, 336 480 C 336 430, 436 370, 436 302'
              : 'M 378 558 C 420 558, 340 520, 336 484'
          }
          fill="none"
          stroke={isPowered ? '#38bdf8' : '#475569'}
          strokeWidth="6"
          strokeDasharray="3 3"
          strokeLinecap="round"
        />

        {/* 8-Pin EPS CPU Power Cable -> Top-Left Motherboard VRM Header */}
        {hasMotherboard && (
          <path
            d="M 183 78 L 183 94"
            fill="none"
            stroke="#1e293b"
            strokeWidth="9"
            strokeLinecap="round"
          />
        )}
      </g>

      {/* Heavy-Duty Matte Steel PSU Housing */}
      <rect
        x="94"
        y="502"
        width="292"
        height="96"
        rx="9"
        fill="url(#rig-metal-dark)"
        stroke="#475569"
        strokeWidth="1.8"
      />

      {/* Corner Hex Mounting Screws */}
      {[
        [104, 512],
        [376, 512],
        [104, 588],
        [376, 588],
      ].map(([sx, sy], idx) => (
        <circle key={`psu-screw-${idx}`} cx={sx} cy={sy} r="2.6" fill="#94a3b8" />
      ))}

      {/* Technical Nameplate & 80+ Efficiency Shield */}
      <rect
        x="114"
        y="518"
        width="146"
        height="64"
        rx="6"
        fill="#0b1018"
        stroke="#273449"
      />
      <rect
        x="124"
        y="526"
        width="44"
        height="16"
        rx="3"
        fill={badgeColor}
      />
      <text
        x="146"
        y="537"
        textAnchor="middle"
        fill="#090d14"
        fontSize="8"
        fontWeight="800"
        fontFamily="var(--font-inter), sans-serif"
      >
        {part?.efficiencyRating ?? '80+'}
      </text>
      <circle
        cx="246"
        cy="534"
        r="3.2"
        fill={isPowered ? '#34d399' : '#334155'}
        filter={isPowered ? 'url(#rig-led-glow)' : undefined}
      />

      <text
        x="124"
        y="561"
        fill="#f1f5f9"
        fontSize="18"
        fontWeight="800"
        fontFamily="var(--font-jetbrains-mono), monospace"
      >
        {part?.wattage ?? 500}W
      </text>
      <text
        x="124"
        y="574"
        fill="#64748b"
        fontSize="8.5"
        fontFamily="var(--font-inter), sans-serif"
      >
        {part?.brand?.toUpperCase() ?? 'ATX'} POWER SUPPLY
      </text>

      {/* Circular Wire-Grille PSU Fan */}
      <AxialFanAssembly
        cx={318}
        cy={550}
        radius={38}
        spinning={isPowered}
        slow
        accentColor={badgeColor}
        showWireGrille
      />
    </g>
  );
}

/**
 * Architectural CAD Blueprint Target Slot rendered cleanly in SVG when a part is missing.
 */
function BlueprintTargetSlot({
  x,
  y,
  width,
  height,
  rx = 8,
  label,
  readyCount = 0,
  isSelected = false,
  isHovered = false,
  isDropTarget = false,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onDragOver,
  onDrop,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  label: string;
  readyCount?: number;
  isSelected?: boolean;
  isHovered?: boolean;
  isDropTarget?: boolean;
  onClick: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onDragOver: (e: DragEvent<SVGGElement>) => void;
  onDrop: (e: DragEvent<SVGGElement>) => void;
}) {
  const active = isDropTarget || isSelected || isHovered;
  const stroke = isDropTarget
    ? '#fbbf24'
    : isSelected
      ? '#34d399'
      : isHovered
        ? '#38bdf8'
        : readyCount > 0
          ? 'rgba(52, 211, 153, 0.48)'
          : 'rgba(100, 116, 139, 0.36)';
  const fill = isDropTarget
    ? 'rgba(251, 191, 36, 0.12)'
    : isSelected
      ? 'rgba(16, 185, 129, 0.1)'
      : isHovered
        ? 'rgba(56, 189, 248, 0.08)'
        : 'rgba(15, 23, 42, 0.32)';

  const pillWidth = Math.min(width - 8, Math.max(92, label.length * 7.2 + 24));
  const cx = x + width / 2;
  const cy = y + height / 2;

  return (
    <g
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className="cursor-pointer transition-opacity"
    >
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={rx}
        fill={fill}
        stroke={stroke}
        strokeWidth={active ? 1.8 : 1.2}
        strokeDasharray="6 4"
      />
      {/* Clean Floating Pill Label */}
      <rect
        x={cx - pillWidth / 2}
        y={cy - 12}
        width={pillWidth}
        height="24"
        rx="12"
        fill="rgba(9, 13, 20, 0.9)"
        stroke={stroke}
        strokeWidth="1"
      />
      <text
        x={cx}
        y={cy + 3.5}
        textAnchor="middle"
        fill={active || readyCount > 0 ? '#e2e8f0' : '#94a3b8'}
        fontSize="10.5"
        fontWeight="600"
        fontFamily="var(--font-inter), sans-serif"
      >
        {label}
      </text>
    </g>
  );
}

/**
 * Complete Interactive 2D PC Case Interior Canvas combining all 8 Detailed layers
 * and architectural CAD blueprint targets for missing components.
 */
export interface DetailedRigCanvasProps {
  installedParts: Record<PartCategory, HardwarePart | null>;
  ownedCountByCategory: Record<PartCategory, number>;
  selectedCategory: PartCategory | 'all';
  hoveredSlot: PartCategory | null;
  draggingCategory: PartCategory | null;
  snapTokens: Record<PartCategory, number>;
  isPowered: boolean;
  hasBootError: boolean;
  hasRamError: boolean;
  onSelectSlot: (category: PartCategory) => void;
  onHoverSlot: (category: PartCategory | null) => void;
  onDropOnSlot: (e: DragEvent<Element>, category?: PartCategory) => void;
}

export function DetailedRigCanvas({
  installedParts,
  ownedCountByCategory,
  selectedCategory,
  hoveredSlot,
  draggingCategory,
  snapTokens,
  isPowered,
  hasBootError,
  hasRamError,
  onSelectSlot,
  onHoverSlot,
  onDropOnSlot,
}: DetailedRigCanvasProps) {
  const hasPsuPower = isPowered && Boolean(installedParts.psu);
  const boardPowered = hasPsuPower && Boolean(installedParts.motherboard);
  const cpuHasIgpu = Boolean(installedParts.cpu?.hasIntegratedGraphics);

  const allowDrop = (slot: PartCategory) => (e: DragEvent<SVGGElement>) => {
    if (!draggingCategory || draggingCategory === slot) {
      e.preventDefault();
    }
  };

  const highlightFilter = (slot: PartCategory) =>
    hoveredSlot === slot || selectedCategory === slot
      ? 'drop-shadow(0 0 8px rgba(52, 211, 153, 0.45))'
      : undefined;

  return (
    <svg
      viewBox="0 0 880 660"
      className="h-auto w-full select-none"
      role="img"
      aria-label="Interactive 2D PC Rig Interior"
      onDragOver={(e) => {
        if (draggingCategory) e.preventDefault();
      }}
      onDrop={(e) => onDropOnSlot(e)}
    >
      <RigSvgDefs />

      {/* 1. PC CHASSIS LAYER */}
      {installedParts.case ? (
        <g
          key={`case-${snapTokens.case}`}
          className="animate-rig-mount cursor-pointer"
          onClick={() => onSelectSlot('case')}
          onMouseEnter={() => onHoverSlot('case')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('case')}
          onDrop={(e) => onDropOnSlot(e, 'case')}
        >
          <DetailedPCChassis
            part={installedParts.case}
            isPowered={hasPsuPower}
            hasError={hasBootError}
          />
        </g>
      ) : (
        <g>
          {/* Faint Structural Chassis Blueprint Frame */}
          <rect
            x="52"
            y="24"
            width="776"
            height="610"
            rx="16"
            fill="rgba(11, 16, 24, 0.55)"
            stroke="rgba(100, 116, 139, 0.28)"
            strokeWidth="2"
            strokeDasharray="10 6"
          />
          <line
            x1="72"
            y1="482"
            x2="740"
            y2="482"
            stroke="rgba(100, 116, 139, 0.22)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
          <BlueprintTargetSlot
            x={608}
            y={42}
            width={196}
            height={42}
            rx={10}
            label={
              ownedCountByCategory.case > 0
                ? `+ Install Case (${ownedCountByCategory.case})`
                : '+ Install Case'
            }
            readyCount={ownedCountByCategory.case}
            isSelected={selectedCategory === 'case'}
            isHovered={hoveredSlot === 'case'}
            isDropTarget={draggingCategory === 'case'}
            onClick={() => onSelectSlot('case')}
            onMouseEnter={() => onHoverSlot('case')}
            onMouseLeave={() => onHoverSlot(null)}
            onDragOver={allowDrop('case')}
            onDrop={(e) => onDropOnSlot(e, 'case')}
          />
        </g>
      )}

      {/* 2. MOTHERBOARD LAYER */}
      {installedParts.motherboard ? (
        <g
          key={`mobo-${snapTokens.motherboard}`}
          className="animate-rig-mount cursor-pointer"
          style={{ filter: highlightFilter('motherboard') }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectSlot('motherboard');
          }}
          onMouseEnter={() => onHoverSlot('motherboard')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('motherboard')}
          onDrop={(e) => onDropOnSlot(e, 'motherboard')}
        >
          <DetailedMotherboard
            part={installedParts.motherboard}
            isPowered={boardPowered}
            hasError={hasBootError}
          />
        </g>
      ) : (
        <BlueprintTargetSlot
          x={144}
          y={82}
          width={418}
          height={380}
          rx={10}
          label={
            ownedCountByCategory.motherboard > 0
              ? `+ Install Motherboard (${ownedCountByCategory.motherboard})`
              : '+ Install Motherboard'
          }
          readyCount={ownedCountByCategory.motherboard}
          isSelected={selectedCategory === 'motherboard'}
          isHovered={hoveredSlot === 'motherboard'}
          isDropTarget={draggingCategory === 'motherboard'}
          onClick={() => onSelectSlot('motherboard')}
          onMouseEnter={() => onHoverSlot('motherboard')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('motherboard')}
          onDrop={(e) => onDropOnSlot(e, 'motherboard')}
        />
      )}

      {/* 3. PSU & BRAIDED CABLES LAYER (cables route cleanly behind GPU/Cooler) */}
      {installedParts.psu ? (
        <g
          key={`psu-${snapTokens.psu}`}
          className="animate-rig-mount cursor-pointer"
          style={{ filter: highlightFilter('psu') }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectSlot('psu');
          }}
          onMouseEnter={() => onHoverSlot('psu')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('psu')}
          onDrop={(e) => onDropOnSlot(e, 'psu')}
        >
          <DetailedPSU
            part={installedParts.psu}
            isPowered={hasPsuPower}
            hasGpu={Boolean(installedParts.gpu)}
            hasMotherboard={Boolean(installedParts.motherboard)}
          />
        </g>
      ) : (
        <BlueprintTargetSlot
          x={94}
          y={502}
          width={292}
          height={96}
          rx={10}
          label={
            ownedCountByCategory.psu > 0
              ? `+ Install PSU (${ownedCountByCategory.psu})`
              : '+ Install PSU'
          }
          readyCount={ownedCountByCategory.psu}
          isSelected={selectedCategory === 'psu'}
          isHovered={hoveredSlot === 'psu'}
          isDropTarget={draggingCategory === 'psu'}
          onClick={() => onSelectSlot('psu')}
          onMouseEnter={() => onHoverSlot('psu')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('psu')}
          onDrop={(e) => onDropOnSlot(e, 'psu')}
        />
      )}

      {/* 4. CPU SOCKET LAYER */}
      {installedParts.cpu ? (
        <g
          key={`cpu-${snapTokens.cpu}`}
          className="animate-rig-mount cursor-pointer"
          style={{ filter: highlightFilter('cpu') }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectSlot('cpu');
          }}
          onMouseEnter={() => onHoverSlot('cpu')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('cpu')}
          onDrop={(e) => onDropOnSlot(e, 'cpu')}
        >
          <DetailedCPU part={installedParts.cpu} />
        </g>
      ) : (
        <BlueprintTargetSlot
          x={284}
          y={152}
          width={100}
          height={100}
          rx={8}
          label="+ Install CPU"
          readyCount={ownedCountByCategory.cpu}
          isSelected={selectedCategory === 'cpu'}
          isHovered={hoveredSlot === 'cpu'}
          isDropTarget={draggingCategory === 'cpu'}
          onClick={() => onSelectSlot('cpu')}
          onMouseEnter={() => onHoverSlot('cpu')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('cpu')}
          onDrop={(e) => onDropOnSlot(e, 'cpu')}
        />
      )}

      {/* 5. RAM DIMMS LAYER */}
      {installedParts.ram ? (
        <g
          key={`ram-${snapTokens.ram}`}
          className="animate-rig-mount cursor-pointer"
          style={{ filter: highlightFilter('ram') }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectSlot('ram');
          }}
          onMouseEnter={() => onHoverSlot('ram')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('ram')}
          onDrop={(e) => onDropOnSlot(e, 'ram')}
        >
          <DetailedRAM
            part={installedParts.ram}
            isPowered={boardPowered}
            hasError={hasRamError}
          />
        </g>
      ) : (
        <BlueprintTargetSlot
          x={416}
          y={108}
          width={72}
          height={180}
          rx={6}
          label="+ RAM"
          readyCount={ownedCountByCategory.ram}
          isSelected={selectedCategory === 'ram'}
          isHovered={hoveredSlot === 'ram'}
          isDropTarget={draggingCategory === 'ram'}
          onClick={() => onSelectSlot('ram')}
          onMouseEnter={() => onHoverSlot('ram')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('ram')}
          onDrop={(e) => onDropOnSlot(e, 'ram')}
        />
      )}

      {/* 6. STORAGE DRIVE LAYER */}
      {installedParts.storage ? (
        <g
          key={`storage-${snapTokens.storage}`}
          className="animate-rig-mount cursor-pointer"
          style={{ filter: highlightFilter('storage') }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectSlot('storage');
          }}
          onMouseEnter={() => onHoverSlot('storage')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('storage')}
          onDrop={(e) => onDropOnSlot(e, 'storage')}
        >
          <DetailedStorage
            part={installedParts.storage}
            isPowered={boardPowered}
          />
        </g>
      ) : (
        <BlueprintTargetSlot
          x={270}
          y={338}
          width={168}
          height={34}
          rx={6}
          label="+ Install SSD"
          readyCount={ownedCountByCategory.storage}
          isSelected={selectedCategory === 'storage'}
          isHovered={hoveredSlot === 'storage'}
          isDropTarget={draggingCategory === 'storage'}
          onClick={() => onSelectSlot('storage')}
          onMouseEnter={() => onHoverSlot('storage')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('storage')}
          onDrop={(e) => onDropOnSlot(e, 'storage')}
        />
      )}

      {/* 7. GRAPHICS CARD LAYER */}
      {installedParts.gpu ? (
        <g
          key={`gpu-${snapTokens.gpu}`}
          className="animate-rig-mount cursor-pointer"
          style={{ filter: highlightFilter('gpu') }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectSlot('gpu');
          }}
          onMouseEnter={() => onHoverSlot('gpu')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('gpu')}
          onDrop={(e) => onDropOnSlot(e, 'gpu')}
        >
          <DetailedGPU part={installedParts.gpu} isPowered={hasPsuPower} />
        </g>
      ) : (
        <BlueprintTargetSlot
          x={96}
          y={292}
          width={362}
          height={42}
          rx={8}
          label={cpuHasIgpu ? '+ Install GPU (Optional)' : '+ Install GPU'}
          readyCount={ownedCountByCategory.gpu}
          isSelected={selectedCategory === 'gpu'}
          isHovered={hoveredSlot === 'gpu'}
          isDropTarget={draggingCategory === 'gpu'}
          onClick={() => onSelectSlot('gpu')}
          onMouseEnter={() => onHoverSlot('gpu')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('gpu')}
          onDrop={(e) => onDropOnSlot(e, 'gpu')}
        />
      )}

      {/* 8. CPU COOLER LAYER (mounts atop CPU socket; non-overlapping target pill above socket when empty) */}
      {installedParts.cooler ? (
        <g
          key={`cooler-${snapTokens.cooler}`}
          className="animate-rig-mount cursor-pointer"
          style={{ filter: highlightFilter('cooler') }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectSlot('cooler');
          }}
          onMouseEnter={() => onHoverSlot('cooler')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('cooler')}
          onDrop={(e) => onDropOnSlot(e, 'cooler')}
        >
          <DetailedCpuCooler
            part={installedParts.cooler}
            isPowered={hasPsuPower}
          />
        </g>
      ) : (
        <BlueprintTargetSlot
          x={268}
          y={94}
          width={132}
          height={36}
          rx={8}
          label="+ CPU Cooler"
          readyCount={ownedCountByCategory.cooler}
          isSelected={selectedCategory === 'cooler'}
          isHovered={hoveredSlot === 'cooler'}
          isDropTarget={draggingCategory === 'cooler'}
          onClick={() => onSelectSlot('cooler')}
          onMouseEnter={() => onHoverSlot('cooler')}
          onMouseLeave={() => onHoverSlot(null)}
          onDragOver={allowDrop('cooler')}
          onDrop={(e) => onDropOnSlot(e, 'cooler')}
        />
      )}
    </svg>
  );
}

/**
 * Clean, high-detail vector mini-illustrations for Shop & Inventory cards.
 */
export function DetailedPartThumbnail({
  category,
  className = 'h-9 w-9',
}: {
  category: PartCategory;
  className?: string;
}) {
  switch (category) {
    case 'cpu':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect
            x="5"
            y="5"
            width="30"
            height="30"
            rx="5"
            fill="#0f5132"
            stroke="#10b981"
            strokeWidth="1.2"
          />
          <rect
            x="9"
            y="9"
            width="22"
            height="22"
            rx="4"
            fill="#cbd5e1"
            stroke="#64748b"
            strokeWidth="1.2"
          />
          <rect x="13" y="14" width="14" height="4" rx="1.5" fill="#0284c7" />
          <rect x="13" y="21" width="10" height="2" rx="1" fill="#475569" />
          <polygon points="7,33 11,33 7,29" fill="#fbbf24" />
        </svg>
      );

    case 'cooler':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect
            x="6"
            y="6"
            width="28"
            height="28"
            rx="6"
            fill="#1e293b"
            stroke="#64748b"
            strokeWidth="1.4"
          />
          <circle cx="12" cy="5" r="2" fill="#d97706" />
          <circle cx="20" cy="5" r="2" fill="#d97706" />
          <circle cx="28" cy="5" r="2" fill="#d97706" />
          <circle
            cx="20"
            cy="20"
            r="10"
            fill="#090d14"
            stroke="#38bdf8"
            strokeWidth="1.2"
          />
          <circle cx="20" cy="20" r="3.5" fill="#94a3b8" />
        </svg>
      );

    case 'motherboard':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect
            x="6"
            y="4"
            width="28"
            height="32"
            rx="4"
            fill="#111a27"
            stroke="#3b4c66"
            strokeWidth="1.4"
          />
          <rect
            x="12"
            y="9"
            width="11"
            height="11"
            rx="2"
            fill="#334155"
            stroke="#94a3b8"
          />
          <rect x="26" y="8" width="2" height="13" rx="1" fill="#38bdf8" />
          <rect x="30" y="8" width="2" height="13" rx="1" fill="#34d399" />
          <rect x="10" y="25" width="18" height="3" rx="1" fill="#94a3b8" />
          <rect x="24" y="30" width="7" height="4" rx="1" fill="#475569" />
        </svg>
      );

    case 'ram':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect
            x="4"
            y="12"
            width="32"
            height="14"
            rx="3"
            fill="#1e293b"
            stroke="#64748b"
            strokeWidth="1.3"
          />
          <rect x="5" y="12" width="30" height="3.5" rx="1.5" fill="#34d399" />
          <rect x="8" y="26" width="10" height="3" rx="0.5" fill="#f59e0b" />
          <rect x="22" y="26" width="10" height="3" rx="0.5" fill="#f59e0b" />
        </svg>
      );

    case 'gpu':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect x="3" y="10" width="3" height="20" rx="1" fill="#94a3b8" />
          <rect
            x="6"
            y="12"
            width="31"
            height="17"
            rx="4"
            fill="#161f2e"
            stroke="#475569"
            strokeWidth="1.3"
          />
          <rect x="9" y="12" width="12" height="2" rx="1" fill="#10b981" />
          <circle cx="15" cy="21" r="5.5" fill="#090d14" stroke="#64748b" />
          <circle cx="28" cy="21" r="5.5" fill="#090d14" stroke="#64748b" />
        </svg>
      );

    case 'storage':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect x="4" y="16" width="4" height="8" rx="1" fill="#f59e0b" />
          <rect
            x="7"
            y="14"
            width="29"
            height="12"
            rx="2.5"
            fill="#0e1724"
            stroke="#38bdf8"
            strokeWidth="1.2"
          />
          <rect x="11" y="16.5" width="7" height="7" rx="1" fill="#cbd5e1" />
          <rect x="21" y="16.5" width="11" height="7" rx="1" fill="#1e293b" />
        </svg>
      );

    case 'psu':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect
            x="4"
            y="9"
            width="27"
            height="22"
            rx="4"
            fill="#1a2232"
            stroke="#64748b"
            strokeWidth="1.3"
          />
          <rect x="7" y="13" width="7" height="4" rx="1" fill="#fbbf24" />
          <circle cx="22" cy="20" r="6.5" fill="#090d14" stroke="#64748b" />
          <path
            d="M 31 16 C 36 16, 36 12, 37 9 M 31 22 C 36 22, 37 18, 38 14"
            fill="none"
            stroke="#10b981"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'case':
    default:
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect
            x="8"
            y="4"
            width="24"
            height="32"
            rx="4"
            fill="#1b2434"
            stroke="#64748b"
            strokeWidth="1.4"
          />
          <rect x="11" y="7" width="18" height="20" rx="2" fill="#090d14" />
          <rect x="13" y="9" width="9" height="9" rx="1.5" fill="#10b981" opacity="0.6" />
          <rect x="11" y="29" width="18" height="4" rx="1" fill="#111824" />
        </svg>
      );
  }
}
