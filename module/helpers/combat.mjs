import { messageModeOptions } from "./chat.mjs";

export const DEFAULT_POSITION = 4;
export const MAX_POSITION = 5;

/**
 * Whether a combat encounter is both active and started (round > 0).
 * Using this consistently avoids applying combat rules before Begin Combat.
 * @param {Combat} [combat]     Defaults to game.combat
 * @returns {boolean}
 */
export function isActiveCombat(combat = game.combat) {
	return Boolean(combat?.active && combat.started);
}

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
 * Read a combatant's current Position (0-5, default 4).
 * @param {Combatant|null|undefined} combatant
 * @returns {number}
 */
export function getCombatantPosition(combatant) {
	return combatant?.getFlag("usr", "position") ?? DEFAULT_POSITION;
}

/**
 * Read an actor's current Position in the active combat (default 4).
 * @param {Actor} actor
 * @returns {number}
 */
export function getPosition(actor) {
	return getCombatantPosition(getCombatant(actor));
}

/**
 * Whether a combatant has already spent their Main Action this round.
 * @param {Combatant|null|undefined} combatant
 * @returns {boolean}
 */
export function isMainActionUsed(combatant) {
	return combatant?.getFlag("usr", "mainActionUsed") === true;
}

/**
 * Whether a combatant (or actor) is currently in Full Defense for this round.
 * @param {Actor|null|undefined} actor
 * @returns {boolean}
 */
export function isFullDefense(actor) {
	return getCombatant(actor)?.getFlag("usr", "fullDefense") === true;
}

/**
 * Base defense difficulty (number of dice).
 * Normal melee defense is 3D; Full Defense raises base defense to 4D.
 * @param {boolean} [fullDefense=false]
 * @returns {number}
 */
export function getDefenseDifficulty(fullDefense = false) {
	return fullDefense ? 4 : 3;
}

/**
 * Read a combatant's current Aim state.
 * @param {Combatant|null|undefined} combatant
 * @returns {{successes: number, targetUuid: string|null, targetName: string}}
 */
export function getAimState(combatant) {
	const raw = combatant?.getFlag("usr", "aim");
	return {
		successes: Number.isFinite(raw?.successes) ? Math.max(0, raw.successes) : 0,
		targetUuid: raw?.targetUuid ?? null,
		targetName: raw?.targetName ?? "",
	};
}

/**
 * Read a combatant's current Reload progress state.
 * @param {Combatant|null|undefined} combatant
 * @returns {{itemId: string|null, progress: number}}
 */
export function getReloadState(combatant) {
	const raw = combatant?.getFlag("usr", "reload");
	return {
		itemId: raw?.itemId ?? null,
		progress: Number.isFinite(raw?.progress) ? Math.max(0, raw.progress) : 0,
	};
}

/**
 * Get a stable reference for the user's currently targeted token (if any).
 * Uses token document UUID so unlinked tokens of the same actor are distinct.
 * @returns {{uuid: string|null, name: string, actor: Actor|null}}
 */
export function getCurrentTargetRef() {
	const token = game.user.targets.first();
	if (!token) return { uuid: null, name: "", actor: null };
	return {
		uuid: token.document?.uuid ?? token.actor?.uuid ?? null,
		name: token.name || token.actor?.name || "",
		actor: token.actor ?? null,
	};
}

/**
 * Build update fields that break Aim and/or Reload progress on a combatant.
 * @param {Combatant|null|undefined} combatant
 * @param {object} [options]
 * @param {boolean} [options.breakAim=true]
 * @param {boolean} [options.breakReload=true]
 * @returns {object}
 */
export function buildBreakConcentrationUpdates(
	combatant,
	{ breakAim = true, breakReload = true } = {},
) {
	const updates = {};
	if (!combatant) return updates;

	if (breakAim) {
		const aim = getAimState(combatant);
		if (aim.successes > 0 || aim.targetUuid) {
			updates["flags.usr.aim"] = {
				successes: 0,
				targetUuid: null,
				targetName: "",
			};
		}
	}

	if (breakReload) {
		const reload = getReloadState(combatant);
		if (reload.progress > 0 || reload.itemId) {
			updates["flags.usr.reload"] = {
				itemId: null,
				progress: 0,
			};
		}
	}

	return updates;
}

