import React, { useState } from 'react';
import { RESOURCE_CATALOG } from '../game/exploration';
import type {
  MissionRecord,
  PlanetQuestState,
  ResourceId,
  ResourceInventory,
} from '../game/types';

interface MissionsCargoModalProps {
  open: boolean;
  missions: MissionRecord[];
  planetQuest: PlanetQuestState | null;
  inventory: ResourceInventory;
  fuel: number;
  maxFuel: number;
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy: number;
  onClose: () => void;
  onSynthesizeFuel: () => { success: boolean; message: string };
  onRechargeSuit: () => { success: boolean; message: string };
}

const RESOURCE_ORDER: readonly ResourceId[] = [
  'ferrite',
  'silicate',
  'cryo_shard',
  'magma_core',
  'bio_amber',
  'void_crystal',
];

export const MissionsCargoModal: React.FC<MissionsCargoModalProps> = ({
  open,
  missions,
  planetQuest,
  inventory,
  fuel,
  maxFuel,
  health,
  maxHealth,
  energy,
  maxEnergy,
  onClose,
  onSynthesizeFuel,
  onRechargeSuit,
}) => {
  const [tab, setTab] = useState<'missions' | 'cargo'>('missions');
  const [craftMessage, setCraftMessage] = useState<string | null>(null);

  if (!open) return null;

  const totalCargo = RESOURCE_ORDER.reduce((sum, id) => sum + (inventory[id] ?? 0), 0);

  return (
    <div
      data-testid="missions-cargo-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(3, 7, 18, 0.84)' }}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-sky-400/45 shadow-[0_24px_64px_rgba(2,6,23,0.92)] flex flex-col max-h-[88vh] overflow-hidden"
        style={{ backgroundColor: 'rgba(10, 17, 38, 0.96)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display font-bold text-lg md:text-xl text-white">
              Expedition Log &amp; Cargo Hold
            </h2>
            <p className="text-xs text-slate-300">
              Track exploration missions, planet quests, rare crystals, and field synthesis.
            </p>
          </div>
          <button
            type="button"
            data-testid="close-missions-btn"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-white/25 hover:border-sky-300 text-xs font-display font-bold text-white cursor-pointer"
          >
            Close [J]
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-2 px-5 pt-3 pb-2 border-b border-white/10">
          <button
            type="button"
            data-testid="tab-missions"
            onClick={() => setTab('missions')}
            className={`px-3.5 py-1.5 rounded-lg font-display font-bold text-xs uppercase tracking-wide cursor-pointer transition-colors ${
              tab === 'missions'
                ? 'bg-sky-400 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            Missions &amp; Quests
          </button>
          <button
            type="button"
            data-testid="tab-cargo"
            onClick={() => setTab('cargo')}
            className={`px-3.5 py-1.5 rounded-lg font-display font-bold text-xs uppercase tracking-wide cursor-pointer transition-colors ${
              tab === 'cargo'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            Cargo &amp; Synthesis ({totalCargo})
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'missions' ? (
            <>
              {/* Current Planet Quest */}
              {planetQuest && (
                <div className="p-4 rounded-xl border border-emerald-400/40 bg-emerald-950/30">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-display font-bold uppercase tracking-widest text-emerald-300">
                        Active Planet Quest · {planetQuest.biome}
                      </div>
                      <h3 className="font-display font-bold text-base text-white mt-0.5">
                        {planetQuest.title}
                      </h3>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-display font-bold uppercase ${
                        planetQuest.completed
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-slate-800 text-emerald-200 border border-emerald-400/30'
                      }`}
                    >
                      {planetQuest.completed ? 'Completed' : `+${planetQuest.xpReward} XP`}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs tabular-nums">
                    <div className="p-2 rounded-lg bg-slate-900/75 border border-white/10">
                      <div className="text-slate-400 text-[10px] uppercase">Minerals</div>
                      <div className="font-display font-bold text-white mt-0.5">
                        {Math.min(planetQuest.mineralsCollected, planetQuest.mineralsTarget)} /{' '}
                        {planetQuest.mineralsTarget}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-900/75 border border-white/10">
                      <div className="text-slate-400 text-[10px] uppercase">Wildlife Scanned</div>
                      <div className="font-display font-bold text-white mt-0.5">
                        {Math.min(planetQuest.creaturesScanned, planetQuest.creaturesTarget)} /{' '}
                        {planetQuest.creaturesTarget}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-900/75 border border-white/10">
                      <div className="text-slate-400 text-[10px] uppercase">Ancient Ruins</div>
                      <div className="font-display font-bold text-white mt-0.5">
                        {Math.min(planetQuest.ruinsActivated, planetQuest.ruinsTarget)} /{' '}
                        {planetQuest.ruinsTarget}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Global Exploration Missions */}
              <div className="space-y-2.5">
                <h3 className="font-display font-bold text-xs uppercase tracking-widest text-sky-300">
                  Space Exploration Missions
                </h3>
                {missions.map((m) => {
                  const pct = Math.min(100, (m.progress / m.target) * 100);
                  const rewardEntry = RESOURCE_CATALOG[m.bonusResource];
                  return (
                    <div
                      key={m.id}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        m.completed
                          ? 'border-emerald-400/50 bg-emerald-950/25'
                          : 'border-white/15 bg-slate-900/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-sm text-white">
                            {m.title}
                          </div>
                          <p className="text-xs text-slate-300 mt-0.5">{m.description}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-display font-bold uppercase shrink-0 tabular-nums ${
                            m.completed
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-slate-800 text-sky-200 border border-sky-400/30'
                          }`}
                        >
                          {m.completed ? 'Done' : `${m.progress}/${m.target}`}
                        </span>
                      </div>

                      <div className="mt-2.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-[width] duration-200 ${
                            m.completed ? 'bg-emerald-400' : 'bg-sky-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                        <span>Reward: +{m.xpReward} XP</span>
                        <span style={{ color: rewardEntry.color }}>
                          +{m.bonusAmount} {rewardEntry.name}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {/* Field Synthesis & Crafting Controls */}
              <div className="p-4 rounded-xl border border-amber-400/40 bg-slate-900/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <span className="font-display font-bold uppercase tracking-wider text-amber-300">
                    Field Resource Synthesis
                  </span>
                  <span className="text-slate-300">
                    Fuel {Math.round(fuel)}/{maxFuel}% · HP {health}/{maxHealth} · Energy {energy}/{maxEnergy}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="synthesize-fuel-btn"
                    onClick={() => {
                      const res = onSynthesizeFuel();
                      setCraftMessage(res.message);
                    }}
                    className="p-3 rounded-xl border border-amber-400/60 bg-amber-500/15 hover:bg-amber-500/25 text-left cursor-pointer transition-colors"
                  >
                    <div className="font-display font-bold text-xs text-amber-200">
                      Synthesize Rocket Fuel (+35% / +40%)
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1">
                      Uses 1 Magma Core OR 2 Ferrite + 1 Silicate
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="recharge-suit-btn"
                    onClick={() => {
                      const res = onRechargeSuit();
                      setCraftMessage(res.message);
                    }}
                    className="p-3 rounded-xl border border-sky-400/60 bg-sky-500/15 hover:bg-sky-500/25 text-left cursor-pointer transition-colors"
                  >
                    <div className="font-display font-bold text-xs text-sky-200">
                      Recharge Suit Energy &amp; Health
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1">
                      Uses 1 Bio Amber, 1 Cryo Prism, or 2 Silicate
                    </div>
                  </button>
                </div>

                {craftMessage && (
                  <p
                    data-testid="craft-status-msg"
                    className="text-xs font-medium text-emerald-300 pt-1"
                  >
                    {craftMessage}
                  </p>
                )}
              </div>

              {/* Resource Inventory Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {RESOURCE_ORDER.map((id) => {
                  const meta = RESOURCE_CATALOG[id];
                  const qty = inventory[id] ?? 0;
                  return (
                    <div
                      key={id}
                      className="p-3 rounded-xl border border-white/15 bg-slate-900/75 flex items-center gap-3"
                    >
                      <div
                        className="w-9 h-9 rounded-lg border border-white/20 flex items-center justify-center shrink-0 font-display font-bold text-sm tabular-nums text-slate-950"
                        style={{ backgroundColor: meta.color }}
                      >
                        {qty}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm text-white truncate">
                            {meta.name}
                          </span>
                          <span className="text-[10px] uppercase font-bold text-slate-400">
                            {meta.rarity}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                          {meta.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
