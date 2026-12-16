export type PixelIconName =
  | 'coin'
  | 'bag'
  | 'dust'
  | 'gear'
  | 'map'
  | 'soundOn'
  | 'soundOff'
  | 'sword'
  | 'scroll'
  | 'flame'
  | 'anvil'
  | 'potion'
  | 'sun'
  | 'vault'
  | 'mug'
  | 'waygate'
  | 'compass'
  | 'camp'
  | 'stairs'
  | 'edit'
  | 'raven'
  | 'wolf'
  | 'crown'
  | 'skull'
  | 'sparkle'
  | 'dice'
  | 'save'
  | 'export'
  | 'import'
  | 'upgrade'
  | 'salvage'
  | 'shield'
  | 'bolt'
  | 'target'
  | 'close'
  | 'reload';

const ICON_PATHS: Record<PixelIconName, string> = {
  coin: `
    <rect x="5" y="2" width="6" height="12" fill="#d99a2b"/>
    <rect x="3" y="4" width="10" height="8" fill="#d99a2b"/>
    <rect x="4" y="3" width="8" height="10" fill="#f5c756"/>
    <rect x="5" y="4" width="6" height="8" fill="#ffe082"/>
    <rect x="7" y="5" width="2" height="6" fill="#b4751b"/>
    <rect x="6" y="4" width="1" height="1" fill="#fff7cc"/>
  `,
  bag: `
    <rect x="5" y="2" width="6" height="2" fill="#b48342"/>
    <rect x="4" y="4" width="8" height="2" fill="#7c5429"/>
    <rect x="3" y="6" width="10" height="8" fill="#9c6b35"/>
    <rect x="4" y="7" width="8" height="6" fill="#ba8246"/>
    <rect x="6" y="5" width="4" height="2" fill="#e5b869"/>
    <rect x="7" y="8" width="2" height="3" fill="#f3cd7a"/>
  `,
  dust: `
    <rect x="7" y="2" width="2" height="12" fill="#c084fc"/>
    <rect x="2" y="7" width="12" height="2" fill="#c084fc"/>
    <rect x="5" y="5" width="6" height="6" fill="#e9d5ff"/>
    <rect x="7" y="7" width="2" height="2" fill="#ffffff"/>
    <rect x="3" y="3" width="2" height="2" fill="#a855f7"/>
    <rect x="11" y="11" width="2" height="2" fill="#a855f7"/>
  `,
  gear: `
    <rect x="7" y="2" width="2" height="12" fill="#94a3b8"/>
    <rect x="2" y="7" width="12" height="2" fill="#94a3b8"/>
    <rect x="4" y="4" width="8" height="8" fill="#cbd5e1"/>
    <rect x="6" y="6" width="4" height="4" fill="#171c2b"/>
    <rect x="3" y="3" width="2" height="2" fill="#64748b"/>
    <rect x="11" y="3" width="2" height="2" fill="#64748b"/>
    <rect x="3" y="11" width="2" height="2" fill="#64748b"/>
    <rect x="11" y="11" width="2" height="2" fill="#64748b"/>
  `,
  map: `
    <rect x="2" y="3" width="4" height="10" fill="#c7a974"/>
    <rect x="6" y="4" width="4" height="10" fill="#e2cb9c"/>
    <rect x="10" y="3" width="4" height="10" fill="#c7a974"/>
    <rect x="4" y="5" width="2" height="2" fill="#7c5429"/>
    <rect x="7" y="7" width="3" height="2" fill="#ef4444"/>
    <rect x="10" y="9" width="2" height="2" fill="#38bdf8"/>
  `,
  soundOn: `
    <rect x="2" y="6" width="3" height="4" fill="#94a3b8"/>
    <rect x="5" y="4" width="2" height="8" fill="#e2e8f0"/>
    <rect x="7" y="2" width="2" height="12" fill="#e5b869"/>
    <rect x="11" y="5" width="1" height="6" fill="#7dd3fc"/>
    <rect x="13" y="3" width="1" height="10" fill="#38bdf8"/>
  `,
  soundOff: `
    <rect x="2" y="6" width="3" height="4" fill="#64748b"/>
    <rect x="5" y="4" width="2" height="8" fill="#94a3b8"/>
    <rect x="7" y="3" width="1" height="10" fill="#64748b"/>
    <rect x="10" y="5" width="2" height="2" fill="#ef4444"/>
    <rect x="12" y="7" width="2" height="2" fill="#ef4444"/>
    <rect x="10" y="9" width="2" height="2" fill="#ef4444"/>
    <rect x="12" y="5" width="2" height="2" fill="#ef4444"/>
    <rect x="10" y="7" width="2" height="2" fill="#ef4444"/>
  `,
  sword: `
    <rect x="12" y="2" width="2" height="2" fill="#f8fafc"/>
    <rect x="10" y="4" width="2" height="2" fill="#e2e8f0"/>
    <rect x="8" y="6" width="2" height="2" fill="#cbd5e1"/>
    <rect x="6" y="8" width="2" height="2" fill="#94a3b8"/>
    <rect x="3" y="8" width="2" height="2" fill="#e5b869"/>
    <rect x="6" y="11" width="2" height="2" fill="#e5b869"/>
    <rect x="5" y="9" width="2" height="2" fill="#d48d46"/>
    <rect x="3" y="11" width="2" height="2" fill="#854d0e"/>
    <rect x="2" y="12" width="2" height="2" fill="#e5b869"/>
  `,
  scroll: `
    <rect x="4" y="2" width="9" height="2" fill="#c7a974"/>
    <rect x="3" y="4" width="9" height="8" fill="#ead4a6"/>
    <rect x="5" y="6" width="5" height="1" fill="#7c5429"/>
    <rect x="5" y="8" width="6" height="1" fill="#38bdf8"/>
    <rect x="5" y="10" width="4" height="1" fill="#7c5429"/>
    <rect x="2" y="12" width="9" height="2" fill="#c7a974"/>
  `,
  flame: `
    <rect x="7" y="1" width="2" height="3" fill="#fde047"/>
    <rect x="5" y="4" width="6" height="4" fill="#fb923c"/>
    <rect x="4" y="7" width="8" height="6" fill="#ea580c"/>
    <rect x="6" y="8" width="4" height="5" fill="#fde047"/>
    <rect x="7" y="10" width="2" height="3" fill="#fffbeb"/>
  `,
  anvil: `
    <rect x="2" y="4" width="12" height="3" fill="#94a3b8"/>
    <rect x="1" y="5" width="3" height="2" fill="#cbd5e1"/>
    <rect x="4" y="7" width="7" height="3" fill="#64748b"/>
    <rect x="5" y="10" width="5" height="2" fill="#475569"/>
    <rect x="3" y="12" width="9" height="2" fill="#334155"/>
    <rect x="4" y="4" width="8" height="1" fill="#e2e8f0"/>
  `,
  potion: `
    <rect x="6" y="2" width="4" height="2" fill="#b48342"/>
    <rect x="7" y="4" width="2" height="2" fill="#cbd5e1"/>
    <rect x="4" y="6" width="8" height="8" fill="#991b1b"/>
    <rect x="5" y="7" width="6" height="6" fill="#ef4444"/>
    <rect x="5" y="7" width="2" height="3" fill="#fca5a5"/>
  `,
  sun: `
    <rect x="7" y="1" width="2" height="14" fill="#fbbf24"/>
    <rect x="1" y="7" width="14" height="2" fill="#fbbf24"/>
    <rect x="4" y="4" width="8" height="8" fill="#f59e0b"/>
    <rect x="5" y="5" width="6" height="6" fill="#fef08a"/>
  `,
  vault: `
    <rect x="2" y="4" width="12" height="10" fill="#475569"/>
    <rect x="4" y="2" width="8" height="2" fill="#e5b869"/>
    <rect x="3" y="5" width="10" height="8" fill="#334155"/>
    <rect x="6" y="7" width="4" height="4" fill="#e5b869"/>
    <rect x="7" y="8" width="2" height="2" fill="#fef08a"/>
  `,
  mug: `
    <rect x="4" y="4" width="7" height="10" fill="#9c6b35"/>
    <rect x="11" y="6" width="3" height="6" fill="#7c5429"/>
    <rect x="11" y="7" width="2" height="4" fill="#171c2b"/>
    <rect x="4" y="3" width="7" height="2" fill="#f8fafc"/>
    <rect x="5" y="6" width="5" height="6" fill="#ba8246"/>
  `,
  waygate: `
    <rect x="4" y="2" width="8" height="12" fill="#334155"/>
    <rect x="3" y="4" width="10" height="10" fill="#475569"/>
    <rect x="5" y="4" width="6" height="8" fill="#0ea5e9"/>
    <rect x="6" y="5" width="4" height="6" fill="#7dd3fc"/>
    <rect x="7" y="7" width="2" height="2" fill="#ffffff"/>
  `,
  compass: `
    <rect x="4" y="2" width="8" height="12" fill="#e5b869"/>
    <rect x="2" y="4" width="12" height="8" fill="#e5b869"/>
    <rect x="4" y="4" width="8" height="8" fill="#171c2b"/>
    <rect x="7" y="4" width="2" height="4" fill="#ef4444"/>
    <rect x="7" y="8" width="2" height="4" fill="#f8fafc"/>
    <rect x="7" y="7" width="2" height="2" fill="#fde047"/>
  `,
  camp: `
    <rect x="7" y="4" width="2" height="4" fill="#fde047"/>
    <rect x="5" y="6" width="6" height="4" fill="#fb923c"/>
    <rect x="6" y="8" width="4" height="3" fill="#ea580c"/>
    <rect x="3" y="11" width="10" height="2" fill="#7c5429"/>
    <rect x="2" y="12" width="4" height="2" fill="#5c3d1e"/>
    <rect x="10" y="12" width="4" height="2" fill="#5c3d1e"/>
  `,
  stairs: `
    <rect x="2" y="11" width="12" height="3" fill="#64748b"/>
    <rect x="4" y="8" width="10" height="3" fill="#94a3b8"/>
    <rect x="7" y="5" width="7" height="3" fill="#cbd5e1"/>
    <rect x="10" y="2" width="4" height="3" fill="#e2e8f0"/>
  `,
  edit: `
    <rect x="11" y="2" width="3" height="3" fill="#fbbf24"/>
    <rect x="9" y="4" width="3" height="3" fill="#f59e0b"/>
    <rect x="7" y="6" width="3" height="3" fill="#e5b869"/>
    <rect x="5" y="8" width="3" height="3" fill="#e5b869"/>
    <rect x="3" y="10" width="3" height="3" fill="#cbd5e1"/>
    <rect x="2" y="12" width="2" height="2" fill="#f8fafc"/>
  `,
  raven: `
    <rect x="5" y="3" width="5" height="4" fill="#1e293b"/>
    <rect x="10" y="4" width="3" height="2" fill="#f59e0b"/>
    <rect x="7" y="4" width="1" height="1" fill="#38bdf8"/>
    <rect x="4" y="7" width="7" height="5" fill="#0f172a"/>
    <rect x="2" y="9" width="4" height="3" fill="#334155"/>
    <rect x="6" y="12" width="1" height="2" fill="#94a3b8"/>
    <rect x="9" y="12" width="1" height="2" fill="#94a3b8"/>
  `,
  wolf: `
    <rect x="4" y="3" width="2" height="3" fill="#94a3b8"/>
    <rect x="10" y="3" width="2" height="3" fill="#94a3b8"/>
    <rect x="4" y="5" width="8" height="7" fill="#cbd5e1"/>
    <rect x="5" y="7" width="2" height="1" fill="#38bdf8"/>
    <rect x="9" y="7" width="2" height="1" fill="#38bdf8"/>
    <rect x="6" y="9" width="4" height="3" fill="#64748b"/>
    <rect x="7" y="10" width="2" height="1" fill="#0f172a"/>
  `,
  crown: `
    <rect x="2" y="5" width="2" height="6" fill="#f59e0b"/>
    <rect x="7" y="3" width="2" height="8" fill="#fbbf24"/>
    <rect x="12" y="5" width="2" height="6" fill="#f59e0b"/>
    <rect x="3" y="9" width="10" height="4" fill="#eab308"/>
    <rect x="4" y="10" width="2" height="2" fill="#ef4444"/>
    <rect x="7" y="10" width="2" height="2" fill="#38bdf8"/>
    <rect x="10" y="10" width="2" height="2" fill="#10b981"/>
  `,
  skull: `
    <rect x="4" y="2" width="8" height="8" fill="#e2e8f0"/>
    <rect x="3" y="4" width="10" height="5" fill="#cbd5e1"/>
    <rect x="5" y="5" width="2" height="2" fill="#0f172a"/>
    <rect x="9" y="5" width="2" height="2" fill="#0f172a"/>
    <rect x="7" y="8" width="2" height="2" fill="#475569"/>
    <rect x="5" y="10" width="6" height="3" fill="#e2e8f0"/>
    <rect x="6" y="11" width="1" height="2" fill="#0f172a"/>
    <rect x="9" y="11" width="1" height="2" fill="#0f172a"/>
  `,
  sparkle: `
    <rect x="7" y="2" width="2" height="12" fill="#fde047"/>
    <rect x="2" y="7" width="12" height="2" fill="#fde047"/>
    <rect x="5" y="5" width="6" height="6" fill="#fef08a"/>
    <rect x="7" y="7" width="2" height="2" fill="#ffffff"/>
  `,
  dice: `
    <rect x="3" y="3" width="10" height="10" fill="#e2e8f0"/>
    <rect x="4" y="4" width="8" height="8" fill="#f8fafc"/>
    <rect x="5" y="5" width="2" height="2" fill="#1e293b"/>
    <rect x="9" y="5" width="2" height="2" fill="#1e293b"/>
    <rect x="7" y="7" width="2" height="2" fill="#1e293b"/>
    <rect x="5" y="9" width="2" height="2" fill="#1e293b"/>
    <rect x="9" y="9" width="2" height="2" fill="#1e293b"/>
  `,
  save: `
    <rect x="2" y="2" width="12" height="12" fill="#3b82f6"/>
    <rect x="4" y="2" width="7" height="5" fill="#e2e8f0"/>
    <rect x="8" y="3" width="2" height="3" fill="#334155"/>
    <rect x="4" y="8" width="8" height="5" fill="#f8fafc"/>
  `,
  export: `
    <rect x="7" y="2" width="2" height="8" fill="#7dd3fc"/>
    <rect x="5" y="4" width="6" height="2" fill="#38bdf8"/>
    <rect x="3" y="10" width="10" height="4" fill="#64748b"/>
    <rect x="4" y="11" width="8" height="2" fill="#94a3b8"/>
  `,
  import: `
    <rect x="7" y="2" width="2" height="7" fill="#4ade80"/>
    <rect x="5" y="6" width="6" height="2" fill="#22c55e"/>
    <rect x="3" y="10" width="10" height="4" fill="#64748b"/>
    <rect x="4" y="11" width="8" height="2" fill="#94a3b8"/>
  `,
  upgrade: `
    <rect x="7" y="2" width="2" height="12" fill="#4ade80"/>
    <rect x="5" y="4" width="6" height="2" fill="#4ade80"/>
    <rect x="3" y="6" width="10" height="2" fill="#22c55e"/>
  `,
  salvage: `
    <rect x="3" y="3" width="7" height="4" fill="#c084fc"/>
    <rect x="2" y="4" width="2" height="2" fill="#e9d5ff"/>
    <rect x="7" y="7" width="2" height="7" fill="#9c6b35"/>
    <rect x="11" y="10" width="2" height="2" fill="#fde047"/>
  `,
  shield: `
    <rect x="3" y="2" width="10" height="7" fill="#64748b"/>
    <rect x="4" y="3" width="8" height="6" fill="#94a3b8"/>
    <rect x="5" y="9" width="6" height="3" fill="#64748b"/>
    <rect x="7" y="12" width="2" height="2" fill="#475569"/>
    <rect x="7" y="4" width="2" height="6" fill="#e5b869"/>
    <rect x="5" y="6" width="6" height="2" fill="#e5b869"/>
  `,
  bolt: `
    <rect x="8" y="2" width="4" height="3" fill="#fde047"/>
    <rect x="6" y="5" width="4" height="3" fill="#facc15"/>
    <rect x="4" y="7" width="7" height="2" fill="#fef08a"/>
    <rect x="6" y="9" width="4" height="3" fill="#f59e0b"/>
    <rect x="5" y="12" width="2" height="2" fill="#fbbf24"/>
  `,
  target: `
    <rect x="5" y="2" width="6" height="2" fill="#38bdf8"/>
    <rect x="5" y="12" width="6" height="2" fill="#38bdf8"/>
    <rect x="2" y="5" width="2" height="6" fill="#38bdf8"/>
    <rect x="12" y="5" width="2" height="6" fill="#38bdf8"/>
    <rect x="7" y="7" width="2" height="2" fill="#ef4444"/>
  `,
  close: `
    <rect x="3" y="3" width="2" height="2" fill="#cbd5e1"/>
    <rect x="5" y="5" width="2" height="2" fill="#cbd5e1"/>
    <rect x="7" y="7" width="2" height="2" fill="#cbd5e1"/>
    <rect x="9" y="9" width="2" height="2" fill="#cbd5e1"/>
    <rect x="11" y="11" width="2" height="2" fill="#cbd5e1"/>
    <rect x="11" y="3" width="2" height="2" fill="#cbd5e1"/>
    <rect x="9" y="5" width="2" height="2" fill="#cbd5e1"/>
    <rect x="5" y="9" width="2" height="2" fill="#cbd5e1"/>
    <rect x="3" y="11" width="2" height="2" fill="#cbd5e1"/>
  `,
  reload: `
    <rect x="5" y="3" width="6" height="2" fill="#94a3b8"/>
    <rect x="3" y="5" width="2" height="6" fill="#94a3b8"/>
    <rect x="5" y="11" width="6" height="2" fill="#94a3b8"/>
    <rect x="11" y="5" width="2" height="2" fill="#38bdf8"/>
    <rect x="9" y="4" width="4" height="2" fill="#7dd3fc"/>
  `,
};

export function pxIcon(name: PixelIconName, size = 15, extraClass = ''): string {
  return `<svg class="px-icon ${extraClass}" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
}