/**
 * Clear Aim and/or Reload progress on a combatant if currently active.
 * @param {Combatant|null|undefined} combatant
 * @param {object} [options]
 */
export async function breakCombatConcentration(combatant, options = {}) {
	if (!combatant) return;
	const updates = buildBreakConcentrationUpdates(combatant, options);
	if (Object.keys(updates).length > 0) {
		await combatant.update(updates);
	}
}

/**
 * Perform the Regain Position main action (+3 Position, max 5).
 * @param {Combatant} combatant
 * @returns {Promise<boolean>}
 */
export async function performRegainPosition(combatant) {
	if (!combatant) return false;
	if (isMainActionUsed(combatant)) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyMainActionUsed"));
		return false;
	}
	const current = getCombatantPosition(combatant);
	if (current >= MAX_POSITION) {
		ui.notifications.info(game.i18n.localize("USR.NotifyPositionFull"));
		return false;
	}
	const next = Math.min(MAX_POSITION, current + 3);
	const updates = {
		"flags.usr.position": next,
		"flags.usr.mainActionUsed": true,
		...buildBreakConcentrationUpdates(combatant, {
			breakAim: false,
			breakReload: true,
		}),
	};
	await combatant.update(updates);

	if (combatant.actor) {
		await ChatMessage.create(
			{
				speaker: ChatMessage.getSpeaker({ actor: combatant.actor }),
				content: game.i18n.format("USR.ActionRegainPositionMsg", {
					name: foundry.utils.escapeHTML(combatant.name),
					from: current,
					to: next,
				}),
				flavor: game.i18n.localize("USR.ActionRegainPosition"),
			},
			messageModeOptions(),
		);
	}
	return true;
}

/**
 * Perform or toggle the Full Defense main action for the rest of the round.
 * Consumes Main Action (not the combatant's turn) when activated.
 * @param {Combatant} combatant
 * @returns {Promise<boolean>}
 */
export async function performFullDefense(combatant) {
	if (!combatant) return false;
	const current = combatant.getFlag("usr", "fullDefense") === true;
	const next = !current;
	if (next && isMainActionUsed(combatant)) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyMainActionUsed"));
		return false;
	}
	const updates = {
		"flags.usr.fullDefense": next,
	};
	if (next) {
		updates["flags.usr.mainActionUsed"] = true;
		Object.assign(
			updates,
			buildBreakConcentrationUpdates(combatant, {
				breakAim: true,
				breakReload: true,
			}),
		);
	}
	await combatant.update(updates);

	if (next && combatant.actor) {
		await ChatMessage.create(
			{
				speaker: ChatMessage.getSpeaker({ actor: combatant.actor }),
				content: game.i18n.format("USR.ActionFullDefenseMsg", {
					name: foundry.utils.escapeHTML(combatant.name),
				}),
				flavor: game.i18n.localize("USR.ActionFullDefense"),
			},
			messageModeOptions(),
		);
	}
	return true;
}

/**
 * Perform a Tactical Sprint (1 Position: fast movement without spending Main Action).
 * Breaks any active Aim or Reload progress.
 * @param {Combatant} combatant
 * @returns {Promise<boolean>}
 */
export async function performTacticalSprint(combatant) {
	if (!combatant) return false;
	const current = getCombatantPosition(combatant);
	if (current < 1) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyNotEnoughPosition"));
		return false;
	}
	const next = current - 1;
	const updates = {
		"flags.usr.position": next,
		...buildBreakConcentrationUpdates(combatant, {
			breakAim: true,
			breakReload: true,
		}),
	};
	await combatant.update(updates);

	if (combatant.actor) {
		await ChatMessage.create(
			{
				speaker: ChatMessage.getSpeaker({ actor: combatant.actor }),
				content: game.i18n.format("USR.ActionTacticalSprintMsg", {
					name: foundry.utils.escapeHTML(combatant.name),
					position: next,
				}),
				flavor: game.i18n.localize("USR.ActionTacticalSprint"),
			},
			messageModeOptions(),
		);
	}
	return true;
}

