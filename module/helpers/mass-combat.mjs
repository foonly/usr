import { usr } from "./config.mjs";
import { messageModeOptions } from "./chat.mjs";
import { getDefenseWeapons } from "./combat.mjs";
import { rollDamage, usrRoll } from "./roll.mjs";

const { DialogV2 } = foundry.applications.api;

const MAX_COHESION = 5;
const MAX_CASUALTIES = 6;

/**
 * Resolve an Actor (linked or unlinked token actor) from UUID.
 * @param {string|null|undefined} uuid
 * @returns {Actor|null}
 */
function resolveActorSync(uuid) {
	if (!uuid) return null;
	const doc = fromUuidSync(uuid);
	if (!doc) return null;
	return doc.actor ?? doc;
}

/**
 * Collect selectable unit candidates (scene unit tokens first, then world units).
 * @param {Actor} excludeUnit
 * @returns {Array<{uuid: string, name: string, scale: number, scaleLabel: string}>}
 */
function getOpposingUnitOptions(excludeUnit) {
	const seen = new Set();
	const list = [];

	const addOption = (actor, labelName) => {
		if (!actor || actor.type !== "unit") return;
		if (actor.uuid === excludeUnit?.uuid) return;
		if (seen.has(actor.uuid)) return;
		seen.add(actor.uuid);
		list.push({
			uuid: actor.uuid,
			name: labelName || actor.name,
			scale: actor.system.scale ?? 2,
			scaleLabel: actor.system.scaleLabel || "",
		});
	};

	for (const token of canvas?.tokens?.placeables ?? []) {
		if (token.actor?.type === "unit") {
			addOption(token.actor, token.name);
		}
	}

	for (const actor of game.actors ?? []) {
		if (actor.type === "unit") {
			addOption(actor, actor.name);
		}
	}

	return list;
}

/**
 * Collect selectable PC/NPC targets for a Battle Hazard (scene tokens first, then world characters).
 * @returns {Array<{uuid: string, name: string}>}
 */
function getHazardTargetOptions() {
	const seen = new Set();
	const list = [];

	const addOption = (actor, labelName) => {
		if (!actor || actor.type === "unit") return;
		if (seen.has(actor.uuid)) return;
		seen.add(actor.uuid);
		list.push({
			uuid: actor.uuid,
			name: labelName || actor.name,
		});
	};

	for (const token of canvas?.tokens?.placeables ?? []) {
		if (token.actor && token.actor.type !== "unit") {
			addOption(token.actor, token.name);
		}
	}

	for (const actor of game.actors ?? []) {
		if (actor.type === "character") {
			addOption(actor, actor.name);
		}
	}

	return list;
}

/**
 * Build a minimal roll summary for chat cards & socket payloads.
 * @param {object|null|undefined} rollResult
 * @returns {object|null}
 */
export function sanitizeUnitRoll(rollResult) {
	if (!rollResult || typeof rollResult !== "object") return null;
	const successes = Number.isFinite(rollResult.successes)
		? Math.max(0, Math.floor(rollResult.successes))
		: 0;
	const dice = Array.isArray(rollResult.dice)
		? rollResult.dice.map((d) => ({
				value: Number(d?.value) || 0,
				success: !!d?.success,
			}))
		: [];
	return {
		formula: typeof rollResult.formula === "string" ? rollResult.formula : "",
		total: typeof rollResult.total === "string" ? rollResult.total : "",
		type: "d10",
		successes,
		criticalSuccess: !!rollResult.criticalSuccess,
		criticalFailure: !!rollResult.criticalFailure,
		dice,
	};
}

/**
 * Unit Regroup order: recover +3 Cohesion (max 5) and clear Wavering.
 * @param {Actor} unit
 * @returns {Promise<boolean>}
 */
export async function unitRegroup(unit) {
	if (!unit || unit.type !== "unit") return false;
	const current = unit.system.cohesion?.value ?? 4;
	const next = Math.min(MAX_COHESION, current + 3);
	const wasWavering = !!unit.system.wavering;

	await unit.update({
		"system.cohesion.value": next,
		"system.wavering": false,
	});

	await ChatMessage.create(
		{
			speaker: ChatMessage.getSpeaker({ actor: unit }),
			content: game.i18n.format(
				wasWavering ? "USR.UnitRegroupClearedMsg" : "USR.UnitRegroupMsg",
				{
					name: foundry.utils.escapeHTML(unit.name),
					from: current,
					to: next,
				},
			),
			flavor: game.i18n.localize("USR.UnitOrderRegroup"),
		},
		messageModeOptions(),
	);
	return true;
}

