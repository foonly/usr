import { usr } from "../helpers/config.mjs";

/**
 * Extend the base Actor document by defining a custom roll data structure which is ideal for the Simple system.
 * @extends {Actor}
 */
export class usrActor extends Actor {
	/** @override */
	async _preCreate(data, options, user) {
		const allowed = await super._preCreate(data, options, user);
		if (allowed === false) return false;

		if (this.type === "unit") {
			const defaultUnitIcon = "systems/usr/assets/icons/unit.svg";
			const updates = {};
			if (!data.img || data.img === this.constructor.DEFAULT_ICON) {
				updates.img = defaultUnitIcon;
			}
			const tokenSrc = foundry.utils.getProperty(
				data,
				"prototypeToken.texture.src",
			);
			if (!tokenSrc || tokenSrc === CONST.DEFAULT_TOKEN) {
				updates["prototypeToken.texture.src"] = defaultUnitIcon;
			}
			if (Object.keys(updates).length > 0) {
				this.updateSource(updates);
			}
			return;
		}

		// Start with a full Blood Pool. The schema default is null so we can tell
		// when no explicit value was supplied at creation time.
		if (this.system.blood?.value == null) {
			const fortitude = this.system.traits?.fortitude;
			if (fortitude) {
				const maxBlood = 4 + fortitude.value + (fortitude.modifier ?? 0);
				this.updateSource({ "system.blood.value": maxBlood });
			}
		}
	}

	/** @override */
	async _preUpdate(changed, options, user) {
		const allowed = await super._preUpdate(changed, options, user);
		if (allowed === false) return false;

		if (this.type === "unit") return;

		// When Fortitude changes and blood.value wasn't explicitly updated, keep a
		// full Blood Pool at max (e.g. during character creation) and clamp if max drops.
		if (
			foundry.utils.hasProperty(changed, "system.traits.fortitude") &&
			!foundry.utils.hasProperty(changed, "system.blood.value")
		) {
			const oldFort = this.system.traits?.fortitude;
			const nextFort = foundry.utils.mergeObject(
				foundry.utils.deepClone(oldFort ?? {}),
				foundry.utils.getProperty(changed, "system.traits.fortitude") ?? {},
			);
			const oldMax =
				4 + (oldFort?.value ?? 1) + (oldFort?.modifier ?? 0);
			const newMax =
				4 + (nextFort?.value ?? 1) + (nextFort?.modifier ?? 0);
			const currentBlood = this.system.blood?.value ?? oldMax;

			if (newMax !== oldMax) {
				if (currentBlood >= oldMax || currentBlood > newMax) {
					foundry.utils.setProperty(changed, "system.blood.value", newMax);
				}
			}
		}
	}

