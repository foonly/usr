# Damage & Health

## Damage Monitor

Physical injuries are tracked using a 12-box monitor. As these boxes fill, the character accumulates severe physical strain, resulting in cumulative penalties applied to all trait rolls.

| Boxes Filled     | 1–2 | 3–4 | 5–6 | 7–8 | 9–10 | 11–12                 |
| ---------------- | --- | --- | --- | --- | ---- | --------------------- |
| **Dice Penalty** | 0   | -1  | -2  | -3  | -4   | **Incapacitated (INC)** |

- **Incapacitation:** At 11 or more filled boxes, the character becomes fully incapacitated and can no longer perform any physical or mental actions.

- **Lesser Damage Displacement:** Lesser wound types marked on the monitor are pushed off or overwritten when the character sustains more severe wounds. However, the total cumulative penalties from the filled boxes apply regardless of what wound types occupy them.

---

## Wound Types & Lethality

Attacks inflict specific categories of wounds, which determine how difficult they are to heal using resources.

| Wound Type   | Abbr. | HP Cost to Heal                    | Trauma Multiplier |
| ------------ | ----- | ---------------------------------- | ----------------- |
| **Stun**     | X     | 0 (Removes automatically via rest) | —                 |
| **Light**    | L     | 3 HP                               | —                 |
| **Moderate** | M     | 7 HP                               | 1                 |
| **Serious**  | S     | 12 HP                              | 2                 |
| **Deadly**   | D     | 16 HP                              | 3                 |

---

## Resisting Damage

When a character takes damage, they attempt to shrug off the worst of the physical impact before marking boxes on their Damage Monitor.

- **The Roll:** Roll a number of **D10s** equal to the incoming damage amount. The target number is the character's **Resistance** value for that specific wound tier.

- **Resistance Values:** These values are derived from the character's **Fortitude** attribute:

- _Stun Resistance:_ 90% of Fortitude (rounded up)

- _Light Resistance:_ 80% of Fortitude (rounded up)

- _Moderate Resistance:_ 70% of Fortitude (rounded up)

- _Serious Resistance:_ 60% of Fortitude (rounded up)

- _Deadly Resistance:_ 50% of Fortitude (rounded up)

- **Effect:** Each individual success rolled reduces the incoming damage by 1 box. Any remaining unresisted damage is marked on the Damage Monitor starting from the lowest open box.

---

## The Blood Pool & Shock

While the Damage Monitor tracks superficial and structural trauma, the **Blood Pool** tracks systemic vitality, circulatory volume, and internal wellness.

- **Max Blood Pool Capacity:** A character's maximum Blood Pool capacity is determined directly by their baseline physical constitution, calculated using their **Fortitude** attribute:

$$\text{Max Blood Pool} = 4 + \text{Fortitude}$$

- **Systemic Death:** If a character's Blood Pool is drained to **0**, they immediately expire from blood loss, organ failure, or systemic shock.
- **Hypovolemic Shock Threshold:** If a character loses **over half** of their maximum Blood Pool capacity, their body enters acute shock.
- _Consciousness Check:_ The character must pass a standard **Willpower check** (Normal Difficulty, 4 dice) at the start of every combat round to remain conscious.

- _Falter Modifier:_ Due to severe weakness, physical tasks suffer a -1 success penalty (making rolls fail and complications from rolling Tens trigger more easily).

---

## Trauma Checks

Sustaining significant physical injury risks immediate physical shock, severe hemorrhaging, or permanent impairment. A **Trauma Check** is triggered immediately whenever a character suffers a **Moderate (M), Serious (S), or Deadly (D)** wound and takes at least 1 box of unresisted damage past their Resistance roll.

- **The Roll:** Roll **2D10** and add the following modifiers:
- **+ Net Damage:** Add the exact number of damage boxes actually marked on the monitor from this hit. 1 per damage for Moderate, 2 for Serious, and 3 for Deadly.

## The Trauma Table