/**
 * Unit Maneuver order: spend 1 Cohesion to reposition, flank, or disengage.
 * @param {Actor} unit
 * @returns {Promise<boolean>}
 */
export async function unitManeuver(unit) {
	if (!unit || unit.type !== "unit") return false;
	const current = unit.system.cohesion?.value ?? 4;
	if (current < 1) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyNotEnoughCohesion"));
		return false;
	}
	const next = current - 1;
	await unit.update({ "system.cohesion.value": next });

	await ChatMessage.create(
		{
			speaker: ChatMessage.getSpeaker({ actor: unit }),
			content: game.i18n.format("USR.UnitManeuverMsg", {
				name: foundry.utils.escapeHTML(unit.name),
				cohesion: next,
			}),
			flavor: game.i18n.localize("USR.UnitOrderManeuver"),
		},
		messageModeOptions(),
	);
	return true;
}

/**
 * Perform a standalone Combat roll for a unit (4D Normal + Strength penalty + Wavering -1D).
 * @param {Actor} unit
 * @param {object} [options]
 * @param {number} [options.difficultyModifier=0]
 */
export async function rollUnitCombat(unit, { difficultyModifier = 0 } = {}) {
	if (!unit || unit.type !== "unit") return null;
	let mod = difficultyModifier;
	let flavor = `${foundry.utils.escapeHTML(unit.name)} (${game.i18n.localize("USR.UnitTraitCombat")})`;
	if (unit.system.wavering) {
		mod -= 1;
		flavor += ` ${game.i18n.localize("USR.UnitWaveringTag")}`;
	}
	return usrRoll({
		actor: unit,
		trait: "combat",
		difficulty: 4,
		difficultyModifier: mod,
		flavor,
		skipDamage: true,
		awardUsage: false,
	});
}

/**
 * Perform a Unit Morale Check (4D Normal minus Strength penalty) and apply
 * Wavering / Routed state automatically.
 * @param {Actor} unit
 * @param {object} [options]
 * @param {number} [options.difficultyModifier=0]
 * @param {string} [options.reason=""]
 */
export async function rollUnitMorale(
	unit,
	{ difficultyModifier = 0, reason = "" } = {},
) {
	if (!unit || unit.type !== "unit") return null;
	let flavor = `${foundry.utils.escapeHTML(unit.name)} (${game.i18n.localize("USR.UnitMoraleCheck")})`;
	if (reason) {
		flavor += ` — ${foundry.utils.escapeHTML(reason)}`;
	}

	const rollResult = await usrRoll({
		actor: unit,
		trait: "morale",
		difficulty: 4,
		difficultyModifier,
		flavor,
		skipDamage: true,
		awardUsage: false,
	});

	if (!rollResult?.result) return null;

	const res = rollResult.result;
	let outcomeKey = "USR.UnitMoraleHolds";
	if (res.successes === 0) {
		if (res.criticalFailure || unit.system.wavering) {
			await unit.update({
				"system.wavering": true,
				"system.routed": true,
			});
			outcomeKey = "USR.UnitMoraleRouts";
		} else {
			await unit.update({ "system.wavering": true });
			outcomeKey = "USR.UnitMoraleWavers";
		}
	}

	await ChatMessage.create(
		{
			speaker: ChatMessage.getSpeaker({ actor: unit }),
			content: game.i18n.format(outcomeKey, {
				name: foundry.utils.escapeHTML(unit.name),
			}),
			flavor: game.i18n.localize("USR.UnitMoraleResult"),
		},
		messageModeOptions(),
	);

	return rollResult;
}

/**
 * Open the Unit Clash resolution dialog between unitA and a target unit.
 * Rolls both sides, posts a Unit Clash chat card, and offers 1-click application
 * of casualties, cohesion loss, and triggered Morale Checks.
 * @param {Actor} unitA
 * @param {Actor|null} [targetUnit=null]
 */
