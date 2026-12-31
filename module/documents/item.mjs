// Import helper/utility classes and constants.
import { usrRoll } from "../helpers/roll.mjs";
import {
	chooseCommittedStrike,
	getBypassPenalty,
	getDefenseDifficulty,
	isActiveCombat,
	isFullDefense,
} from "../helpers/combat.mjs";
import { messageModeOptions } from "../helpers/chat.mjs";

/**
 * Extend the basic Item with some very simple modifications.
 * @extends {Item}
 */
export class usrItem extends Item {
	/**
	 * Prepare a data object which is passed to any Roll formulas which are created related to this Item
	 * @private
	 */
	getRollData() {
		// If present, return the actor's roll data.
		if (!this.actor) return null;
		// Copy, so adding the item doesn't write onto the actor's data.
		const rollData = { ...this.actor.getRollData() };
		// Grab the item's system data as well.
		rollData.item = foundry.utils.deepClone(this.system);

		return rollData;
	}

	/** @override */
	async _preCreate(data, options, user) {
		const allowed = await super._preCreate(data, options, user);
		if (allowed === false) return false;

		// Assign default icons based on item type
		const imgMap = {
			melee: "icons/weapons/swords/shortsword-guard.webp",
			ranged: "icons/weapons/bows/shortbow-recurve.webp",
			armor: "icons/equipment/chest/breastplate-layered-steel.webp",
		};

		const img = imgMap[data.type];
		if (img && (!data.img || data.img === this.constructor.DEFAULT_ICON)) {
			this.updateSource({ img });
		}

		// Default newly created ranged weapons to loaded (magazine = shots).
		if (data.type === "ranged" && this.system.magazine == null) {
			this.updateSource({ "system.magazine": this.system.shots ?? 1 });
		}
	}

	/** @override */
	async _preUpdate(changed, options, user) {
		const allowed = await super._preUpdate(changed, options, user);
		if (allowed === false) return false;

		if (this.type !== "ranged") return;

		const hasExplicitMag = foundry.utils.hasProperty(
			changed,
			"system.magazine",
		);
		const oldShots = this.system.shots ?? 1;
		const newShots = foundry.utils.hasProperty(changed, "system.shots")
			? foundry.utils.getProperty(changed, "system.shots")
			: oldShots;
		const currentMag = this.system.magazine ?? oldShots;

		if (hasExplicitMag) {
			const explicitMag = foundry.utils.getProperty(changed, "system.magazine");
			if (Number.isFinite(explicitMag) && explicitMag > newShots) {
				foundry.utils.setProperty(changed, "system.magazine", newShots);
			}
		} else {
			// Keep magazine matched to shots when editing an unowned template item
			// or a currently full weapon, and always clamp magazine <= shots.
			if (foundry.utils.hasProperty(changed, "system.shots")) {
				if (!this.parent || currentMag >= oldShots || currentMag > newShots) {
					foundry.utils.setProperty(changed, "system.magazine", newShots);
				}
			}

			// Equipping an unloaded ranged weapon outside active combat defaults it to loaded.
			const isEquipping =
				foundry.utils.getProperty(changed, "system.equipped") === true &&
				!this.system.equipped;
			const reloadSteps = foundry.utils.hasProperty(changed, "system.reload")
				? foundry.utils.getProperty(changed, "system.reload")
				: (this.system.reload ?? 1);
			if (
				isEquipping &&
				!isActiveCombat() &&
				reloadSteps > 0 &&
				currentMag === 0
			) {
				foundry.utils.setProperty(changed, "system.magazine", newShots);
			}
		}
	}

