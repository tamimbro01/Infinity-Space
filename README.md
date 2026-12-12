<div align="center">

# 🚀 INFINITY SPACE

**A 3D Open-World Space Exploration, Rocket Flight & Arcade Space Combat Adventure**

*Walk across alien frontiers, blast off from the launchpad into seamless outer space, warp between procedural planets, battle alien fleets, and shatter rogue worlds with planet-buster missiles.*

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=0B1020)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL_3D-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-Bundler-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)

<br />

<img src="docs/screenshots/01-title-frontier.png" alt="Infinity Space — Aurelia Prime Frontier Title Screen" width="100%" />

</div>

---

## ✨ Gameplay Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/02-surface-exploration.png" alt="On-Foot Planet Exploration and Scanner Pulse" width="100%" />
      <br />
      <strong>🌍 Frontier Exploration & Scanner Pulse</strong>
      <br />
      <sub>Explore <b>Aurelia Prime</b> on foot, scan crystal veins and ancient ruins (<code>R</code>), battle alien wildlife with your blaster rifle, and sprint to the launchpad.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/03-cockpit-lasers.png" alt="First-Person Rocket Cockpit and Twin Laser Cannons" width="100%" />
      <br />
      <strong>🛸 Cockpit Instrumentation & Twin Lasers</strong>
      <br />
      <sub>Board the rocket (<code>E</code>) for full cockpit telemetry, attitude horizon indicator, target lock readout, and rapid-fire twin wing-cannon bursts.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/04-space-combat-combos.png" alt="Deep-Space Chase Combat, Combo Streak, and Floating Damage Numbers" width="100%" />
      <br />
      <strong>💥 Deep-Space Combat, Combos & Planet-Busters</strong>
      <br />
      <sub>Dogfight orbiting alien saucers in chase view, build arcade combo ranks (<code>COMBO</code> → <code>BLITZ</code> → <code>COSMIC KO</code>), and fracture procedural worlds in 2 missile hits.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/01-title-frontier.png" alt="Seamless Planet-to-Space Vista" width="100%" />
      <br />
      <strong>🌌 Seamless Surface-to-Orbit Universe</strong>
      <br />
      <sub>Zero loading screens between planetary surfaces, atmospheric re-entry heat, EVA zero-G spacewalks, and procedural galactic sectors.</sub>
    </td>
  </tr>
</table>

---

## 🎮 Key Features

### 🚀 Seamless Rocket Flight & Orbital Landings
- **Surface-to-Space Transition**: Ignite engines on the launchpad (`Space`), climb through dynamic atmospheric sky gradients into starry deep space with **floating-origin precision**.
- **3 Camera Views (`C`)**: Switch seamlessly between **First-Person Cockpit**, **Third-Person Chase**, and **Cinema Orbit**.
- **Automated Re-Entry & Landing (`L`)**: Approach any procedural world and engage automated atmospheric entry with heat telemetry, landing orientation alignment, and radial planetary touchdown.
- **Zero-G EVA Spacewalk (`F`)**: Exit your rocket mid-flight in outer space, maneuver with jetpack thrusters, harvest floating resources, and re-board (`E`).

### ⚔️ Arcade Fighting-Game Space Combat
- **Rapid Twin Wing-Cannon Lasers**: Hold **Left-Click** or **`Q`** to fire twin cyan laser beams converging straight onto locked enemy ships or planets.
- **2-Hit Planet-Buster Homing Missiles**: Press **Right-Click** or **`B`** to launch high-speed long-range homing missiles (`420 m/s`, up to ~6.7 km range). Crack procedural planets to `50%` on hit 1 and shatter them into harvestable crystal asteroid debris on hit 2 (*Aurelia Prime stays protected by its orbital shield*).
- **Combo Streaks & Floating Popups**: Chain hits to climb arcade combo ranks (**`COMBO`** → **`HYPER HIT`** → **`BLITZ`** → **`ULTRA`** → **`COSMIC KO`**) with impact hitstop, expanding shockwave rings, and world-projected floating damage numbers (`-48`, `-160 MISSILE KO!`, `CRACKED 50%`, `PLANET SHATTERED!`).
- **Alien Fleets & Handheld Blaster**: Battle patrolling interceptors and raiders around planets, or fight surface creatures and space threats using your handheld blaster rifle.

