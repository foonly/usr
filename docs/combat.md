# USR System: Combat Rules (v2.0 Draft)

## Combat Rounds

When engaged in close combat, either melee or ranged, the GM may choose to switch to turn based combat. Turn based combat in USR is organized into three distinct phases per round. In FoundryvTT the GM manages these phases using the Combat Tracker.

### Phase 1: Define Actions

In this phase, all participants determine their plan for the round.

- **Stance Selection:** Choose between Aggressive, Neutral, or Defensive.
- **Targeting:** Select a target combatant from the list or enter a custom target.
- **Movement:** Specify movement speed (None, Slow, or Fast).
- **Stance Effects:** Aggressive stances allow Fast movement and easier initiative (Difficulty 6), while Neutral stances limit movement to Slow and have standard initiative (Difficulty 4). Defensive stances focus on protection and roll a harder (Difficulty 2) initiative.

### Phase 2: Resolve Initiative

Once actions are defined, participants roll for initiative.

- **Rolling:** Click the d20 icon in the tracker to roll. Aggressive stances roll 6 dice (Routine), Neutral 4 dice (Normal), and Defensive 2 dice (Hard).
- **Comparison:** The system automatically compares successes against targets. A combatant wins initiative if they have more successes than their target.

### Phase 3: Resolve Combat

The GM decides the final order of execution based on the results from Phase 2.

- **Activating Combatants:** The GM clicks the "Play" icon next to a combatant to start their turn.
- **Automation:** Activating a combatant automatically:
  - Sets them as the active turn in Foundry.
  - Pans the map to their token and selects it.
  - Automatically targets their chosen opponent in the Foundry interface.
  - Marks the _previous_ active combatant as "Acted" (indicated by a checkmark).
- **Acted State:** Combatants can be manually toggled as "Acted" using the checkmark icon.

Once all combatants have acted, the GM advances to the next round, which resets the tracker for Phase 1.

## Combat actions

Each combatant has one main action that they can perform each round. This can be an attack or a defensive action, or even something not directly related to the combat, like reloading a weapon, unlocking a door or something similar.

In addition some extra actions can be performed by using position. A defensive action can always be performed by paying a point of position. Special rules may allow other actions as well.

## Stances

In the first phase the combatants choose their stance out of 3 possibilities. The chosen stance affects the initiative roll, defensive rolls and how difficult the character is to hit.

### Aggressive Stance

In aggressive stance the character prioritizes mobility and offensive actions over defense. Aggressive stance gives the character a higher initiative roll of 6 dice, but rolls 2 dice for defense.

### Neutral Stance

In neutral stance the character balances mobility and defense, with a standard initiative roll of 4 dice and a defense roll of 3 dice.

### Defensive Stance

In defensive stance the character focuses on defense. Defensive stance rolls 2 dice for initiative, and gets a +2 position increase (up to the maximum of 5) when entering Phase 2 (before initiative is rolled). Defensive stance rolls 4 dice for defense and can perform defensive actions without paying position. Attacks from defensive stance always have a -1 modifier (attacks are rolled with 3 instead of 4 dice).

## Position

Combat uses a **Position Monitor** (Value 0 to 5, default 4).

Position can be gained by pre-buying a position boost in Phase 1. The character may choose to use a success from the initiative roll to increase their position. If this action is taken, one of the initiative successes will be used for the position increase. If the initiative roll fails, the position is not gained. If the used success reduces successes to 0, the position is gained, but the initiative counts as failed.

Position can be used for different things in combat.

### Initiative boost

By reducing position, the character can add one die to the initiative roll per position reduced.

### Defensive actions

Position can be reduced to perform extra defensive actions. So as long as the character has position, they can perform defensive actions. Defensive actions can also be boosted by paying one position per extra die.

### Attacks

If the character is in aggressive stance, they can pay position to perform extra attacks. A character can't attack the same target twice in one round, but if previous attack rolls against a target have failed (a failed roll, not a defended against attack), that target can be attacked.

## Defense

- **Melee Defense:** Stance/Skill Dice + Weapon Defense Rating.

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
| :---: | :------: | :-------: |
|   2   |  Head A  |  Deadly   |
|   3   |  Head B  |  Serious  |
|  4-6  |  Arms A  | Moderate  |
|   7   |  Arms B  |   Light   |
|   8   | Torso A  |  Deadly   |
| 9-12  | Torso B  |  Serious  |
| 13-14 | Torso C  | Moderate  |
| 15-18 |  Legs B  | Moderate  |
| 19-20 |  Legs A  |  Serious  |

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

## Weapons & Armor

### Ranged Weapons

- **Damage:** 1 to ~10. This is the amount of damage the weapon makes. The lethality is determined from the hit location.
- **Penetration:** 0 to ~6. This value negates armor.
- **Lethality Modifier:** -4 to +2, usually 0. Can modify the weapon to be less or more lethal.
- **Accuracy:** 0 to 7. Determines the accuracy and effective range of the weapon.
- **Shots:** 1+ Determines how many shots the weapon can fire between reloads.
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
