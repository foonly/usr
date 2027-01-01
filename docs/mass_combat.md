# USR System: Mass & Unit Combat Rules (v2.0 Draft)

When a battle involves dozens or hundreds of combatants, running every soldier individually breaks down. Mass Combat zooms out so an entire battle resolves in **3–5 brisk Battle Turns** (each representing roughly **5–15 minutes** of fighting), while reusing USR's core dice pool, Position/Cohesion, Damage, and Trauma rules—and allowing seamless **Zoom-In** scenes for personal combat whenever Player Characters take center stage.

---

## Units

A **Unit** represents an organized fighting group (a platoon, company, cavalry squadron, artillery battery, or mob) and uses the same 1–7 trait scale as characters. Keep most battles to **2–4 units per side** (e.g., Left Flank, Center, Right Flank, Reserve).

### Unit Stats

- **Combat (1–7):** Training, skill, and fighting effectiveness.
  - _Examples:_ Levies / Mob (`2`), Militia (`3`), Regulars (`4`), Veterans (`5`), Elite Guard (`6`).
- **Morale (1–7):** Discipline, leadership, and resolve under fire (used like Willpower).
- **Scale (Tier 0–4):** Approximate headcount on a logarithmic scale.
- **Cohesion (0–5, default 4):** Formation integrity, momentum, and tactical footing (functions like personal **Position**).
- **Strength (6-Box Track):** Unit casualties and wear, applying cumulative dice penalties.
- **Tags (2–3 words):** Notable battlefield traits such as _Cavalry_, _Heavy Armor_, _Artillery_, _Rifled_, _Fortified_, _Disciplined_, or _Mounted_.
- **Typical Weapon Profile:** One standard melee and/or ranged weapon line (e.g., _Musket: Dmg 4, Pen 1_ or _Saber: Dmg 3, Moderate_), used only if a PC is hit by a **Battle Hazard**.

### Scale Tiers

| Scale Tier | Group Size | Approximate Count |
| :--------: | :--------- | :---------------: |
| **0** | Individual / Party | 1–5 |
| **1** | Squad / Platoon | ~10–25 |
| **2** | Company / Squadron | ~50–100 |
| **3** | Battalion / Regiment | ~200–500 |
| **4** | Brigade / Army | 1,000+ |

### Strength & Casualty Track (6 Boxes)

As a unit takes casualties, mark boxes on its 6-box Strength track:

| Boxes Marked | Condition | Dice Penalty | Effect |
| :----------: | :-------- | :----------: | :----- |
| **0–1** | Steady | `0` | Full fighting effectiveness |
| **2** | Bloodied | `-1D` | Minor disruption |
| **3** | Battered | `-2D` | **Half Strength:** triggers a Morale Check when crossed |
| **4** | Depleted | `-3D` | Heavy losses |
| **5** | Shattered | `-4D` | Barely holding formation |
| **6** | **Broken** | — | Unit collapses, routs, or surrenders |

---

## Handling Asymmetry

Asymmetric fights (outnumbered elites, fortified walls, cavalry vs. infantry, modern firearms vs. spears) use two simple difficulty modifiers rather than separate lookup tables:

1. **Scale Difference (±1D per tier):** When two units of different Scale clash, the larger unit gains **+1D** and the smaller unit takes **-1D** per tier of difference (clamped to USR's standard difficulty ladder: `6D` down to Negative Difficulty).
   - _Example:_ 300 Militia (Tier 3, Combat `2`) vs. 80 Veterans (Tier 2, Combat `5`) is a 1-tier gap → Militia roll **5D** vs. `2`, Veterans roll **3D** vs. `5`.
2. **Tactical, Terrain & Tech Advantage (±1D or ±2D):** Applied narratively from unit **Tags** and battlefield position:
   - **+1D:** Favorable terrain (high ground, cover), advantageous matchup (cavalry in open ground, superior armor/firearms), or flanking.
   - **+2D:** Overwhelming advantage (stone fortifications, entrenched choke points negating superior numbers, artillery or rifles against unarmored spears).

---

## Battle Turn Flow

Each Battle Turn covers 5–15 minutes of fighting and runs in four steps:

### 1. Orders & PC Actions

- Each unit chooses its stance/order for the turn: **Engage / Press**, **Hold / Defend**, **Maneuver** (1 Cohesion), or **Regroup** (recover **+3 Cohesion**, max 5, cannot press an attack).
- Each **Player Character** chooses an **Exposure Level** and takes **one Battle Action** (see _Player Characters in Battle_).

### 2. Resolve Unit Clashes

Each pair of clashing units makes an opposed **Combat** roll:

- **Base Pool:** Normal (**4D**)
- **Modifiers:**
  - Scale difference (`±1D` per tier)
  - Terrain, Tags & tactical advantage (`±1D` or `±2D`)
  - Unit Strength penalty (`0` to `-4D`)
  - PC Battle Action bonuses (capped at **+2D** direct bonus per unit per turn)
  - **Hold / Defend order:** `+1D` to resist losses, but inflicts at most 1 Casualty even on a win.

**Clash Outcomes (Compare Successes):**

- **Clear Win (Net Successes ≥ 1):** The losing unit marks **Casualty boxes equal to Net Successes** and loses **1 Cohesion** (or **2 Cohesion** if flanked or overwhelmed).
  - _Press the Advantage (2 Cohesion):_ Before rolling, a unit may spend **2 Cohesion** to commit to a shock charge or heavy barrage, inflicting **+1 Casualty** if it wins the clash.
- **Tie (Net Successes = 0):** In close combat, a bloody grind inflicts **1 Casualty** on both sides (in ranged skirmishing, both sides instead lose **1 Cohesion**).

### 3. Morale Checks

A unit must immediately roll a **Morale Check** (`Morale` trait, Normal **4D** minus Strength penalty) whenever any of the following occur:

- Its Strength track crosses **3 boxes** (Half Strength) or **5 boxes** (Shattered).
- Its **Cohesion drops to 0**.
- Its commander is killed or an adjacent friendly unit routs.

**Morale Results:**

- **Success (1+ successes):** The unit holds steady.
- **Failure (0 successes):** The unit becomes **Wavering** (suffers **-1D** on clashes and cannot press forward; must spend a turn **Regrouping** or receive a successful PC **Rally** to clear). If already **Wavering**, it **Routs** and leaves the battle.
- **Critical Failure:** The unit **Routs** immediately.

### 4. Resolve PC Battle Hazards

Any PC exposed to enemy fire or melee resolves their **Battle Hazard** for the turn (see below).

---

## Player Characters in Battle

PCs are the decisive lever in a battle. Each Battle Turn, every PC chooses an **Exposure Level** and performs **one Battle Action**.

### Battle Actions

- **Lead / Command** (`Charisma [Leadership]`, `Intelligence`, or `Naval`, Normal 4D):
  - **1–2 successes:** Grant **+1D** to your unit's clash roll this turn, **or** restore **+2 Cohesion** (and clear **Wavering**).
  - **3+ / Critical:** Grant **+2D** (or **+1D** and **+2 Cohesion**).
- **Fight in the Line** (`Melee` or `Ranged`, Normal 4D — requires **Front Line** or **Exposed**):
  - **1–2 successes:** Grant **+1D** to your unit's clash roll (or **+1** net success if your unit is Tier 1–2).
  - **3+ / Critical:** Grant **+1D** and strip **-1 Cohesion** from the opposing unit.
- **Support / Field Medicine / Engineering** (`Medicine`, `Engineering`, `Survival`, Normal 4D):
  - **Field Triage (`Medicine`):** Prevent **1 Casualty box** suffered by a friendly unit this turn (or stabilize a wounded PC/officer).
  - **Field Works / Ordnance (`Engineering`):** Grant **+1D** defensive cover, repair a fortification, or boost an artillery barrage.
- **Keep Head Down (Defensive):** Sacrifice your Battle Action this turn to focus entirely on survival—automatically avoid the turn's Battle Hazard unless your unit **Routs** (in which case you roll Defense with **+1D**).
- **Heroic Objective (Zoom-In):** Rather than trading blows with an entire regiment, PCs can target a **force multiplier**—sniping an enemy officer, spiking an artillery piece, blowing a bridge, holding a narrow breach, or dueling an enemy champion.
  - **Zoom In** to standard USR personal combat for **2–4 rounds** (or resolve as a high-stakes skill challenge).
  - Winning a Zoom-In objective produces a major battlefield swing: removing an enemy **Tag** (e.g., _Artillery_ or _Fortified_), dropping enemy Cohesion by **2–3**, inflicting **1–2 Casualties**, or forcing an immediate **Morale Check**.

_Guardrail:_ Direct PC bonuses from **Lead** and **Fight in the Line** cap at **+2D** total per unit per Battle Turn. To swing a heavily lopsided battle beyond that, PCs should pursue **Heroic Objectives** or exploit terrain.

---

### Exposure & Battle Hazards (How PCs Get Hurt)

At the start of each Battle Turn, each PC's position on the battlefield sets their **Exposure**:

| Exposure | Typical Role | Hazard Trigger |
| :--- | :--- | :--- |
| **Rear / Safe** | Command hilltop, field hospital, reserve | None — **unless** the friendly line routs or is flanked. |
| **Exposed** | Near the lines, sniping, sabotage, courier | Faces a **Battle Hazard** if their unit **loses** the clash, **routs**, or if the PC rolls a **Complication / Critical Failure** on their Battle Action. |
| **Front Line** | Leading a charge, melee line, holding a breach | **Always** faces a **Battle Hazard** every turn (grants full leverage for **Fight in the Line** and front-line **Leadership**). |

#### Resolving a Battle Hazard

1. **Determine Incoming Threat** from how the PC's local clash went this turn:

| Local Clash Outcome | Front Line Threat | Exposed Threat | Rear Threat |
| :--- | :---: | :---: | :---: |
| **Friendly Win** | **1** | — | — |
| **Tie / Grind** | **2** | — _(1 on Complication)_ | — |
| **Friendly Loss** | **3** | **2** | — |
| **Friendly Rout / Overrun** | **4** | **3** | **2** |

2. **PC Defends Once:**
   - **Close Combat / Chaos:** Roll **Melee Defense** (base **3D** + Weapon Defense Bonus, using weapon specialization if applicable).
   - **Ranged Volley / Artillery:** Roll **Mobility** or **Awareness** (**3D**, or **4D** with solid cover).
   - Fate Chips (**White / Green / Blue**) may be used normally on this roll.
3. **Apply Real USR Damage (if Threat > Defense Successes):**
   - `Net Successes = Threat − Defense Successes`.
   - Resolve a normal hit using the opposing unit's **Typical Weapon Profile** (`Weapon Damage + Net Successes`): roll **2d10 Hit Location**, apply the PC's equipped **Armor** (Deflection & Impact), allow **Red Fate Chip** mitigation, roll **Fortitude Resistance**, mark the **12-box Damage Monitor**, and trigger **Trauma / Bleeding** if a Moderate+ wound gets through.
   - _Optional (Narrative Escape):_ If a PC is hit while **Rear** or **Exposed** and spends a **Black Fate Chip**, they can narrowly dive clear of the hazard instead of taking the hit.

---

## Example Battle Sketch

> **The Bridge at Millford:** 60 Town Militia (Tier 2, Combat `3`, Morale `3`, Cohesion `4`, Tag: _Stone Bridge_) hold a narrow bridge against 250 Rebel Foot (Tier 3, Combat `4`, Morale `4`, Cohesion `4`, Tag: _Muskets_).
>
> - **Baseline Asymmetry:** Rebels have +1 Scale (`+1D`), but the narrow stone bridge gives the Militia `+2D` defensive advantage (`-1D` net to Rebels, `+1D` net to Militia).
> - **Turn 1:** PC Officer (Exposed) rolls `Charisma [Leadership]` and scores 2 successes (`+1D` to Militia). PC Marksman (Exposed) initiates a **Zoom-In** attempt to snipe the Rebel captain (`Ranged` + Aim). Militia roll `5D` vs `3`, Rebels roll `3D` vs `4` → Militia win by 1, inflicting 1 Casualty and dropping Rebel Cohesion to `3`. Because the Militia won, neither Exposed PC faces a Battle Hazard.
> - **Turn 2:** The Marksman drops the Rebel captain in the Zoom-In scene, forcing an immediate **Morale Check** and stripping `-2` Cohesion (Rebels drop to Cohesion `1`, leaving them unable to spend 2 Cohesion to Press the Advantage). The Militia hold firm, pushing the Rebels to 3 Casualties (Half Strength), where they fail Morale and become **Wavering**.