/**
 * Perform an Aim Main Action (4D Ranged roll) or Snap-Aim (2 Position for +2 Aim).
 * @param {Actor} actor
 * @param {Item} item
 * @param {object} [options]
 * @param {boolean} [options.snap=false]
 * @returns {Promise<boolean>}
 */
export async function performAimAction(actor, item, { snap = false } = {}) {
	if (!actor || !item || item.type !== "ranged") return false;
	const combatant = isActiveCombat() ? getCombatant(actor) : null;
	const targetRef = getCurrentTargetRef();

	if (snap) {
		if (!combatant) {
			ui.notifications.warn(game.i18n.localize("USR.NotifyRequiresCombat"));
			return false;
		}
		const currentPos = getCombatantPosition(combatant);
		if (currentPos < 2) {
			ui.notifications.warn(game.i18n.localize("USR.NotifyNotEnoughPosition"));
			return false;
		}
		const existing = getAimState(combatant);
		const sameTarget =
			!existing.targetUuid ||
			!targetRef.uuid ||
			existing.targetUuid === targetRef.uuid;
		const baseSuccesses = sameTarget ? existing.successes : 0;
		const totalAim = baseSuccesses + 2;

		const updates = {
			"flags.usr.position": currentPos - 2,
			"flags.usr.aim": {
				successes: totalAim,
				targetUuid: targetRef.uuid ?? (sameTarget ? existing.targetUuid : null),
				targetName: targetRef.name || (sameTarget ? existing.targetName : ""),
			},
			...buildBreakConcentrationUpdates(combatant, {
				breakAim: false,
				breakReload: true,
			}),
		};
		await combatant.update(updates);

		await ChatMessage.create(
			{
				speaker: ChatMessage.getSpeaker({ actor }),
				content: game.i18n.format("USR.ActionSnapAimMsg", {
					name: foundry.utils.escapeHTML(actor.name),
					weapon: foundry.utils.escapeHTML(item.name),
					total: totalAim,
				}),
				flavor: game.i18n.localize("USR.ActionSnapAim"),
			},
			messageModeOptions(),
		);
		return true;
	}

	if (combatant && isMainActionUsed(combatant)) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyMainActionUsed"));
		return false;
	}

	const existing = combatant ? getAimState(combatant) : null;
	const sameTarget =
		!existing ||
		!existing.targetUuid ||
		!targetRef.uuid ||
		existing.targetUuid === targetRef.uuid;
	const baseSuccesses = existing && sameTarget ? existing.successes : 0;
	const aimTargetUuid =
		targetRef.uuid ?? (existing && sameTarget ? existing.targetUuid : null);
	const aimTargetName =
		targetRef.name || (existing && sameTarget ? existing.targetName : "");

	const label = `${foundry.utils.escapeHTML(item.name)} (${game.i18n.localize("USR.ActionAim")})`;
	const rollResult = await game.usr.usrRoll({
		actor,
		item,
		trait: "ranged",
		spec: item.system.specialization || "",
		flavor: label,
		difficulty: 4,
		skipDamage: true,
		rollContext: combatant
			? {
					kind: "aim",
					combatId: combatant.parent?.id ?? null,
					combatantId: combatant.id,
					baseSuccesses,
					targetUuid: aimTargetUuid,
					targetName: aimTargetName,
				}
			: null,
	});

	if (!rollResult?.result) return false;

	if (combatant) {
		const gained = rollResult.result.successes ?? 0;
		const totalAim = baseSuccesses + gained;

		const updates = {
			"flags.usr.mainActionUsed": true,
			"flags.usr.aim": {
				successes: totalAim,
				targetUuid: aimTargetUuid,
				targetName: aimTargetName,
			},
			...buildBreakConcentrationUpdates(combatant, {
				breakAim: false,
				breakReload: true,
			}),
		};
		await combatant.update(updates);
	}

	return true;
}

