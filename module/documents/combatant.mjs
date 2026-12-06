import { usrRoll } from "../helpers/roll.mjs";

/**
 * Extend the base Combatant document to handle USR-specific initiative.
 * @extends {Combatant}
 */
export class usrCombatant extends Combatant {
	/** @inheritdoc */
	async _preCreate(data, options, user) {
		const allowed = await super._preCreate(data, options, user);
		if (allowed === false) return false;
		this.updateSource({ "flags.usr.position": 4 });
	}

	/** @inheritdoc */
	async rollInitiative(
		formula,
		{ updateTurn = true, messageMode, messageOptions = {} } = {},
	) {
		const action = this.getFlag("usr", "action") || {};
		const stance = action.stance || "defensive";
		let position = this.getFlag("usr", "position") ?? 4;

		const difficulty =
			stance === "aggressive" ? 6 : stance === "defensive" ? 2 : 4;
		const actor = this.actor;

		if (!actor) {
			ui.notifications.warn(
				game.i18n.format("USR.NotifyCombatantNoActor", { name: this.name }),
			);
			return this;
		}

		let diceBonus = 0;
		let positionChanged = false;
		if (action.boostType === "initiative" && action.boostAmount > 0) {
			const amount = Math.min(action.boostAmount, position);
			diceBonus = amount;
			position -= amount;
			positionChanged = amount > 0;
		}

		const stanceLabel = game.i18n.localize(
			`USR.Stance${stance.charAt(0).toUpperCase()}${stance.slice(1)}`,
		);
		const flavor = diceBonus
			? game.i18n.format("USR.CombatInitiativeFlavorBoost", {
					stance: stanceLabel,
					boost: diceBonus,
				})
			: game.i18n.format("USR.CombatInitiativeFlavor", { stance: stanceLabel });

		// Use the core usrRoll function directly
		const rollResult = await usrRoll({
			actor: this.actor,
			trait: "initiative",
			difficulty: difficulty,
			diceBonus: diceBonus,
			flavor,
			createMessage: true,
		});

		if (!rollResult || !rollResult.result) {
			return this;
		}

		let successes = rollResult.result.successes;

		// Handle Position Boost
		if (action.boostType === "position" && successes > 0) {
			successes -= 1;
			position = Math.min(position + 1, 5);
			positionChanged = true;
		}

		// Batch position and initiative updates into a single DB write
		const updates = { initiative: successes };
		if (positionChanged) {
			updates["flags.usr.position"] = position;
		}
		await this.update(updates);

		return this;
	}
}