export async function openUnitClashDialog(unitA, targetUnit = null) {
	if (!unitA || unitA.type !== "unit") return;

	if (!targetUnit) {
		const targetedActor = game.user.targets.first()?.actor;
		if (targetedActor?.type === "unit" && targetedActor.uuid !== unitA.uuid) {
			targetUnit = targetedActor;
		}
	}

	const opponents = getOpposingUnitOptions(unitA);
	if (opponents.length === 0) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyNoOpposingUnit"));
		return;
	}

	const selectedUuid = targetUnit?.uuid || opponents[0].uuid;
	const selectedOpponent =
		resolveActorSync(selectedUuid) || resolveActorSync(opponents[0].uuid);

	const modOptions = {
		4: "+4D",
		3: "+3D",
		2: "+2D",
		1: "+1D",
		0: "0",
		"-1": "-1D",
		"-2": "-2D",
		"-3": "-3D",
		"-4": "-4D",
	};

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/dialog/unit-clash-setup.hbs",
		{
			unitA: {
				name: unitA.name,
				scale: unitA.system.scale ?? 2,
				scaleLabel: unitA.system.scaleLabel,
				cohesion: unitA.system.cohesion?.value ?? 4,
				canPress: (unitA.system.cohesion?.value ?? 4) >= 2,
				wavering: !!unitA.system.wavering,
				penalty: unitA.system.damage?.modifierText ?? "",
			},
			opponents,
			selectedUuid,
			unitB: {
				cohesion: selectedOpponent?.system.cohesion?.value ?? 4,
				canPress: (selectedOpponent?.system.cohesion?.value ?? 4) >= 2,
			},
			modOptions,
		},
	);

	const dialog = new DialogV2({
		window: {
			title: game.i18n.format("USR.UnitClashTitle", { name: unitA.name }),
		},
		position: { width: 520 },
		classes: ["usr", "dialog", "unit-clash-dialog"],
		content,
		buttons: [
			{
				action: "resolve",
				icon: "fa-solid fa-swords",
				label: game.i18n.localize("USR.UnitClashResolve"),
				default: true,
				callback: async (_event, _button, dlg) => {
					const formData = new foundry.applications.ux.FormDataExtended(
						dlg.element.querySelector("form"),
					).object;
					const unitB = resolveActorSync(formData.targetUuid);
					if (!unitB || unitB.type !== "unit") {
						ui.notifications.warn(
							game.i18n.localize("USR.NotifyNoOpposingUnit"),
						);
						return false;
					}

					const orderA = formData.orderA || "engage";
					const orderB = formData.orderB || "engage";
					const modA = Number.parseInt(formData.modA || "0", 10) || 0;
					const modB = Number.parseInt(formData.modB || "0", 10) || 0;
					const engagement = formData.engagement || "close";

					if (orderA === "press" && (unitA.system.cohesion?.value ?? 0) < 2) {
						ui.notifications.warn(
							game.i18n.localize("USR.NotifyNotEnoughCohesion"),
						);
						return false;
					}
					if (orderB === "press" && (unitB.system.cohesion?.value ?? 0) < 2) {
						ui.notifications.warn(
							game.i18n.localize("USR.NotifyNotEnoughCohesion"),
						);
						return false;
					}

					await resolveUnitClash({
						unitA,
						unitB,
						orderA,
						orderB,
						modA,
						modB,
						engagement,
					});
				},
			},
		],
	});

	await dialog.render({ force: true });

	// Dynamically update Scale difference preview when switching opposing unit
	const html = dialog.element;
	const targetSelect = html.querySelector('select[name="targetUuid"]');
	const scalePreview = html.querySelector(".scale-diff-preview");
	const pressOptionB = html.querySelector(
		'select[name="orderB"] option[value="press"]',
	);

	const updatePreview = () => {
		const opp = resolveActorSync(targetSelect?.value);
		if (!opp) return;
		const diff = (unitA.system.scale ?? 2) - (opp.system.scale ?? 2);
		if (scalePreview) {
			if (diff === 0) {
				scalePreview.textContent = game.i18n.localize("USR.UnitScaleEqual");
			} else if (diff > 0) {
				scalePreview.textContent = game.i18n.format("USR.UnitScaleAdvantage", {
					winner: unitA.name,
					diff,
				});
			} else {
				scalePreview.textContent = game.i18n.format("USR.UnitScaleAdvantage", {
					winner: opp.name,
					diff: Math.abs(diff),
				});
			}
		}
		if (pressOptionB) {
			pressOptionB.disabled = (opp.system.cohesion?.value ?? 0) < 2;
		}
	};

	targetSelect?.addEventListener("change", updatePreview);
	updatePreview();
}