/**
 * Perform a Reload Main Action or Quick Reload (2 Position for +1 reload step).
 * Outside combat, a single click completes one reload immediately.
 * @param {Actor} actor
 * @param {Item} item
 * @param {object} [options]
 * @param {boolean} [options.quick=false]
 * @returns {Promise<boolean>}
 */
export async function performReloadAction(actor, item, { quick = false } = {}) {
	if (!actor || !item || item.type !== "ranged") return false;

	const reloadSteps = item.system.reload ?? 1;
	if (reloadSteps <= 0) {
		ui.notifications.info(game.i18n.localize("USR.NotifyNoReloadNeeded"));
		return false;
	}

	const magazine = item.system.magazine ?? 0;
	const capacity = item.system.shots ?? 1;
	const ammo = item.system.ammo ?? 0;
	const reloadAmount = item.system.reloadAmount ?? 0;

	const needed = capacity - magazine;
	if (needed <= 0) {
		ui.notifications.info(game.i18n.localize("USR.NotifyMagazineFull"));
		return false;
	}
	if (ammo <= 0) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyNoAmmo"));
		return false;
	}

	const combatant = isActiveCombat() ? getCombatant(actor) : null;
	if (quick && !combatant) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyRequiresCombat"));
		return false;
	}

	const combatantUpdates = {};
	let completed = true;
	let nextProgress = reloadSteps;

	if (combatant) {
		if (quick) {
			const currentPos = getCombatantPosition(combatant);
			if (currentPos < 2) {
				ui.notifications.warn(
					game.i18n.localize("USR.NotifyNotEnoughPosition"),
				);
				return false;
			}
			combatantUpdates["flags.usr.position"] = currentPos - 2;
		} else {
			if (isMainActionUsed(combatant)) {
				ui.notifications.warn(game.i18n.localize("USR.NotifyMainActionUsed"));
				return false;
			}
			combatantUpdates["flags.usr.mainActionUsed"] = true;
		}

		// Reloading breaks Aim
		Object.assign(
			combatantUpdates,
			buildBreakConcentrationUpdates(combatant, {
				breakAim: true,
				breakReload: false,
			}),
		);

		const existing = getReloadState(combatant);
		nextProgress = existing.itemId === item.id ? existing.progress + 1 : 1;
		completed = nextProgress >= reloadSteps;

		combatantUpdates["flags.usr.reload"] = completed
			? { itemId: null, progress: 0 }
			: { itemId: item.id, progress: nextProgress };
	}

	const flavorKey = quick ? "USR.ActionQuickReload" : "USR.SheetReloadFlavor";

	if (completed) {
		const loadLimit =
			combatant && reloadAmount > 0 ? Math.min(needed, reloadAmount) : needed;
		const actual = Math.min(loadLimit, ammo);
		await item.update({
			"system.magazine": magazine + actual,
			"system.ammo": ammo - actual,
		});
		if (combatant && Object.keys(combatantUpdates).length > 0) {
			await combatant.update(combatantUpdates);
		}
		await ChatMessage.create(
			{
				speaker: ChatMessage.getSpeaker({ actor }),
				content: game.i18n.format("USR.SheetReloadContent", {
					name: foundry.utils.escapeHTML(item.name),
					count: actual,
				}),
				flavor: game.i18n.localize(flavorKey),
			},
			messageModeOptions(),
		);
	} else {
		await combatant.update(combatantUpdates);
		await ChatMessage.create(
			{
				speaker: ChatMessage.getSpeaker({ actor }),
				content: game.i18n.format("USR.SheetReloadProgress", {
					name: foundry.utils.escapeHTML(item.name),
					progress: nextProgress,
					required: reloadSteps,
				}),
				flavor: game.i18n.localize(flavorKey),
			},
			messageModeOptions(),
		);
	}

	return true;
}

