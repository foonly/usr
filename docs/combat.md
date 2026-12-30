# USR System: Combat Rules (v2.0 Draft)

## Combat Rounds

When engaged in combat, either melee or ranged, the GM may switch to turn-based combat. Combat in USR runs in a **single phase per round**, built around the **Position Monitor** (0–5).

### Round Flow

1. **Roll Initiative:** At the start of each round, every combatant rolls their **Initiative** trait using a number of dice equal to their **current Position** (0–5 dice). A combatant at Position **0** rolls no dice and scores **0** successes.
2. **Turn Order:** Combatants act from highest to lowest Initiative successes. Ties are broken first by **current Position** (higher acts first), and then by the character's **Initiative trait value**.
3. **Take Turns:** On their turn, each combatant gets normal movement and **one Main Action**, plus any **Position** spends they can afford.
4. **End of Round:** Once all combatants have acted, advance to the next round. `Acted` and `Full Defense` reset, and everyone re-rolls Initiative using their updated Position. `Position`, `Aim`, and `Reload` progress carry over between rounds unless broken.

In Foundry VTT, the GM uses the **Roll All** button at the start of each round to roll and sort everyone automatically, then steps through turns using standard Next Turn / Next Round controls. Activating a combatant's turn pans to and selects their token, and marks the previous combatant as acted.

## Combat Actions

Each combatant has **one Main Action** per round, alongside normal movement:

- **Attack:** Make a melee or ranged attack.
- **Full Defense:** Focus entirely on avoiding harm until the end of the round. All melee defenses for the rest of the round cost **0 Position** and roll **4D** (+ Weapon Defense Bonus) instead of 3D, and incoming ranged attacks against you suffer a **-1D** penalty. Full Defense may be taken on your turn, or declared **reactively** before your turn when attacked in melee (consuming your Main Action for the round).
- **Regain Position:** Catch your breath, reset your footing, or re-establish sightlines to recover **+3 Position** (up to the maximum of 5).
- **Aim:** Line up a ranged weapon on a target (see _Aiming_).
- **Reload:** Advance reloading a ranged weapon by 1 step (see _Reloading_).
- **Other:** Perform a non-combat task such as first aid, sprinting/dashing, unlocking a door, or interacting with an object.

## Position

Combat uses a **Position Monitor** (Value **0 to 5**, default **4**). Position does **not** regenerate passively; it only goes down as you spend it (or suffer trauma) unless you actively manage it via **Regain Position** or a **Black Fate Chip** (which maxes Position to 5).

Position determines your **Initiative dice pool** each round and can be spent on the following actions:

### 1 Position

- **Reactive Defense (Off-Turn):** Perform a melee defense (base **3D** + Weapon Defense Bonus) without using your Main Action, or after you have already acted this round. Defending in melee breaks any active Aim or Reload progress.
- **Tactical Sprint:** Move at **Fast** speed on your turn without spending your Main Action. Sprinting breaks any active Aim or Reload progress.

### 2 Position

- **Committed Strike (Melee Only):** Commit fully to a melee attack on your turn. Allows **Fast** movement (a charge) and lets the attacker choose one bonus for that attack:
  - **+1 Lethality** (e.g., Light → Moderate → Serious), **or**
  - **+2 Damage and +1 Impact**.
- **Snap-Aim (Ranged):** Immediately gain **+2 Aim successes** on your turn without spending a Main Action (see _Aiming_).
- **Quick Reload (Ranged):** Immediately gain **+1 Reload step** on your turn without spending a Main Action (see _Reloading_).

### 3 Position

- **Extra Attack:** Make an additional attack on your turn (melee, or ranged if the weapon still has ammunition in the magazine). A character cannot attack the same target twice in one round unless a previous attack roll against that target **failed** (a missed roll, not a defended attack).

## Defense