/**
 * Execute both unit Combat rolls, compute casualties/cohesion/morale triggers,
 * and post the Unit Clash summary card.
 */
async function resolveUnitClash({
	unitA,
	unitB,
	orderA,
	orderB,
	modA,
	modB,
	engagement,
}) {
	const scaleDiff = (unitA.system.scale ?? 2) - (unitB.system.scale ?? 2);
	const totalModA =
		scaleDiff +
		modA +
		(orderA === "hold" ? 1 : 0) +
		(unitA.system.wavering ? -1 : 0);
	const totalModB =
		-scaleDiff +
		modB +
		(orderB === "hold" ? 1 : 0) +
		(unitB.system.wavering ? -1 : 0);

	// Capture cohesion before Press cost so pressing down to 0 still triggers Morale.
	const prePressCohA = unitA.system.cohesion?.value ?? 4;
	const prePressCohB = unitB.system.cohesion?.value ?? 4;

	// Deduct Press the Advantage cohesion cost up front
	const pressCostA = orderA === "press" ? 2 : 0;
	const pressCostB = orderB === "press" ? 2 : 0;
	if (pressCostA > 0) {
		await unitA.update({
			"system.cohesion.value": Math.max(0, prePressCohA - pressCostA),
		});
	}
	if (pressCostB > 0) {
		await unitB.update({
			"system.cohesion.value": Math.max(0, prePressCohB - pressCostB),
		});
	}

	const rollA = await usrRoll({
		actor: unitA,
		trait: "combat",
		difficulty: 4,
		difficultyModifier: totalModA,
		skipDamage: true,
		awardUsage: false,
		createMessage: false,
	});
	const rollB = await usrRoll({
		actor: unitB,
		trait: "combat",
		difficulty: 4,
		difficultyModifier: totalModB,
		skipDamage: true,
		awardUsage: false,
		createMessage: false,
	});

	const sanitizedA = sanitizeUnitRoll(rollA?.result);
	const sanitizedB = sanitizeUnitRoll(rollB?.result);
	const succA = sanitizedA?.successes ?? 0;
	const succB = sanitizedB?.successes ?? 0;
	const net = succA - succB;

	let casA = 0;
	let casB = 0;
	let cohLossA = 0;
	let cohLossB = 0;
	let winner = "tie";

	if (net > 0) {
		winner = "a";
		casB = net + (orderA === "press" ? 1 : 0);
		if (orderA === "hold") casB = Math.min(1, casB);
		cohLossB = 1;
	} else if (net < 0) {
		winner = "b";
		casA = Math.abs(net) + (orderB === "press" ? 1 : 0);
		if (orderB === "hold") casA = Math.min(1, casA);
		cohLossA = 1;
	} else if (engagement === "close") {
		casA = 1;
		casB = 1;
	} else {
		cohLossA = 1;
		cohLossB = 1;
	}

	const checkMoraleTrigger = (unit, preCoh, addCas, lossCoh) => {
		const oldCas = unit.system.casualties ?? 0;
		const newCas = Math.min(MAX_CASUALTIES, oldCas + addCas);
		const curCoh = unit.system.cohesion?.value ?? 4;
		const newCoh = Math.max(0, curCoh - lossCoh);
		const crossedHalf = oldCas < 3 && newCas >= 3;
		const crossedShattered = oldCas < 5 && newCas >= 5;
		const hitZeroCoh = preCoh > 0 && newCoh === 0;
		return (crossedHalf || crossedShattered || hitZeroCoh) && newCas < 6;
	};

	const moraleA = checkMoraleTrigger(unitA, prePressCohA, casA, cohLossA);
	const moraleB = checkMoraleTrigger(unitB, prePressCohB, casB, cohLossB);

	const orderLabel = (order) =>
		game.i18n.localize(
			order === "hold"
				? "USR.UnitOrderHold"
				: order === "press"
					? "USR.UnitOrderPress"
					: "USR.UnitOrderEngage",
		);

	const clashData = {
		engagement,
		engagementLabel: game.i18n.localize(
			engagement === "skirmish"
				? "USR.UnitEngagementSkirmish"
				: "USR.UnitEngagementClose",
		),
		winner,
		netSuccesses: Math.abs(net),
		applied: false,
		unitA: {
			uuid: unitA.uuid,
			name: unitA.name,
			img: unitA.img,
			orderLabel: orderLabel(orderA),
			successes: succA,
			roll: sanitizedA,
			casualtiesTaken: casA,
			cohesionLost: cohLossA,
			needsMorale: moraleA,
		},
		unitB: {
			uuid: unitB.uuid,
			name: unitB.name,
			img: unitB.img,
			orderLabel: orderLabel(orderB),
			successes: succB,
			roll: sanitizedB,
			casualtiesTaken: casB,
			cohesionLost: cohLossB,
			needsMorale: moraleB,
		},
	};

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/chat/unit-clash.hbs",
		clashData,
	);

	return ChatMessage.create(
		{
			content,
			speaker: ChatMessage.getSpeaker({ actor: unitA }),
			flavor: game.i18n.format("USR.UnitClashFlavor", {
				a: foundry.utils.escapeHTML(unitA.name),
				b: foundry.utils.escapeHTML(unitB.name),
			}),
			flags: {
				usr: { clashData },
			},
		},
		messageModeOptions(),
	);
}

