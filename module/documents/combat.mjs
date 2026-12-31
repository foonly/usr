import { getCombatantPosition } from "../helpers/combat.mjs";

/**
 * Extend the base Combat document for USR single-phase, Position-driven rounds.
 * @extends {Combat}
 */
export class usrCombat extends Combat {
	/** @inheritdoc */
	async _preUpdate(changed, options, user) {
		const allowed = await super._preUpdate(changed, options, user);
		if (allowed === false) return false;

		// Whenever a new round starts (including Begin Combat 0 -> 1), keep turn
		// unset until initiative has been rolled so no combatant is prematurely active.
		if ("round" in changed && changed.round > this.round) {
			options.usrRoundAdvanced = true;
			changed.turn = null;
		}
	}

	/** @inheritdoc */
	_onUpdate(changed, options, userId) {
		super._onUpdate(changed, options, userId);

		// At the start of each new round, clear per-round state (acted, mainActionUsed,
		// fullDefense, initiative) while keeping Position, Aim, and Reload progress intact.
		if (options.usrRoundAdvanced && game.user.id === userId) {
			const updates = this.combatants.map((c) => ({
				_id: c.id,
				initiative: null,
				"flags.usr.initPosition": null,
				"flags.usr.acted": false,
				"flags.usr.mainActionUsed": false,
				"flags.usr.fullDefense": false,
			}));
			if (updates.length > 0) {
				this.updateEmbeddedDocuments("Combatant", updates);
			}
		}
	}

	/**
	 * Sort combatants by:
	 * 1. Initiative successes (descending; unrolled at the bottom)
	 * 2. Current Position (descending)
	 * 3. Initiative trait value (descending)
	 * 4. Combatant ID (deterministic tiebreaker)
	 * @override
	 */
	_sortCombatants(a, b) {
		const initA = Number.isNumeric(a.initiative) ? Number(a.initiative) : -Infinity;
		const initB = Number.isNumeric(b.initiative) ? Number(b.initiative) : -Infinity;
		if (initA !== initB) return initB - initA;

		const posA = a.getFlag("usr", "initPosition") ?? getCombatantPosition(a);
		const posB = b.getFlag("usr", "initPosition") ?? getCombatantPosition(b);
		if (posA !== posB) return posB - posA;

		const traitA =
			(a.actor?.system?.traits?.initiative?.value ?? 0) +
			(a.actor?.system?.traits?.initiative?.modifier ?? 0);
		const traitB =
			(b.actor?.system?.traits?.initiative?.value ?? 0) +
			(b.actor?.system?.traits?.initiative?.modifier ?? 0);
		if (traitA !== traitB) return traitB - traitA;

		return a.id.localeCompare(b.id);
	}

	/** @inheritdoc */
	async rollInitiative(ids, options = {}) {
		ids = typeof ids === "string" ? [ids] : ids;
		for (const id of ids) {
			const combatant = this.combatants.get(id);
			if (combatant) await combatant.rollInitiative(null, options);
		}
		return this;
	}
}
