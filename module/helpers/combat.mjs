/**
 * Find the combatant representing an actor in a combat.
 * Unlinked token actors are matched by their token, so several tokens of the
 * same base actor each resolve to their own combatant.
 * @param {Actor} actor
 * @param {Combat} [combat]     Defaults to the currently viewed combat
 * @returns {Combatant|undefined}
 */
export function getCombatant(actor, combat = game.combat) {
	if (!actor || !combat) return undefined;
	if (actor.isToken) {
		const token = actor.token;
		return combat.combatants.find(
			(c) => c.tokenId === token.id && c.sceneId === token.parent?.id,
		);
	}
	return combat.combatants.find((c) => c.actorId === actor.id);
}

/**
 * Get an actor's combat stance for the current round, if any.
 * @param {Actor} actor
 * @returns {string|undefined}  "aggressive", "neutral" or "defensive"
 */
export function getStance(actor) {
	return getCombatant(actor)?.getFlag("usr", "action.stance") || undefined;
}

/**
 * Base defense difficulty (number of dice) for a combat stance.
 * @param {string|undefined} stance
 * @returns {number}
 */
export function getDefenseDifficulty(stance) {
	if (stance === "aggressive") return 2;
	if (stance === "defensive") return 4;
	return 3;
}

/**
 * Build the list of defense weapon options (equipped melee weapons + unarmed)
 * for a target actor.
 * @param {Actor} target
 * @returns {Array<{id: string, name: string, img: string, defenseBonus: number}>}
 */
export function getDefenseWeapons(target) {
	const weapons = target.items
		.filter((i) => i.type === "melee" && i.system.equipped)
		.map((i) => ({
			id: i.id,
			name: i.name,
			img: i.img,
			defenseBonus: i.system.defenseBonus,
		}));

	weapons.push({
		id: "unarmed",
		name: game.i18n.localize("USR.Unarmed"),
		img: "icons/skills/melee/unarmed-punch-fist.webp",
		defenseBonus: -1,
	});

	return weapons;
}