/**
 * Apply the calculated casualties and cohesion losses from a Unit Clash chat card.
 * @param {ChatMessage} message
 */
export async function applyUnitClashResults(message) {
	const clashData = message.getFlag("usr", "clashData");
	if (!clashData || clashData.applied) return;

	const applyToUnit = async (side) => {
		const unit = resolveActorSync(side.uuid);
		if (!unit || unit.type !== "unit") return;
		const nextCas = Math.min(
			MAX_CASUALTIES,
			(unit.system.casualties ?? 0) + (side.casualtiesTaken ?? 0),
		);
		const nextCoh = Math.max(
			0,
			(unit.system.cohesion?.value ?? 4) - (side.cohesionLost ?? 0),
		);
		const updates = {};
		if (nextCas !== unit.system.casualties) {
			updates["system.casualties"] = nextCas;
			if (nextCas >= MAX_CASUALTIES) {
				updates["system.routed"] = true;
				updates["system.wavering"] = true;
			}
		}
		if (nextCoh !== unit.system.cohesion?.value) {
			updates["system.cohesion.value"] = nextCoh;
		}
		if (Object.keys(updates).length > 0) {
			await unit.update(updates);
		}
	};

	await applyToUnit(clashData.unitA);
	await applyToUnit(clashData.unitB);

	const updated = foundry.utils.deepClone(clashData);
	updated.applied = true;
	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/chat/unit-clash.hbs",
		updated,
	);
	await message.update({
		content,
		"flags.usr.clashData": updated,
	});
}

/**
 * Open the Battle Hazard setup dialog to send a real USR hazard threat from
 * a Unit to a PC or NPC.
 * @param {Actor} unit
 * @param {Item|null} [weapon=null]
 * @param {Actor|null} [targetActor=null]
 */
