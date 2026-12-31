import { usrRoll } from "../helpers/roll.mjs";
import {
	DEFAULT_POSITION,
	getCombatantPosition,
} from "../helpers/combat.mjs";
import { messageModeOptions } from "../helpers/chat.mjs";

/**
 * Extend the base Combatant document to handle USR Position-driven initiative.
 * @extends {Combatant}
 */
export class usrCombatant extends Combatant {
	/** @inheritdoc */
	async _preCreate(data, options, user) {
		const allowed = await super._preCreate(data, options, user);
		if (allowed === false) return false;
		this.updateSource({
			"flags.usr.position": DEFAULT_POSITION,
			"flags.usr.acted": false,
			"flags.usr.mainActionUsed": false,
			"flags.usr.fullDefense": false,
		});
	}

	/** @inheritdoc */
	async rollInitiative(
		formula,
		{ updateTurn = true, messageMode, messageOptions = {} } = {},
	) {
		const actor = this.actor;
		if (!actor) {
			ui.notifications.warn(
				game.i18n.format("USR.NotifyCombatantNoActor", { name: this.name }),
			);
			return this;
		}

		const position = getCombatantPosition(this);

		// Position 0 rolls no dice and scores 0 successes automatically.
		if (position <= 0) {
			await ChatMessage.create(
				{
					speaker: ChatMessage.getSpeaker({ actor }),
					content: game.i18n.format("USR.CombatInitiativeZeroPos", {
						name: foundry.utils.escapeHTML(this.name),
					}),
					flavor: game.i18n.format("USR.CombatInitiativeFlavor", {
						position: 0,
					}),
				},
				messageModeOptions(),
			);
			await this.update({
				initiative: 0,
				"flags.usr.initPosition": 0,
			});
			return this;
		}

		const flavor = game.i18n.format("USR.CombatInitiativeFlavor", {
			position,
		});

		const rollResult = await usrRoll({
			actor,
			trait: "initiative",
			difficulty: position,
			flavor,
			createMessage: true,
			rollContext: {
				kind: "initiative",
				combatId: this.parent?.id ?? null,
				combatantId: this.id,
			},
		});

		if (!rollResult?.result) {
			return this;
		}

		await this.update({
			initiative: rollResult.result.successes,
			"flags.usr.initPosition": position,
		});
		return this;
	}
}