- **Melee Defense:** Base **3D (Tricky)** + Weapon Defense Bonus (unarmed defense is **-1**, i.e., 2D).
- **Full Defense:** Increases base Melee Defense to **4D (Normal)** + Weapon Defense Bonus, makes all melee defenses cost **0 Position** for the rest of the round, and imposes **-1D** on incoming ranged attacks for the rest of the round.

### Melee Hitlocation Table (2D10)

| Roll  | Location | Dice Cost | Lethality |
| :---: | :------- | :-------: | :-------: |
|   2   | Head A   |    -3     |    +2     |
|   3   | Head B   |    -3     |    +1     |
|   4   | Arms B   |    -2     |    -2     |
|  5-7  | Arms A   |    -2     |    -1     |
| 8-12  | Torso A  |    -1     |    +1     |
| 13-14 | Torso B  |    -1     |    +0     |
| 15-18 | Legs B   |    -2     |    -1     |
| 19-20 | Legs A   |    -2     |    +0     |

### Ranged Hitlocation Table (2D10)

| Roll  | Location | Lethality |
| :---: | :------- | :-------: |
|   2   |  Head A  |  Deadly   |
|   3   |  Head B  |  Serious  |
|  4-6  |  Arms A  | Moderate  |
|   7   |  Arms B  |   Light   |
|   8   | Torso A  |  Deadly   |
| 9-12  | Torso B  |  Serious  |
| 13-14 | Torso C  | Moderate  |
| 15-18 |  Legs B  | Moderate  |
| 19-20 |  Legs A  |  Serious  |

## Aiming & Range

### Aiming

To fire using the **Aimed Range Table**, a combatant must accumulate enough **Aim successes** for the desired range band (**Short: 1**, **Medium: 2**, **Long: 3**, **Very Long: 4**).