export async function openBattleHazardDialog(
	unit,
	weapon = null,
	targetActor = null,
) {
	if (!unit || unit.type !== "unit") return;

	if (!targetActor) {
		const targeted = game.user.targets.first()?.actor;
		if (targeted && targeted.type !== "unit") {
			targetActor = targeted;
		}
	}

	const targets = getHazardTargetOptions();
	if (targets.length === 0) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyNoHazardTarget"));
		return;
	}

	const weapons = unit.items
		.filter((i) => i.type === "melee" || i.type === "ranged")
		.map((i) => ({
			id: i.id,
			name: i.name,
			type: i.type,
			damage: i.system.damage,
		}));

	const selectedWeaponId = weapon?.id || weapons[0]?.id || "generic-melee";
	const initialType =
		weapon?.type ||
		weapons.find((w) => w.id === selectedWeaponId)?.type ||
		"melee";
	const selectedTargetUuid = targetActor?.uuid || targets[0].uuid;

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/dialog/battle-hazard-setup.hbs",
		{
			unitName: unit.name,
			targets,
			selectedTargetUuid,
			weapons,
			selectedWeaponId,
			initialType,
		},
	);

	const dialog = new DialogV2({
		window: {
			title: game.i18n.format("USR.BattleHazardTitle", { name: unit.name }),
		},
		position: { width: 460 },
		classes: ["usr", "dialog", "battle-hazard-dialog"],
		content,
		buttons: [
			{
				action: "send",
				icon: "fa-solid fa-burst",
				label: game.i18n.localize("USR.BattleHazardTrigger"),
				default: true,
				callback: async (_event, _button, dlg) => {
					const formData = new foundry.applications.ux.FormDataExtended(
						dlg.element.querySelector("form"),
					).object;

					const target = resolveActorSync(formData.targetUuid);
					if (!target) {
						ui.notifications.warn(
							game.i18n.localize("USR.NotifyNoHazardTarget"),
						);
						return false;
					}

					const threat = Math.clamp(
						Number.parseInt(formData.threat || "2", 10) || 2,
						1,
						6,
					);
					const hazardType =
						formData.hazardType === "ranged" ? "ranged" : "melee";

					let itemObj;
					const ownedItem = unit.items.get(formData.weaponId);
					if (ownedItem) {
						itemObj = {
							id: ownedItem.id,
							name: ownedItem.name,
							img: ownedItem.img,
							type: ownedItem.type,
							system: ownedItem.system.toObject
								? ownedItem.system.toObject()
								: ownedItem.system,
						};
					} else {
						itemObj = {
							id: "generic",
							name: game.i18n.localize(
								hazardType === "ranged"
									? "USR.UnitGenericRangedWeapon"
									: "USR.UnitGenericMeleeWeapon",
							),
							img:
								hazardType === "ranged"
									? "icons/weapons/bows/shortbow-recurve.webp"
									: "icons/weapons/swords/shortsword-guard.webp",
							type: hazardType,
							system:
								hazardType === "ranged"
									? {
											damage: 3,
											penetration: 0,
											lethalityModifier: 0,
										}
									: {
											damage: 3,
											lethality: "moderate",
											impact: 1,
										},
						};
					}

					const hazardData = {
						unit: {
							uuid: unit.uuid,
							name: unit.name,
							img: unit.img,
						},
						target: {
							uuid: target.uuid,
							name: target.name,
							img: target.img,
						},
						item: itemObj,
						hazardType,
						hazardTypeLabel: game.i18n.localize(
							hazardType === "ranged"
								? "USR.BattleHazardTypeRanged"
								: "USR.BattleHazardTypeMelee",
						),
						threat,
						defenseSuccesses: 0,
						netThreat: threat,
						defenseRoll: null,
						resolved: false,
					};

					const cardContent =
						await foundry.applications.handlebars.renderTemplate(
							"systems/usr/templates/chat/battle-hazard.hbs",
							hazardData,
						);

					await ChatMessage.create(
						{
							content: cardContent,
							speaker: ChatMessage.getSpeaker({ actor: unit }),
							flavor: game.i18n.format("USR.BattleHazardFlavor", {
								unit: foundry.utils.escapeHTML(unit.name),
								target: foundry.utils.escapeHTML(target.name),
							}),
							flags: {
								usr: { hazardData },
							},
						},
						messageModeOptions(),
					);
				},
			},
		],
	});

	await dialog.render({ force: true });

	const html = dialog.element;
	const outcomeSelect = html.querySelector('select[name="outcome"]');
	const exposureSelect = html.querySelector('select[name="exposure"]');
	const threatInput = html.querySelector('input[name="threat"]');
	const weaponSelect = html.querySelector('select[name="weaponId"]');
	const typeSelect = html.querySelector('select[name="hazardType"]');

	const syncThreat = () => {
		const outcome = outcomeSelect?.value || "tie";
		const exposure = exposureSelect?.value || "front";
		const suggested = usr.unitHazardThreat[outcome]?.[exposure] ?? 0;
		if (threatInput && suggested > 0) {
			threatInput.value = suggested;
		}
	};

	const syncWeaponType = () => {
		const w = weapons.find((x) => x.id === weaponSelect?.value);
		if (w && typeSelect) {
			typeSelect.value = w.type;
		}
	};

	outcomeSelect?.addEventListener("change", syncThreat);
	exposureSelect?.addEventListener("change", syncThreat);
	weaponSelect?.addEventListener("change", syncWeaponType);
	syncThreat();
}

const resolvingHazards = new Set();

function isHazardResolved(message) {
	return (
		resolvingHazards.has(message.id) ||
		!!message.getFlag("usr", "hazardData")?.resolved
	);
}

/**
 * Update a Battle Hazard chat message in place with the resolved defense result.
 * Must run on a client with permission to update the message (owner or GM).
 * @param {ChatMessage} message
 * @param {object|null} defenseRoll
 */