/**
 * Prompt the attacker to choose a Committed Strike bonus (2 Position, Melee only).
 * Position validation and deduction happen atomically when the attack executes in usrRoll.
 * @param {Actor} actor
 * @returns {Promise<"lethality"|"damage"|null>}
 */
export async function chooseCommittedStrike(actor) {
	const combatant = isActiveCombat() ? getCombatant(actor) : null;
	if (combatant && getCombatantPosition(combatant) < 2) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyNotEnoughPosition"));
		return null;
	}

	const { DialogV2 } = foundry.applications.api;
	const choice = await DialogV2.wait({
		window: { title: game.i18n.localize("USR.CommittedStrikeTitle") },
		content: `<p>${game.i18n.localize("USR.CommittedStrikePrompt")}</p>`,
		classes: ["usr", "dialog", "committed-strike-dialog"],
		buttons: [
			{
				action: "lethality",
				icon: "fa-solid fa-skull",
				label: game.i18n.localize("USR.CommittedStrikeLethality"),
				default: true,
				callback: () => "lethality",
			},
			{
				action: "damage",
				icon: "fa-solid fa-burst",
				label: game.i18n.localize("USR.CommittedStrikeDamage"),
				callback: () => "damage",
			},
		],
		rejectClose: false,
	});

	return choice || null;
}

/**
 * Prompt when attacking after the combatant's Main Action has already been used.
 * Offers spending 3 Position for an Extra Attack (plus any Committed Strike cost)
 * or proceeding without Position cost for manual/GM overrides.
 * @param {Combatant} combatant
 * @param {object} [options]
 * @param {number} [options.committedCost=0]
 * @returns {Promise<"extra"|"free"|null>}
 */
export async function confirmExtraAttack(combatant, { committedCost = 0 } = {}) {
	const currentPos = getCombatantPosition(combatant);
	const totalCost = 3 + committedCost;
	const canAfford = currentPos >= totalCost;

	const promptText =
		committedCost > 0
			? game.i18n.format("USR.ExtraAttackPromptCommitted", {
					total: totalCost,
					position: currentPos,
				})
			: game.i18n.format("USR.ExtraAttackPrompt", {
					position: currentPos,
				});

	const { DialogV2 } = foundry.applications.api;
	const result = await DialogV2.wait({
		window: { title: game.i18n.localize("USR.ExtraAttackTitle") },
		content: `<p>${promptText}</p>`,
		classes: ["usr", "dialog", "extra-attack-dialog"],
		buttons: [
			{
				action: "extra",
				icon: "fa-solid fa-swords",
				label: game.i18n.format("USR.ExtraAttackSpend", { cost: totalCost }),
				disabled: !canAfford,
				default: canAfford,
				callback: () => "extra",
			},
			{
				action: "free",
				icon: "fa-solid fa-check",
				label: game.i18n.localize("USR.ExtraAttackOverride"),
				default: !canAfford,
				callback: () => "free",
			},
		],
		rejectClose: false,
	});

	return result || null;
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

/**
 * Highest Cover value among a target actor's equipped armor items (0 if unarmored).
 * @param {Actor|null|undefined} target
 * @returns {number}
 */
export function getTargetMaxCover(target) {
	if (!target) return 0;
	let maxCover = 0;
	for (const item of target.items) {
		if (item.type === "armor" && item.system.equipped) {
			const cover = item.system.cover ?? 0;
			if (cover > maxCover) maxCover = cover;
		}
	}
	return maxCover;
}

/**
 * Attack dice penalty for attempting to bypass a target's armor in melee.
 * Always at least -1.
 * @param {number} quickness
 * @param {Actor|null|undefined} target
 * @returns {number}
 */
export function getBypassPenalty(quickness, target) {
	const maxCover = getTargetMaxCover(target);
	return Math.min(-1, (quickness ?? 0) - maxCover);
}