- **Aim Action (Main Action):** Roll **Ranged** (Normal difficulty, 4D, using the weapon's specialization if applicable) against a target. Add the rolled successes to your current Aim pool against that target.
- **Snap-Aim (2 Position):** Immediately gain **+2 Aim successes** on your turn.
- **Carryover & Follow-Up Shots:** When you fire an aimed shot, subtract the range band's Aim requirement (`1 / 2 / 3 / 4`). As long as your aim is not broken, your remaining Aim for follow-up shots on the same target becomes **1 + carryover** (1 free Aim for staying on target, plus any unused excess Aim).
- **Fire Modes & Walking Fire:** Aiming applies to **Single Shot**, **Burst Fire**, and **Auto Fire**. In **Auto Fire**, you may fire at an Aimed range band before accumulating all required Aim successes by taking a **-1D penalty per missing Aim success**, simulating walking the fire onto the target.
- **Breaking Aim:** Aim is immediately lost if you change target, move fast / sprint, defend in melee, take damage, reload, or fire an unaimed shot.

### Normal Range Table

| Accuracy | Point Blank (6D) | Short (4D) | Medium (3D) | Long (2D) | Very Long (1D) |
| :------: | :--------------: | :--------: | :---------: | :-------: | :------------: |
|    0     |        2         |     3      |      6      |    11     |       15       |
|    1     |        2         |     5      |     15      |    20     |       30       |
|    2     |        3         |     7      |     20      |    33     |       55       |
|    3     |        4         |     10     |     25      |    45     |       80       |
|    4     |        4         |     13     |     35      |    60     |      110       |
|    5     |        4         |     15     |     45      |    75     |      130       |

_Note: Weapons with Accuracy 6 or 7 use the same Normal Range distances as Accuracy 5._

### Aimed Range Table

| Accuracy | Short (4D/Aim 1) | Medium (3D/Aim 2) | Long (2D/Aim 3) | V. Long (1D/Aim 4) |
| :------: | :--------------: | :---------------: | :-------------: | :----------------: |
|    0     |        4         |         8         |       15        |         25         |
|    1     |        12        |        20         |       35        |         50         |
|    2     |        25        |        40         |       60        |        100         |
|    3     |        50        |        90         |       140       |        180         |
|    4     |        60        |        100        |       190       |        350         |
|    5     |        70        |        130        |       240       |        500         |
|    6     |        80        |        150        |       300       |        700         |
|    7     |       100        |        180        |       400       |        900         |

## Reloading

Each ranged weapon has a **Reload** rating (number of actions required to complete a reload) and an optional **Rounds per Reload** value:

- **Reload `0` (Bows, Thrown Weapons):** No separate reload action is required; attacks draw ammunition directly from the character's carried **Ammo** pool.
- **Magazine / Whole Reload (Default):** Spending a **Main Action** to Reload advances reload progress by **1 step**. Once progress reaches the weapon's **Reload** rating, the magazine is refilled to capacity (from carried **Ammo**).
- **Loose Rounds (Revolvers, Tube Shotguns, etc.):** If a weapon specifies **Rounds per Reload** (`1+`), completing the weapon's reload steps loads that many rounds directly into the magazine (up to capacity), allowing the wielder to fire partially loaded.
- **Quick Reload (2 Position):** Gain **+1 Reload step** on your turn without spending a Main Action (allowing a `Reload 1` weapon to reload and fire in the same turn, or advancing a slower reload by two steps in one turn).
- **Interrupted Reload:** Defending in melee, sprinting, taking damage, attacking, or switching actions interrupts an incomplete reload and resets reload progress to **0**.

## Weapons & Armor

### Ranged Weapons

- **Damage:** 1 to ~10. This is the amount of damage the weapon makes. The lethality is determined from the hit location.
- **Penetration:** 0 to ~6. This value negates armor.
- **Lethality Modifier:** -4 to +2, usually 0. Can modify the weapon to be less or more lethal.
- **Accuracy:** 0 to 7. Determines the accuracy and effective range of the weapon.
- **Shots:** 1+ Determines how many shots the weapon can fire between reloads.
- **Reload:** 0+ Number of reload actions required to reload the weapon (`0` means no separate reload action is needed).
- **Rounds per Reload:** Optional (`0` = refill entire magazine; `1+` = loose rounds loaded per completed reload).
- **Burst Value:** Optional numeric value for firearms representing the approximate number of rounds fired in a short burst. Allows the selection of Burst and Auto fire modes.

### Burst Fire and Auto Fire

For firearms that support rapid fire, a weapon may have a **Burst Value** greater than 1. This unlocks three fire modes:

- **Single Shot:** Resolves as a normal ranged attack, consuming 1 round.
- **Burst Fire:** Randomizes the number of rounds fired between 50% and 150% of the weapon's Burst Value (capped by the remaining magazine size).
- **Auto Fire:** Randomizes the number of rounds fired between 200% and 300% of the weapon's Burst Value (capped by the remaining magazine size).

#### Resolution and Hits

Rounds fired are subtracted from the weapon's magazine.

- If the attack roll fails (0 successes), the attack is resolved as a complete miss with a dedicated summary card showing how many rounds were fired and missed.
- If the attack roll yields 1 success, the attack is resolved as a single normal hit.
- If the attack roll yields more than 1 success, each additional success represents an additional hit on the target, up to the total number of rounds fired (i.e. `Total Hits = Math.min(successes, roundsFired)`).

#### Hit Location, Deflection, and Armor

Each individual hit is calculated as having exactly 1 success for damage resolution. Roll 2d10 for hit location and resolve armor/deflection individually for each hit. Deflected hits (damage reduced to 0 by armor) are ignored.

#### Merging Damage

All non-deflected hits have their damage and lethality merged into a single final attack value:

1. Assign a calculated value to each non-deflected hit using its damage and a lethality weight multiplier:
   - **Stun:** x1
   - **Light:** x2
   - **Moderate:** x3
   - **Serious:** x4
   - **Deadly:** x5
2. The hit with the highest calculated value is used as the **base hit** (defining the base damage and base lethality type). In case of a tie, the higher lethality type is preferred.
3. The calculated values of all other hits are summed up, divided by 2, and added to the base hit's calculated value:
   $$\text{Total Value} = \text{Base Value} + \frac{\sum \text{Other Values}}{2}$$
4. Divide the total value by the base hit's damage type weight and round up to find the final damage value of the merged attack.

### Melee Weapons

- **Damage:** 1 to ~8. This is the amount of damage the weapon makes.
- **Lethality:** Stun, Light, Moderate, Serious, Deadly. The lethality of the damage the weapon causes.
- **Quickness:** 0 to ~6. Speed and nimbleness of the weapon.
- **Impact:** 0 to ~4. The force of the weapon's impact.
- **Defense Bonus:** 0 to 3. The bonus to defense when using this weapon.
- **Reach:** 0 to 3. How much extra reach the weapon gives the wielder.

### Armor

- **Cover:** 1 to 6. How much of the body part it covers.
- **Impact:** 1 to ~5. How much impact protection the armor has.
- **Deflect Die:** None, D2, D4, D6, or D8. Determines the dice (2) used for deflecting damage.
- **Deflect Bonus:** 0 to ~8. The bonus to the deflect roll.

### Resolving Armor

Armor protects a hit whenever the rolled Hit Location's body area (**Head**, **Torso**, **Arms**, or **Legs**) is covered by equipped armor. If multiple pieces of equipped armor cover the same area, use the highest **Deflect Die**, highest **Deflect Bonus**, and highest **Impact** among them.

#### Ranged Attacks vs. Armor

1. Roll Armor Deflection: `2 × Deflect Die + Deflect Bonus` (or just `Deflect Bonus` if Deflect Die is `None`).
2. Subtract the weapon's **Penetration**:
   $$\text{Net Deflect} = \max(0, \text{Deflection} - \text{Penetration})$$
3. Reduce incoming damage (`Weapon Damage + Successes`) by `Net Deflect` (minimum 0).

#### Melee Attacks vs. Armor

When a melee attack hits an armored location without bypassing the armor, resolve both **Deflection** and **Impact** and apply the single worse result for the target (so the defender only resists once):

1. **Primary Damage vs. Deflection:**
   - Roll Armor Deflection (`2 × Deflect Die + Deflect Bonus`).
   - $$\text{Primary Damage} = \max(0, (\text{Weapon Damage} + \text{Net Successes}) - \text{Deflection})$$
   - Uses the weapon's normal (hit-location-modified) **Lethality**.
2. **Impact (Blunt Trauma Through Armor):**
   - Even if Deflection stops the blow, concussive force can still injure the wearer through the armor:
   - $$\text{Impact Damage} = \max(0, (\text{Weapon Impact} + \text{Net Successes}) - \text{Armor Impact})$$
   - **Impact Lethality** is **Stun** if the weapon's lethality is Stun, or **Light** for weapons of Light lethality or higher.
3. **Final Result:** If only one of Primary Damage or Impact Damage is greater than 0, apply it. If both are greater than 0, compare them using the Burst Fire lethality weights (`Damage × Weight`, where **Stun** = 1, **Light** = 2, **Moderate** = 3, **Serious** = 4, **Deadly** = 5) and apply the higher weighted result (on a tie, use the higher lethality).

#### Bypassing Armor (Aiming for Gaps)

Before rolling a melee attack, the attacker may declare an attempt to slip past the defender's armor:

- **Attack Dice Penalty:** $\min(-1, \text{Weapon Quickness} - \text{Armor Cover})$, using the target's highest equipped Cover (or the Cover of the targeted area on a called shot). There is always at least a **-1** die penalty.
- **Defense:** Resolved normally; the reduced attack dice pool naturally makes the attack easier to defend against.
- **Effect on Hit:** A successful bypass completely ignores the target's armor—full Weapon Damage + Net Successes apply at full Lethality.