export async function applyHazardResolution(message, defenseRoll) {
	const hazardData = message.getFlag("usr", "hazardData");
	if (!hazardData || hazardData.resolved) return;

	const sanitized = sanitizeUnitRoll(defenseRoll);
	const defenseSuccesses = sanitized?.successes ?? 0;
	const netThreat = hazardData.threat - defenseSuccesses;

	const summaryData = foundry.utils.deepClone(hazardData);
	summaryData.resolved = true;
	summaryData.defenseSuccesses = defenseSuccesses;
	summaryData.netThreat = netThreat;
	summaryData.defenseRoll = sanitized;

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/chat/battle-hazard.hbs",
		summaryData,
	);

	await message.update({
		content,
		"flags.usr.hazardData": summaryData,
	});
}

/**
 * Open the PC Defense / Avoidance dialog for a Battle Hazard chat card.
 * If Threat > Defense Successes, resolves real USR damage via rollDamage().
 * @param {ChatMessage} message
 * @param {object} hazardData
 */
export async function openHazardDefenseDialog(message, hazardData) {
	if (isHazardResolved(message)) return;

	const target = resolveActorSync(hazardData.target?.uuid);
	const unit = resolveActorSync(hazardData.unit?.uuid);
	if (!target) return;

	const isMeleeHazard = hazardData.hazardType !== "ranged";
	const defenseWeapons = isMeleeHazard ? getDefenseWeapons(target) : [];

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/dialog/battle-hazard-defense.hbs",
		{
			unitName: hazardData.unit?.name || "",
			weaponName: hazardData.item?.name || "",
			threat: hazardData.threat,
			isMeleeHazard,
			defenseWeapons,
		},
	);

	const resolveWithRoll = async (defenseRollResult) => {
		if (isHazardResolved(message)) return;
		resolvingHazards.add(message.id);
		try {
			const sanitized = sanitizeUnitRoll(defenseRollResult);
			const defenseSuccesses = sanitized?.successes ?? 0;
			const netThreat = hazardData.threat - defenseSuccesses;

			if (message.isOwner) {
				await applyHazardResolution(message, sanitized);
			} else {
				game.socket.emit("system.usr", {
					type: "resolveHazard",
					messageId: message.id,
					defenseRoll: sanitized,
				});
			}

			if (netThreat > 0) {
				const weapon =
					unit?.items?.get(hazardData.item?.id) || hazardData.item;
				await rollDamage(unit || target, weapon, netThreat, target, false);
			}
		} finally {
			resolvingHazards.delete(message.id);
		}
	};

	const dialog = new DialogV2({
		window: {
			title: game.i18n.format("USR.BattleHazardDefendTitle", {
				name: target.name,
			}),
		},
		classes: ["usr", "defense-dialog", "battle-hazard-defense-dialog"],
		content,
		buttons: [
			{
				action: "defend",
				label: "USR.DefensePerform",
				class: "defend",
				default: true,
				callback: async (_event, _button, dlg) => {
					const formData = new foundry.applications.ux.FormDataExtended(
						dlg.element.querySelector("form"),
					).object;
					const coverBonus = formData.coverBonus ? 1 : 0;
					let rollResult = null;

					if (isMeleeHazard) {
						const itemId = formData.defenseItem;
						if (itemId === "unarmed") {
							const unarmedSpec = target.system.traits?.melee?.spec?.find(
								(s) => s.title.toLowerCase() === "unarmed",
							);
							rollResult = await usrRoll({
								actor: target,
								trait: "melee",
								spec: unarmedSpec?.title ?? "",
								difficulty: 3 + coverBonus - 1,
								flavor: game.i18n.localize("USR.DefenseUnarmed"),
								skipDamage: true,
								createMessage: false,
							});
						} else {
							const item = target.items.get(itemId);
							if (item) {
								rollResult = await item.rollDefend({
									fullDefense: coverBonus > 0,
									createMessage: false,
								});
							}
						}
					} else {
						const trait =
							formData.avoidTrait === "awareness" ? "awareness" : "mobility";
						rollResult = await usrRoll({
							actor: target,
							trait,
							difficulty: 3 + coverBonus,
							flavor: game.i18n.localize("USR.BattleHazardAvoid"),
							skipDamage: true,
							createMessage: false,
						});
					}

					await resolveWithRoll(rollResult?.result ?? null);
				},
			},
			{
				action: "skip",
				label: "USR.DefenseSkip",
				class: "skip",
				callback: async () => {
					await resolveWithRoll(null);
				},
			},
		],
	});

	await dialog.render({ force: true });
}
