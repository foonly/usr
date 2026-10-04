// Import helper/utility classes and constants.
import { usrRoll } from "../helpers/roll.mjs";
import { getStance } from "../helpers/combat.mjs";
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

	/**
	 * Handle attack and defend
	 * @param {Event} event   The originating click event
	 * @private
	 */
	async _preCreate(data, options, user) {
		await super._preCreate(data, options, user);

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
	}

	/**
	 * Handle clickable rolls.
	 * @param {Event} event   The originating click event
	 * @private
	 */
	async roll(options = {}) {
		const item = this;
		const actor = this.actor;
		if (!actor) return;

		// Handle attack and defend
		if (options.rollType === "attack" || options.rollType === "defend") {
			if (options.rollType === "attack") return this.roll();
			return this.rollDefend();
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

			let diceBonus = 0;
			if (getStance(actor) === "defensive") {
				diceBonus = -1;
				label += ` ${game.i18n.format("USR.StanceTag", {
					stance: game.i18n.localize("USR.StanceDefensive"),
				})}`;
			}

			return usrRoll({
				actor,
				item,
				trait,
				spec,
				flavor: label,
				difficulty: 4, // Default to Normal
				diceBonus,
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

			// Invoke the roll and submit it to chat.
			const roll = new Roll(rollData.item.formula, rollData);
			// If you need to store the value first, uncomment the next line.
			// let result = await roll.roll({async: true});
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

		let difficulty = 3; // Default (Neutral/Out of combat)
		const stance = getStance(actor);
		if (stance === "aggressive") difficulty = 2;
		else if (stance === "neutral") difficulty = 3;
		else if (stance === "defensive") difficulty = 4;

		if (stance) {
			const stanceLabel = game.i18n.localize(
				`USR.Stance${stance.charAt(0).toUpperCase() + stance.slice(1)}`,
			);
			label += ` ${game.i18n.format("USR.StanceTag", { stance: stanceLabel })}`;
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