	/**
	 * @override
	 * Augment the basic actor data with additional dynamic data. Typically,
	 * you'll want to handle most of your calculated/derived data in this step.
	 * Data calculated in this step should generally not exist in template.json
	 * (such as ability modifiers rather than ability scores) and should be
	 * available both inside and outside of character sheets (such as if an actor
	 * is queried and has a roll executed directly from it).
	 */
	prepareDerivedData() {
		const systemData = this.system;
		if (!systemData.traits) return;

		if (this.type === "unit") {
			this._prepareUnitDerivedData();
			return;
		}

		const incapacitatedShort = game.i18n.localize("USR.IncapacitatedShort");
		// Damage calculations.
		const monitor = [];
		for (let i = 0; i < 12; i++) {
			let modifier = (usr.damageModifier[i + 1] ?? -10).toString();
			if (modifier === "-10") {
				modifier = incapacitatedShort;
			}
			if (modifier === "0") {
				modifier = "";
			}
			monitor[i] = {
				value: "",
				modifier,
			};
		}
		let damage = 0;
		Object.keys(usr.wounds)
			.reverse()
			.forEach((type) => {
				const oldDamage = damage;
				let typeDamage = systemData.health[type] ?? 0;
				if (damage + typeDamage > 12) {
					typeDamage = 12 - damage;
				}
				damage += typeDamage;

				// Fill monitor.
				for (let i = oldDamage; i < damage; i++) {
					monitor[i].value = type;
				}
			});

		const fortitudeTotal =
			systemData.traits.fortitude.value +
			(systemData.traits.fortitude.modifier ?? 0);
		const resistance = {
			x: Math.ceil(fortitudeTotal * 0.9),
			l: Math.ceil(fortitudeTotal * 0.8),
			m: Math.ceil(fortitudeTotal * 0.7),
			s: Math.ceil(fortitudeTotal * 0.6),
			d: Math.ceil(fortitudeTotal * 0.5),
		};

		// Blood Pool calculations.
		const maxBlood = 4 + fortitudeTotal;
		if (systemData.blood.value == null) {
			systemData.blood.value = maxBlood;
		}
		systemData.blood.max = maxBlood;
		systemData.blood.shock = systemData.blood.value < maxBlood / 2;
		systemData.blood.dead = systemData.blood.value <= 0;

		// Armor coverage calculations.
		const coverage = {
			head: false,
			torso: false,
			arms: false,
			legs: false,
		};

		let equippedWeight = 0;
		let equippedEncumbrance = 0;
		this.items.forEach((item) => {
			if (item.system.equipped) {
				let encumbranceFactor = 0.75;
				if (item.type === "armor") {
					encumbranceFactor = 0.5;
					const locs = item.system.locations;
					if (locs) {
						if (locs.head) coverage.head = true;
						if (locs.torso) coverage.torso = true;
						if (locs.arms) coverage.arms = true;
						if (locs.legs) coverage.legs = true;
					}
				}
				const weight = Number.isFinite(item.system.weight)
					? item.system.weight
					: 0;
				const qty = Number.isFinite(item.system.quantity)
					? item.system.quantity
					: 1;
				equippedWeight += weight * qty;
				equippedEncumbrance += weight * qty * encumbranceFactor;
			}
		});

		systemData.armorCoverage = coverage;
		systemData.equippedWeight = equippedWeight;
		systemData.equippedEncumbrance = equippedEncumbrance;

		const baseCapacity = 10 + 4 * fortitudeTotal;
		let encumbranceMobility = 0;
		let encumbranceGeneral = 0;

		if (equippedEncumbrance > baseCapacity * 4) {
			encumbranceMobility = -3;
			encumbranceGeneral = -1;
		} else if (equippedEncumbrance > baseCapacity * 3) {
			encumbranceMobility = -3;
			encumbranceGeneral = 0;
		} else if (equippedEncumbrance > baseCapacity * 2) {
			encumbranceMobility = -2;
			encumbranceGeneral = 0;
		} else if (equippedEncumbrance > baseCapacity * 1) {
			encumbranceMobility = -1;
			encumbranceGeneral = 0;
		}

		systemData.encumbrance = {
			base: baseCapacity,
			mobility: encumbranceMobility,
			general: encumbranceGeneral,
		};

		const baseModifier = usr.damageModifier[damage] ?? -10;
		const modifier = baseModifier + encumbranceGeneral;
		let modifierText = modifier.toString();
		if (modifier < -9) {
			modifierText = incapacitatedShort;
		} else if (modifier > -1) {
			modifierText = game.i18n.localize("USR.None");
		}

		systemData.damage = {
			damage,
			modifier,
			modifierText,
			resistance,
			monitor,
		};
	}

	/**
	 * Prepare derived data for Mass Combat Units (6-box Strength track,
	 * Cohesion bounds, condition labels, and parsed tags).
	 */
	_prepareUnitDerivedData() {
		const systemData = this.system;
		const casualties = Math.clamp(systemData.casualties ?? 0, 0, 6);
		const penalty = usr.unitStrengthModifier[casualties] ?? -10;
		const brokenShort = game.i18n.localize("USR.UnitBrokenShort");

		let modifierText = penalty.toString();
		if (penalty < -9) {
			modifierText = brokenShort;
		} else if (penalty >= 0) {
			modifierText = game.i18n.localize("USR.None");
		}

		const monitor = [];
		for (let i = 1; i <= 6; i++) {
			const boxMod = usr.unitStrengthModifier[i] ?? -10;
			monitor.push({
				index: i,
				filled: i <= casualties,
				isThreshold: i === 3 || i === 5,
				modifier:
					boxMod < -9 ? brokenShort : boxMod === 0 ? "" : boxMod.toString(),
			});
		}

		systemData.strength = {
			value: 6 - casualties,
			max: 6,
		};
		systemData.condition = game.i18n.localize(
			usr.unitStrengthConditions[casualties] ?? "USR.UnitCondBroken",
		);
		systemData.scaleLabel = game.i18n.localize(
			usr.unitScaleLabels[Math.clamp(systemData.scale ?? 2, 0, 4)] ??
				"USR.UnitScale2",
		);
		systemData.tagList = (systemData.tags ?? "")
			.split(",")
			.map((t) => t.trim())
			.filter(Boolean);
		systemData.broken = casualties >= 6;
		systemData.damage = {
			damage: casualties,
			modifier: penalty,
			modifierText,
			monitor,
		};
	}

	/**
	 * Override getRollData() that's supplied to rolls.
	 */
	getRollData() {
		// Core returns the actor's system data itself, so return a copy that
		// callers can add to without changing the actor.
		return { ...super.getRollData() };
	}
}