| Total Roll   | Narrative Result         | Immediate Mechanical Effect                                                                                                                                                                | Systemic Bleeding Status |
| ------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| **Up to 13** | **Glancing Blow**        | Shaken. No additional mechanical penalties.                                                                                                                                                | No Bleeding              |
| **14–16**    | **Faltering Pain**       | Must pass a **Willpower check** (Normal, 4 dice) or drop to Position **0** on the combat monitor.                                                                                          | No Bleeding              |
| **17–18**    | **Flesh Wound**          | The injury cuts deep into soft tissue but misses vitals.                                                                                                                                   | **Low Bleeding**         |
| **19–20**    | **Grizzled Scar**        | Bleeds heavily. The character gains a prominent, permanent scar across the impacted hit location (See _Trauma Sub-Table_).                                                                 | **Medium Bleeding**      |
| **21–22**    | **Blunt Trauma**         | The blow cracks skeletal structures or severely bruises internal systems. Drop prone and lose your next main action.                                                                       | **Low Bleeding**         |
| **23–24**    | **Bone Fracture**        | A bone is cracked, shattered, or dislocated. The character suffers a permanent minor impairment to an attribute or skill (See _Trauma Sub-Table_).                                         | **Low Bleeding**         |
| **25–26**    | **Arterial Gash**        | A major blood vessel is severed. The character immediately falls prone from sudden fluid loss.                                                                                             | **High Bleeding**        |
| **27–29**    | **Traumatic Knockout**   | The character is instantly knocked unconscious. They may attempt a **Willpower check** (Hard, 2 dice) at the start of each round to wake up.                                               | **Medium Bleeding**      |
| **30–31**    | **Severe Nerve Injury**  | Brutal trauma to the skull, spine, or nervous system. The character falls unconscious and permanently loses 1 point from an attribute (See _Trauma Sub-Table_).                            | **Low Bleeding**         |
| **32–34**    | **Catastrophic Maiming** | Complete destruction or mangling of a limb or organ. The character falls unconscious and permanently loses attribute and/or skill capability (See _Trauma Sub-Table_).                     | **High Bleeding**        |
| **35+**      | **Death's Door**         | The character collapses into a comatose state. They instantly lose 1D4 Blood Points from their pool right now.                                                                             | **High Bleeding**        |

---

## The Three Bleeding Levels & Triage

Bleeding represents ongoing fluid loss that actively depletes the character's Blood Pool over time.

Any failed medicine check causes a point of bleeding at the end of the procedure.

A Triage action done by the character on themselves has a -1 modifier.

### Low Bleeding:

The character loses **1 Blood Point every hour**.

_Triage Options:_

- **Stabilize:** Time: 5 minutes --- Requires a **Normal (4 dice) Treatment (Medicine) check** to stop all bleeding.

### Medium Bleeding:

The character loses **1 Blood Point every minute** (or every 12 combat rounds).

_Triage Options:_

- **Stop bleeding:** Time: 10 combat rounds --- Requires a **Normal (4 dice) First Aid (Medicine) check** to reduce to _Low Bleeding_.
- **Stabilize:** Time: 3 minutes --- Requires a **Tricky (3 dice) Surgery (Medicine) check** to completely stop bleeding.

### High Bleeding:

The character loses **1 Blood Point at the end of every combat round**. When performing triage, bleeding is temporarily halted.

_Triage Options:_

- **Keep alive:** Time: 1+ combat round --- This action requires a Normal (4 dice) First Aid (Medicine) check. If successful bleeding is stopped for as long as the character keeps doing the action.
- **Stop bleeding:** Time: 5 combat rounds --- Requires a **Tricky (3 dice) First Aid (Medicine) check** to reduce to _Medium Bleeding_.
- **Stabilize:** Time: 3 minutes --- Requires a **Hard (2 dice) Surgery (Medicine) check** to completely stop bleeding.

---

## Hit Location Trauma Sub-Table

When the Trauma Table results in a permanent scar, fracture, nerve injury, or maiming blow, the specific attribute or skill reduced is dictated by the **Hit Location** targeted by the initial attack:

### Head (Locations: Head A, Head B)

- **Grizzled Scar:** Facial disfigurement. Permanently lose **-1 to Charisma**. However, the character gains a +1 bonus success whenever using _Charisma_ for intimidation or interrogation tasks.

- **Bone Fracture:** Fractured jaw, orbital bone, or severe concussion. Permanently lose **-1 to Awareness**.