### 🪐 Procedural Galaxy, Wildlife & Progression
- **7 Distinct Biomes**: Explore procedurally generated worlds across **Desert, Ice, Forest, Volcanic, Toxic, Crystal, and Ocean** biomes with unique gravity (`m/s²`), surface temperatures, moons, and planetary rings.
- **Living Ecosystems**: Encounter **peaceful, neutral, hostile, and giant** alien creatures alongside ancient sanctuaries and rare mineral deposits.
- **Galaxy Map & Hyperspace Warp (`G`)**: Filter worlds by biome, inspect surface hazards, set **Auto-Fly Lock (`T`)**, or warp directly across sectors.
- **Missions, Crafting & Leveling (`J`)**: Track frontier expeditions, synthesize rocket fuel or suit energy from harvested ores, and level up your Explorer rank with persistent `localStorage` saves.

---

## 🕹️ Controls

| Mode | Action | Key / Input |
| :--- | :--- | :--- |
| **On-Foot & EVA** | Move / Strafe | `W` `A` `S` `D` |
| | Sprint / Jetpack Boost | `Shift` |
| | Jump / Ascend | `Space` |
| | Handheld Blaster Rifle | `Left-Click` or `Q` |
| | Scanner Pulse | `R` |
| | Harvest / Activate Ruin / Board Rocket | `E` |
| **Rocket Flight** | Pitch & Yaw | `W` `S` `A` `D` or **Mouse Aim** |
| | Roll Left / Right | `Z` / `E` |
| | Throttle Up / Boost | `Shift` |
| | Launch / Brake | `Space` / `X` |
| | Fire Rapid Twin Lasers | Hold `Left-Click`, `Q`, or `Enter` |
| | Launch Homing Planet-Buster Missile | `Right-Click` or `B` |
| | Toggle Auto-Fly Lock | `T` |
| | Initiate Landing / Exit EVA | `L` / `F` |
| | Cycle Camera (Cockpit / Chase / Cinema) | `C` |
| **Global HUD** | Galaxy Map / Missions & Cargo | `G` / `J` |
| | Mute Audio / Pause | `M` / `P` or `Esc` |

---

## 🛠️ Tech Stack & Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **3D Engine**: Three.js (procedural planetary meshes, instanced projectiles/explosions/rings, floating-origin coordinate management)
- **Audio**: Procedural Web Audio synthesizer (`src/game/audio.ts`) for thrusters, laser bursts, missile launches, and discovery chimes
- **Testing**: Built-in Node.js test suite (`node:test`) validating physics, spherical terrain, survival hazards, combat, and 2-hit planet destruction

```text
├── docs/screenshots/          # Gameplay showcase images for README
├── src/
│   ├── App.tsx                # Root game shell, HUD overlays & state bridge
│   ├── components/            # Modular HUD, Minimap, Galaxy Map, Missions & Touch Controls
│   └── game/
│       ├── GameEngine.ts      # Main Three.js simulation, camera, input & telemetry loop
│       ├── combat.ts          # Projectiles, homing missiles, planet-busters & hit events
│       ├── combatRenderer.ts  # Instanced laser bolts, alien ships, shockwaves & rings
│       ├── physics.ts         # On-foot & spherical planet gravity/collision physics
│       ├── rocketPhysics.ts   # 6-DOF rocket attitude, autopilot & orbital entry physics
│       ├── universe.ts        # Deterministic procedural galaxy & 7-biome generator
│       ├── creatures.ts       # Peaceful, neutral, hostile & giant alien AI behaviors
│       ├── exploration.ts     # Ruins, rare crystals, crafting & mission progression
│       └── *.test.ts          # Automated simulation unit tests (physics, phase4, phase5)
├── package.json
└── vite.config.ts
```

---

## 🚀 Run Locally

### Prerequisites
- **Node.js** `v20+` and **npm**

### Setup & Development
```bash
# 1. Install dependencies
npm install

# 2. Start the development server (runs on http://localhost:3000)
npm run dev
```

### Build, Lint & Run Tests
```bash
# Type-check with TypeScript
npm run lint

# Run simulation unit tests
npx tsx --test src/game/*.test.ts

# Build production bundle (outputs to dist/)
npm run build
```

---

## 🐙 Push to GitHub (Free)

You can host the code on GitHub for free in under 2 minutes:

```bash
# 1. Initialize Git (if not already initialized)
git init

# 2. Stage all project files & screenshots
git add .
git commit -m "Initial commit: Infinity Space 3D Explorer & Space Combat"

# 3. Create a free repository on github.com/new named "infinity-space", then push:
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/infinity-space.git
git push -u origin main
```

---

<div align="center">
  <sub>Built with Three.js, React & TypeScript — Explore Infinite Worlds.</sub>
</div>