	/**
	 * Handle clickable rolls.
	 * @param {object} [options={}]   Roll options (e.g. `{ rollType: "attack" | "committed" | "bypass" | "defend" }`)
	 */
	async roll(options = {}) {
		const item = this;
		const actor = this.actor;
		if (!actor) return;

		// Handle attack, committed strike, bypass, and defend
		if (
			options.rollType === "attack" ||
			options.rollType === "committed" ||
			options.rollType === "bypass" ||
			options.rollType === "defend"
		) {
			const { rollType, ...rest } = options;
			if (rollType === "attack") return this.roll(rest);
			if (rollType === "bypass") return this.roll({ ...rest, bypassArmor: true });
			if (rollType === "committed") {
				if (item.type !== "melee") return this.roll(rest);
				const committedMode = await chooseCommittedStrike(actor);
				if (!committedMode) return null;
				return this.roll({ ...rest, committedMode });
			}
			return this.rollDefend(rest);
		}

		// Handle weapons
		if (item.type === "melee" || item.type === "ranged") {
			const trait = item.type === "melee" ? "melee" : "ranged";
			const spec = item.system.specialization || "";
			// The parentheses stay outside the localized text: usrRoll inserts the
			// specialization after the first "(" of the flavor.
			const attackLabel = game.i18n.localize(
				item.type === "melee" ? "USR.MeleeAttack" : "USR.RangedAttack",
			);
			let label = `${foundry.utils.escapeHTML(item.name)} (${attackLabel})`;

			let difficultyModifier = 0;

			const committedMode =
				item.type === "melee" ? (options.committedMode ?? null) : null;
			if (committedMode === "lethality") {
				label += ` ${game.i18n.localize("USR.CommittedStrikeLethalityTag")}`;
			} else if (committedMode === "damage") {
				label += ` ${game.i18n.localize("USR.CommittedStrikeDamageTag")}`;
			}

			const bypassArmor = item.type === "melee" && options.bypassArmor === true;
			if (bypassArmor) {
				const targetActor = game.user.targets.first()?.actor ?? null;
				difficultyModifier += getBypassPenalty(
					item.system.quickness,
					targetActor,
				);
				label += ` ${game.i18n.localize("USR.BypassArmorTag")}`;
			}

			return usrRoll({
				actor,
				item,
				trait,
				spec,
				flavor: label,
				difficulty: 4, // Default to Normal
				difficultyModifier,
				bypassArmor,
				committedMode,
			});
		}

		// Initialize chat data.
		const speaker = ChatMessage.getSpeaker({ actor: this.actor });
		const typeLabel = game.i18n.localize(`TYPES.Item.${item.type}`);
		const label = `[${typeLabel}] ${foundry.utils.escapeHTML(item.name)}`;

		// If there's no roll data, send a chat message.
		if (!this.system.formula) {
			return ChatMessage.create(
				{
					speaker: speaker,
					flavor: label,
					content: item.system.description ?? "",
				},
				messageModeOptions(),
			);
		}
		// Otherwise, create a roll and send a chat message from it.
		else {
			// Retrieve roll data.
			const rollData = this.getRollData();
			if (!Roll.validate(rollData.item.formula)) {
				ui.notifications.warn(
					`Invalid roll formula on ${item.name}: ${rollData.item.formula}`,
				);
				return null;
			}

			// Invoke the roll and submit it to chat.
			const roll = new Roll(rollData.item.formula, rollData);
			await roll.toMessage(
				{
					speaker: speaker,
					flavor: label,
				},
				messageModeOptions(),
			);
			return roll;
		}
	}

	/**
	 * Handle defense rolls.
	 */
	async rollDefend(options = {}) {
		const item = this;
		const actor = this.actor;
		if (!actor) return;

		const trait = item.type === "melee" ? "melee" : "ranged";
		const spec = item.system.specialization || "";
		let label = `${foundry.utils.escapeHTML(item.name)} (${game.i18n.localize("USR.Defend")})`;

		const fullDefense = options.fullDefense ?? isFullDefense(actor);
		let difficulty = getDefenseDifficulty(fullDefense);

		if (fullDefense) {
			label += ` ${game.i18n.localize("USR.FullDefenseTag")}`;
		}

		// Add defense bonus of the weapon to the difficulty
		difficulty += item.system.defenseBonus || 0;

		return usrRoll({
			actor,
			item,
			trait,
			spec,
			flavor: label,
			difficulty: difficulty,
			skipDamage: true,
			...options,
		});
	}
}