- **Severe Nerve Injury:** Traumatic brain injury. Permanently lose **-1 to Intelligence or Willpower** (player's choice).

- **Catastrophic Maiming:** Destroyed sensory organ or crushed skull. Permanently lose **-1 to Awareness** and **-1 to Intelligence**.

### Arms (Locations: Arms A, Arms B)

- **Grizzled Scar:** Jagged, deep scar along the limb. Purely narrative; no mechanical penalty.

- **Bone Fracture:** Poorly set bone or shattered joint. Permanently lose **-1 to one manual Skill** tied directly to that arm (e.g., _Melee_, _Ranged_, _Craftsmanship_, _Engineering_, or _Medicine_).

- **Severe Nerve Injury:** Chronic tremors or loss of fine motor control. Permanently lose **-1 to Initiative**.

- **Catastrophic Maiming:** Amputated, crushed, or fully paralyzed arm. Permanently lose **-1 to Initiative** and suffer a permanent -2 success penalty to all manual skill checks attempting to utilize that arm.

### Torso (Locations: Torso A, Torso B, Torso C)

- **Grizzled Scar:** Wide, prominent scar across the chest or back. Purely narrative; no mechanical penalty.

- **Bone Fracture:** Malformed rib cage or restrictive scar tissue limiting respiration. Permanently lose **-1 to Mobility**.

- **Severe Nerve Injury:** Deep internal trauma or spinal nerve damage causing chronic pain. Permanently lose **-1 to Willpower**.

- **Catastrophic Maiming:** Internal organ destruction or severe structural spinal deformation. Permanently lose **-1 to Fortitude** (dynamically shrinking maximum Blood Pool capacity by 1 point).

### Legs (Locations: Legs A, Legs B)

- **Grizzled Scar:** Deep scar tissue along the thigh or calf. Purely narrative; no mechanical penalty.

- **Bone Fracture:** Shattered knee or ankle resulting in a permanent, pronounced limp. Permanently lose **-1 to Mobility**.

- **Severe Nerve Injury:** Sciatic nerve damage or localized motor deficits. Permanently lose **-1 to Initiative**.

- **Catastrophic Maiming:** Severely crippled or entirely missing leg. Permanently lose **-1 to Fortitude** (dynamically shrinking maximum Blood Pool capacity by 1 point) and **-1 to Mobility**. Top running speed capabilities are permanently halved.

---

## Healing & Recovery

Characters use **Healing Points (HP)** to clear damage boxes.
HP is typically gained through rest (+1 for sleep, +1 for bed rest) or medical attention.

- **Stun:** Removed via rest or special actions (0 HP cost).

- **Blood Pool Recovery:** While a character is completely free of any active Bleeding Levels, they regain **1 Blood Point** per night of full sleep (+2 Blood Points if resting under the active care of someone utilizing the _Medicine_ skill).

- **Wound Recovery:** The body cannot mend deep structural wounds while it is suffering from blood loss. A character's Blood Pool must be completely full before they can spend accumulated **Healing Points (HP)** to clear damage boxes off their 12-box Damage Monitor. HP costs remain equal to the lethality of the wound box being cleared.

### Fate Chip Mitigation: The Red Chip

A character can spend their collected **Red Chips** to directly alter fate and cheat death via three distinct methods:

- **Option A: Negate damage:** When a character suffers damage they may expend a Red chip to negate half the damage (rounded down) before resisting.

- **Option B: Negate Trauma Roll (Instant Mitigation):** When a character suffers a Moderate, Serious, or Deadly wound, they may instantly expend a Red Chip _before_ rolling on the Trauma Table. The physical damage boxes are still fully marked on their 12-box monitor, but the Trauma Roll is entirely skipped. No bleeding, knockouts, or permanent injuries occur.

- **Option C: Adrenaline Clench (Emergency Stabilization):** An actively bleeding character can spend a Red Chip during their turn to immediately compress their wounds through pure adrenaline or improvised physical pressure. Doing so instantly reduces their current systemic Bleeding Level by one step (e.g., High becomes Medium, or Medium becomes Low) without requiring a skill roll or an action. Spending a Red Chip while suffering from Low Bleeding completely stops the hemorrhage.
