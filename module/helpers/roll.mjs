import { usr } from "./config.mjs";
import {
	buildBreakConcentrationUpdates,
	confirmExtraAttack,
	getAimState,
	getCombatant,
	getCombatantPosition,
	getCurrentTargetRef,
	getDefenseWeapons,
	isActiveCombat,
	isFullDefense,
	isMainActionUsed,
} from "./combat.mjs";
import { messageModeOptions } from "./chat.mjs";

/**
 * Default data for a skill trait the actor doesn't have stored yet.
 * @param {string} key    The skill trait key
 * @returns {object}
 */
function defaultSkillTrait(key) {
	return {
		label: `USR.Trait${key.charAt(0).toUpperCase() + key.slice(1)}`,
		value: 1,
		xp: 0,
		roll: 0,
		hasSpec: true,
		spec: [],
	};
}

/**
 * Usage marks earned by a roll; harder rolls (fewer dice) earn more.
 * @param {number} difficulty
 * @returns {number}
 */
function usageIncrement(difficulty) {
	if (difficulty === 4) return 2;
	if (difficulty <= 3) return 3;
	return 1;
}

export async function usrRoll(input) {
	const data = { ...input };
	const coreTraits = data.actor?.system?.traits;
	const skillTraits = data.actor?.system?.skillTraits;
	if (!coreTraits) {
		console.error("USR | usrRoll: Actor has no traits:", data.actor);
		return { roll: null, result: null };
	}
	data.specialization = Number.isFinite(data.specialization)
		? data.specialization
		: 0;

	let roundsFired = 1;
	let fireMode = "single";

	// Get values for trait and specialization if given.
	let traitLabel = "";
	if (data.trait) {
		let trait = coreTraits[data.trait] || skillTraits?.[data.trait];
		if (!trait) {
			if (CONFIG.usr.traits.skills.includes(data.trait)) {
				trait = defaultSkillTrait(data.trait);
			} else {
				console.error(
					`USR | usrRoll: Could not find trait "${data.trait}" for actor:`,
					data.actor,
				);
				ui.notifications.warn(
					game.i18n.format("USR.NotifyRollTraitNotFound", { trait: data.trait }),
				);
				return { roll: null, result: null };
			}
		}
		traitLabel = game.i18n.localize(trait.label);
		const traitValue = Number.isFinite(trait.value) ? trait.value : 0;
		const traitModifier = Number.isFinite(trait.modifier) ? trait.modifier : 0;
		data.skill = traitValue + traitModifier;

		if (data.spec && Array.isArray(trait.spec)) {
			// Find specialization by slug first, then by title (legacy fallback)
			const specSlug = data.spec;
			const specConfig = usr.specializations[data.trait];
			const localizedLabel = specConfig?.[specSlug]
				? game.i18n.localize(specConfig[specSlug]).toLowerCase()
				: "";

			trait.spec.forEach((spec) => {
				const specTitle = spec.title.toLowerCase();
				if (
					specSlug === spec.title || // Match by slug
					(localizedLabel && localizedLabel === specTitle) // Legacy fallback
				) {
					const specValue = Number.isFinite(spec.value) ? spec.value : 0;
					const specModifier = Number.isFinite(spec.modifier)
						? spec.modifier
						: 0;
					data.specialization = specValue + specModifier;
				}
			});
		}
	}

	data.skill = Number.isFinite(data.skill) ? data.skill : 0;
	if (data.skill <= data.specialization) {
		data.specialization = data.skill - 1;
	}
	const damageMod = data.actor.system.damage?.modifier ?? 0;
	if (damageMod < -9) {
		const speaker = ChatMessage.getSpeaker({ actor: data.actor });
		const result = {
			formula: game.i18n.format("USR.RollFormulaIncapacitated", {
				difficulty: data.difficulty,
			}),
			total: game.i18n.localize("USR.RollAutoFailIncapacitated"),
			dice: [],
			successes: 0,
			damageModifier: damageMod,
		};
		if (data.createMessage !== false) {
			await showRoll(null, result, speaker, data.flavor);
		}
		return { roll: null, result };
	}

	// Ammo, Aim, Main Action & Position checks only run once the roll will actually happen
	// (not for a missing trait or an incapacitated automatic fail).
	// Rerolls reuse the rounds fired by the original attack and don't spend ammo/Position again.
	const isReroll = data.isReroll === true || Number.isFinite(data.roundsFired);
	const isCombatAttack =
		!isReroll &&
		Boolean(data.actor && data.item) &&
		data.skipDamage !== true &&
		(data.item.type === "melee" || data.item.type === "ranged");
	const combatActive = isActiveCombat();
	const attackerCombatant =
		isCombatAttack && combatActive ? getCombatant(data.actor) : null;
	const aimRequired =
		Number.isFinite(data.aimRequired) && data.aimRequired > 0
			? data.aimRequired
			: 0;
	let extraDifficultyModifier = 0;
	const extraFlavorTags = [];
	let aimContext = null;
	let attackPositionCost = 0;
	let consumeMainAction = false;

	// Require a target up front for melee attacks in active combat so we never
	// spend Main Action, Position, or Aim/Reload on an aborted roll.
	if (
		isCombatAttack &&
		data.item.type === "melee" &&
		combatActive &&
		!game.user.targets.first()
	) {
		ui.notifications.warn(game.i18n.localize("USR.NotifyNoTarget"));
		return { roll: null, result: null };
	}

	if (isCombatAttack && data.item.type === "ranged") {
		if (aimRequired > 0 && attackerCombatant) {
			const aimState = getAimState(attackerCombatant);
			const targetRef = getCurrentTargetRef();
			const sameTarget =
				!aimState.targetUuid ||
				!targetRef.uuid ||
				aimState.targetUuid === targetRef.uuid;
			const effectiveAim = sameTarget ? aimState.successes : 0;
			const plannedFireMode = data.item.system.fireMode ?? "single";

			if (effectiveAim < aimRequired) {
				if (plannedFireMode === "auto") {
					const missingAim = aimRequired - effectiveAim;
					extraDifficultyModifier -= missingAim;
					extraFlavorTags.push(
						game.i18n.format("USR.WalkingFireTag", {
							penalty: -missingAim,
						}),
					);
				} else {
					ui.notifications.warn(
						game.i18n.format("USR.NotifyNotEnoughAim", {
							required: aimRequired,
							current: effectiveAim,
						}),
					);
					return { roll: null, result: null };
				}
			}

			aimContext = {
				combatant: attackerCombatant,
				aimState,
				targetRef,
				sameTarget,
				effectiveAim,
			};
		}

		// Target in Full Defense imposes -1D on incoming ranged attacks.
		const rangedTargetActor = game.user.targets.first()?.actor ?? null;
		if (rangedTargetActor && combatActive && isFullDefense(rangedTargetActor)) {
			extraDifficultyModifier -= 1;
			extraFlavorTags.push(game.i18n.localize("USR.TargetFullDefenseTag"));
		}
	}

	// Main Action & Position cost checks (Extra Attack + Committed Strike) before spending ammo.
	if (attackerCombatant) {
		const committedCost =
			data.item.type === "melee" && data.committedMode ? 2 : 0;
		let extraAttackCost = 0;

		if (isMainActionUsed(attackerCombatant)) {
			const extraChoice = await confirmExtraAttack(attackerCombatant, {
				committedCost,
			});
			if (!extraChoice) return { roll: null, result: null };
			if (extraChoice === "extra") {
				extraAttackCost = 3;
				extraFlavorTags.push(game.i18n.localize("USR.ExtraAttackTag"));
			}
		} else {
			consumeMainAction = true;
		}

		attackPositionCost = committedCost + extraAttackCost;
		const currentPos = getCombatantPosition(attackerCombatant);
		if (attackPositionCost > currentPos) {
			ui.notifications.warn(game.i18n.localize("USR.NotifyNotEnoughPosition"));
			return { roll: null, result: null };
		}
	}

	if (isReroll) {
		roundsFired = data.roundsFired;
		fireMode = data.item?.system?.fireMode ?? "single";
	}
	// Ammunition check and consumption for ranged attacks
	else if (
		data.item &&
		data.item.type === "ranged" &&
		data.skipDamage !== true
	) {
		const burstVal = data.item.system.burst ?? 0;
		fireMode = data.item.system.fireMode ?? "single";

		if (burstVal > 1) {
			if (fireMode === "burst") {
				const min = Math.round(burstVal * 0.5);
				const max = Math.round(burstVal * 1.5);
				roundsFired = Math.floor(Math.random() * (max - min + 1)) + min;
			} else if (fireMode === "auto") {
				const min = Math.round(burstVal * 2.0);
				const max = Math.round(burstVal * 3.0);
				roundsFired = Math.floor(Math.random() * (max - min + 1)) + min;
			}
		}

		const noReload = (data.item.system.reload ?? 1) === 0;
		if (noReload) {
			const ammo = data.item.system.ammo ?? 0;
			if (ammo <= 0) {
				ui.notifications.error(game.i18n.localize("USR.NotifyNoAmmo"));
				game.audio.play("systems/usr/assets/sounds/gun_click.wav", {
					volume: 0.8,
				});
				return { roll: null, result: null };
			}
			roundsFired = Math.min(roundsFired, ammo);
			if (typeof data.item.update === "function") {
				await data.item.update({ "system.ammo": ammo - roundsFired });
			}
		} else {
			const magazine = data.item.system.magazine ?? 0;
			if (magazine <= 0) {
				ui.notifications.error(game.i18n.localize("USR.NotifyAmmoEmpty"));
				// Play custom metallic click sound for empty chamber
				game.audio.play("systems/usr/assets/sounds/gun_click.wav", {
					volume: 0.8,
				});
				return { roll: null, result: null };
			}

			roundsFired = Math.min(roundsFired, magazine);

			if (typeof data.item.update === "function") {
				await data.item.update({ "system.magazine": magazine - roundsFired });
			}
		}
	}

	if (extraFlavorTags.length > 0) {
		data.flavor = `${data.flavor || ""} ${extraFlavorTags.join(" ")}`.trim();
	}

	// Combine unified general modifier with mobility modifier if rolling mobility, and add custom/difficulty modifiers
	const customMod =
		data.customModifier ?? data.actor?.getFlag("usr", "customModifier") ?? 0;
	const difficultyModifier =
		(Number.isFinite(data.difficultyModifier) ? data.difficultyModifier : 0) +
		extraDifficultyModifier;
	let totalPenalty = damageMod + customMod + difficultyModifier;
	if (data.actor?.system?.encumbrance && data.trait === "mobility") {
		totalPenalty += data.actor.system.encumbrance.mobility ?? 0;
	}

	// Apply combined penalty to difficulty (number of dice)
	const originalDifficulty = data.difficulty;
	if (totalPenalty !== 0) {
		const diffSequence = [6, 5, 4, 3, 2, 1, -2, -3, -4, -5, -6, -7];
		let currentIndex = diffSequence.indexOf(originalDifficulty);
		if (currentIndex === -1) currentIndex = 2; // Default to Normal (Index 2)

		const newIndex = Math.max(
			0,
			Math.min(diffSequence.length - 1, currentIndex - totalPenalty),
		);
		data.difficulty = diffSequence[newIndex];
	}

	const nr = Math.max(0, Math.abs(data.difficulty) + (data.diceBonus || 0));
	const roll = nr > 0 ? await new Roll(`${nr}d10`).evaluate() : null;

	const chips = data.actor?.system?.chips || {
		white: 0,
		green: 0,
		blue: 0,
		red: 0,
		black: 0,
	};
	const hasWhiteChip = chips.white > 0;
	const hasGreenChip = chips.green > 0;
	const item = data.item;

	const result = {
		difficulty: data.difficulty,
		originalDifficulty: originalDifficulty,
		skill: data.skill,
		specialization: data.specialization,
		type: "d10",
		dice: [],
		successes: 0,
		criticalSuccess: false,
		criticalFailure: false,
		formula: "",
		total: "",
		damageModifier: totalPenalty,
		isTraitRoll: true,
		actorId: data.actor?.id,
		hasWhiteChip,
		hasGreenChip,
		hasRerollChips: hasWhiteChip || hasGreenChip,
		rollMetadata: {
			actorId: data.actor?.id,
			actorUuid: data.actor?.uuid,
			itemUuid: item?.uuid ?? null,
			// Items without a document (e.g. unarmed) are stored as plain data.
			itemData: item && !item.uuid ? foundry.utils.deepClone(item) : null,
			trait: data.trait,
			spec: data.spec,
			difficulty: originalDifficulty,
			difficultyModifier,
			diceBonus: data.diceBonus || 0,
			customModifier: customMod,
			bypassArmor: data.bypassArmor === true,
			committedMode: data.committedMode ?? null,
			rollContext: data.rollContext ?? null,
			roundsFired,
			skipDamage: data.skipDamage === true,
			skill: data.skill,
			specialization: data.specialization,
			flavor: data.flavor || "",
		},
	};

	/* Start tens and ones at -1, because we start counting from the second one. */
	let ones = -1;
	let tens = -1;
	let failed = nr === 0;

	for (const die of roll?.dice[0]?.results ?? []) {
		result.dice.push({
			value: die.result,
			success: die.result <= result.skill,
		});
		if (result.difficulty < 0) {
			if (die.result > result.skill) {
				failed = true;
			}
		} else {
			if (die.result <= result.skill) {
				result.successes++;
			}
		}
		if (die.result <= result.specialization) {
			result.successes++;
		}
		if (die.result === 1) {
			ones++;
		}
		if (die.result === 10) {
			tens++;
		}
	}

	if (ones > 0) {
		result.successes += ones;
		result.criticalSuccess = true;
	}

	// A critical failure is only when tens push the successes below zero.
	if (tens > 0) {
		result.successes -= tens;
		if (result.successes < 0) {
			result.successes = 0;
			result.criticalSuccess = false;
			result.criticalFailure = true;
		}
	}

	if (result.difficulty < 0) {
		if (failed) {
			result.successes = 0;
		} else {
			result.successes++;
		}
	}

	if (Number.isFinite(data.maxSuccesses)) {
		result.successes = Math.min(result.successes, data.maxSuccesses);
		result.criticalSuccess = false;
	}

	let difficultyText = `${result.difficulty}`;
	if (result.damageModifier !== 0) {
		const modSign = result.damageModifier > 0 ? "+" : "";
		difficultyText += ` (${result.originalDifficulty}${modSign}${result.damageModifier})`;
	}
	result.formula = game.i18n.format("USR.RollFormula", {
		difficulty: difficultyText,
		skill: result.skill,
	});

	if (result.specialization > 0) {
		result.formula += ` (${result.specialization})`;
	}

	if (result.criticalFailure) {
		result.total = game.i18n.localize("USR.CriticalFail");
	} else if (result.successes > 0) {
		result.total = game.i18n.format(
			result.criticalSuccess ? "USR.CriticalSuccesses" : "USR.Successes",
			{ count: result.successes },
		);
	} else {
		result.total = game.i18n.localize("USR.Fail");
	}

	// Critical failures may not be rerolled.
	if (result.criticalFailure) {
		result.hasWhiteChip = false;
		result.hasGreenChip = false;
		result.hasRerollChips = false;
	}

	const speaker = ChatMessage.getSpeaker({ actor: data.actor });
	let flavor = data.flavor || "";

	// Determine if we should suppress the default roll message because a combat interaction will be created
	let willCreateInteraction = false;
	const isMelee =
		data.item?.type === "melee" ||
		(data.item && !data.item.type && data.trait === "melee");

	if (data.actor && data.item && data.skipDamage !== true) {
		const target = game.user.targets.first();
		if (isMelee && target) {
			willCreateInteraction = true;
		}
	}

	if (data.createMessage !== false && !willCreateInteraction) {
		if (data.spec) {
			const specConfig = usr.specializations[data.trait];
			const specLabelKey = specConfig?.[data.spec];
			const specLabel = specLabelKey
				? game.i18n.localize(specLabelKey)
				: data.spec;
			if (specLabel) {
				// If flavor already starts with weapon name, insert specialization
				if (flavor.includes("(") && flavor.includes(")")) {
					flavor = flavor.replace("(", `(${specLabel} - `);
				} else if (
					flavor === specLabel ||
					flavor.toLowerCase() === specLabel.toLowerCase()
				) {
					flavor = `${traitLabel} (${specLabel})`;
				} else {
					flavor = `${flavor} (${specLabel})`;
				}
			}
		}
		if (result.damageModifier < 0 && result.damageModifier >= -9) {
			flavor += ` ${game.i18n.format("USR.RollDamagePenalty", { modifier: result.damageModifier })}`;
		}
		await showRoll(roll, result, speaker, flavor);
	}

	// Handle combat interaction or damage roll
	if (data.item && data.skipDamage !== true) {
		let item = data.item;
		if (!item.system && data.actor) {
			item = data.actor.items.get(data.item._id || data.item.id);
		}

		if (item) {
			try {
				const target = game.user.targets.first();

				// Melee attack flow
				if (item.type === "melee" && target) {
					await createCombatInteraction(
						data.actor,
						target.actor,
						item,
						result,
						flavor,
						{
							bypassArmor: data.bypassArmor === true,
							committedMode: data.committedMode ?? null,
						},
					);
				} else if (item.type === "melee" && combatActive) {
					ui.notifications.warn(game.i18n.localize("USR.NotifyNoTarget"));
				}

				// Ranged or out-of-combat untargeted: resolve immediately if hit
				else if (roundsFired > 1) {
					// Burst or Auto fire mode
					const targetActor = game.user.targets.first()?.actor || null;
					const target = game.user.targets.first();
					const targetName = target
						? target.name
						: targetActor
							? targetActor.name
							: null;
					const fireModeLabel = game.i18n.localize(
						fireMode === "burst" ? "USR.BurstFireBurst" : "USR.BurstFireAuto",
					);
					const stunLabel = game.i18n.localize(usr.wounds.x.label);

					if (result.successes === 0) {
						// Missed completely!
						const messageData = {
							item: item.toObject ? item.toObject(false) : item,
							fireModeLabel,
							roundsFired,
							hits: [],
							finalDamage: 0,
							finalLethality: stunLabel,
							finalLethalityKey: "x",
							isMiss: true,
							targetName,
						};

						const content =
							await foundry.applications.handlebars.renderTemplate(
								"systems/usr/templates/helpers/burst-damage-roll.hbs",
								messageData,
							);

						await ChatMessage.create(
							{
								content,
								speaker: ChatMessage.getSpeaker({ actor: data.actor }),
								flavor: game.i18n.format("USR.BurstFlavorMissed", {
									name: foundry.utils.escapeHTML(item.name),
									mode: fireModeLabel,
								}),
							},
							messageModeOptions(),
						);
					} else {
						// Hit! (successes >= 1)
						const numHits = Math.min(result.successes, roundsFired);
						const hits = [];

						for (let i = 0; i < numHits; i++) {
							// Each hit has 1 success for damage resolution (bonusDamage = 1)
							const hitResult = await rollDamage(
								data.actor,
								item,
								1,
								targetActor,
								true,
							);
							hits.push(hitResult);
						}

						// Resolve merging logic
						const nonDeflectedHits = hits.filter((h) => h.damage > 0);

						let finalDamage = 0;
						let finalLethality = stunLabel;
						let finalLethalityKey = "x";
						let baseLocationArea = "none";

						if (nonDeflectedHits.length > 0) {
							const weightMap = usr.lethalityWeights;

							// Calculate values for each non-deflected hit
							nonDeflectedHits.forEach((h) => {
								const weight = weightMap[h.lethalityKey] || 1;
								h.calcValue = h.damage * weight;
							});

							// Find the base hit (highest calcValue, tie-breaker: highest weight)
							let baseHit = null;
							for (const hit of nonDeflectedHits) {
								if (!baseHit) {
									baseHit = hit;
									continue;
								}
								const hitWeight = weightMap[hit.lethalityKey] || 1;
								const baseWeight = weightMap[baseHit.lethalityKey] || 1;

								if (hit.calcValue > baseHit.calcValue) {
									baseHit = hit;
								} else if (hit.calcValue === baseHit.calcValue) {
									if (hitWeight > baseWeight) {
										baseHit = hit;
									}
								}
							}

							// Sum the others
							let otherSum = 0;
							nonDeflectedHits.forEach((hit) => {
								if (hit !== baseHit) {
									otherSum += hit.calcValue;
								}
							});

							const totalCalcValue = baseHit.calcValue + otherSum / 2;
							const baseWeight = weightMap[baseHit.lethalityKey] || 1;

							finalDamage = Math.ceil(totalCalcValue / baseWeight);
							finalLethality = baseHit.lethality;
							finalLethalityKey = baseHit.lethalityKey;
							baseLocationArea = baseHit.locationArea ?? "none";
						}

						const canApplyDamage = !!targetActor && finalDamage > 0;
						const messageData = {
							item: item.toObject ? item.toObject(false) : item,
							fireModeLabel,
							roundsFired,
							hits,
							finalDamage,
							finalLethality,
							finalLethalityKey,
							isMiss: false,
							targetName,
							canApplyDamage,
							hasTargetRedChip:
								canApplyDamage && (targetActor.system.chips?.red ?? 0) > 0,
						};

						const content =
							await foundry.applications.handlebars.renderTemplate(
								"systems/usr/templates/helpers/burst-damage-roll.hbs",
								messageData,
							);

						const burstChatData = {
							content,
							speaker: ChatMessage.getSpeaker({ actor: data.actor }),
							flavor: game.i18n.format("USR.BurstFlavorDamage", {
								name: foundry.utils.escapeHTML(item.name),
								mode: fireModeLabel,
							}),
						};
						if (canApplyDamage) {
							burstChatData.flags = {
								usr: {
									damageData: {
										targetUuid: targetActor.uuid,
										amount: finalDamage,
										type: finalLethalityKey,
										location: baseLocationArea,
										applied: false,
									},
								},
							};
						}
						await ChatMessage.create(burstChatData, messageModeOptions());
					}
				} else {
					// Single shot / normal attack (roundsFired === 1)
					if (result.successes > 0) {
						const bonusDamage = result.successes;
						const targetActor = game.user.targets.first()?.actor || null;
						await rollDamage(data.actor, item, bonusDamage, targetActor, false, {
							bypassArmor: data.bypassArmor === true,
							committedMode: data.committedMode ?? null,
						});
					}
				}
			} catch (err) {
				console.error("USR | Damage roll failed:", err);
			}
		}
	}

	// Atomically update Position, Main Action, Aim carryover, and Reload break after an initial attack roll
	if (attackerCombatant) {
		const combatantUpdates = {};
		if (attackPositionCost > 0) {
			const currentPos = getCombatantPosition(attackerCombatant);
			combatantUpdates["flags.usr.position"] = Math.max(
				0,
				currentPos - attackPositionCost,
			);
		}
		if (consumeMainAction) {
			combatantUpdates["flags.usr.mainActionUsed"] = true;
		}
		if (aimContext) {
			const carryover = Math.max(0, aimContext.effectiveAim - aimRequired);
			const nextAim = 1 + carryover;
			const targetUuid =
				aimContext.targetRef.uuid ??
				(aimContext.sameTarget ? aimContext.aimState.targetUuid : null);
			const targetName =
				aimContext.targetRef.name ||
				(aimContext.sameTarget ? aimContext.aimState.targetName : "");
			combatantUpdates["flags.usr.aim"] = {
				successes: nextAim,
				targetUuid,
				targetName,
			};
			Object.assign(
				combatantUpdates,
				buildBreakConcentrationUpdates(attackerCombatant, {
					breakAim: false,
					breakReload: true,
				}),
			);
		} else {
			Object.assign(
				combatantUpdates,
				buildBreakConcentrationUpdates(attackerCombatant, {
					breakAim: true,
					breakReload: true,
				}),
			);
		}
		if (Object.keys(combatantUpdates).length > 0) {
			await attackerCombatant.update(combatantUpdates);
		}
	}

	// Rerolls count as the same use of the trait, so don't award usage again.
	if (data.trait && data.actor && data.awardUsage !== false) {
		await awardUsage(data.actor, data.trait, data.spec, data.difficulty);
	}

	// Reset custom modifier if it's not continuous (rerolls reuse the original one)
	if (data.actor && data.customModifier === undefined) {
		const continuous = !!data.actor.getFlag("usr", "customModifierContinuous");
		if (!continuous) {
			const currentMod = data.actor.getFlag("usr", "customModifier") ?? 0;
			if (currentMod !== 0) {
				await data.actor.setFlag("usr", "customModifier", 0);
			}
		}
	}

	return { roll, result };
}

export async function rollDamage(
	actor,
	item,
	bonusDamage = 0,
	targetActor = null,
	skipMessage = false,
	{ bypassArmor = false, committedMode = null } = {},
) {
	const roll = await new Roll("2d10").evaluate();
	const total = roll.total;
	let location = null;
	let lethalityKey = "l";
	const isMelee = item.type === "melee";
	const effectiveCommitted = isMelee ? committedMode : null;

	if (isMelee) {
		location = usr.hitLocationMelee.find((l) => l.roll.includes(total));
		const baseLethality = item.system.lethality; // stun, light, moderate, serious, deadly
		const lethalityMap = {
			stun: 0,
			light: 1,
			moderate: 2,
			serious: 3,
			deadly: 4,
		};
		const lethalityReverse = ["x", "l", "m", "s", "d"]; // wounds keys

		let lethIndex = lethalityMap[baseLethality] ?? 1;
		if (location) lethIndex += location.lethality;
		if (effectiveCommitted === "lethality") lethIndex += 1;
		lethIndex = Math.clamp(lethIndex, 0, 4);
		lethalityKey = lethalityReverse[lethIndex];
	} else {
		location = usr.hitLocationRanged.find((l) => l.roll.includes(total));
		const mod = item.system.lethalityModifier ?? 0;
		const lethalityMap = { x: 0, l: 1, m: 2, s: 3, d: 4 };
		const lethalityReverse = ["x", "l", "m", "s", "d"];

		let lethIndex = lethalityMap[location?.lethality ?? "l"];
		lethIndex += mod;
		lethIndex = Math.clamp(lethIndex, 0, 4);
		lethalityKey = lethalityReverse[lethIndex];
	}

	const committedDamageBonus = effectiveCommitted === "damage" ? 2 : 0;
	const committedImpactBonus = effectiveCommitted === "damage" ? 1 : 0;
	const effectiveBaseDamage = item.system.damage + committedDamageBonus;
	const totalDamage = effectiveBaseDamage + bonusDamage;
	let finalDamage = totalDamage;
	let deflectResult = null;
	let impactResult = null;

	if (targetActor && location && !bypassArmor && (isMelee || item.type === "ranged")) {
		const coverageKey = location.area ?? null;

		if (coverageKey) {
			const equippedArmors = targetActor.items.filter(
				(i) =>
					i.type === "armor" &&
					i.system.equipped &&
					i.system.locations?.[coverageKey],
			);

			if (equippedArmors.length > 0) {
				let maxDie = "none";
				let maxBonus = 0;
				let maxImpact = 0;

				const dieWeight = usr.deflectDieWeights;

				equippedArmors.forEach((armor) => {
					const die = armor.system.deflectDie ?? "none";
					const bonus = armor.system.deflectBonus ?? 0;
					const impact = armor.system.impact ?? 0;
					if (dieWeight[die] > dieWeight[maxDie]) {
						maxDie = die;
					}
					if (bonus > maxBonus) {
						maxBonus = bonus;
					}
					if (impact > maxImpact) {
						maxImpact = impact;
					}
				});

				let rollVal = 0;
				let rollFormula = "";
				if (maxDie !== "none") {
					const armorRoll = await new Roll(`2${maxDie}`).evaluate();
					rollVal = armorRoll.total;
					rollFormula = `2${maxDie} (${rollVal}) + ${maxBonus}`;
				} else if (maxBonus > 0) {
					rollFormula = `${maxBonus}`;
				} else {
					rollFormula = "0";
				}

				const totalDeflect = rollVal + maxBonus;
				const penetration = isMelee ? 0 : (item.system.penetration ?? 0);
				const netDeflect = Math.max(0, totalDeflect - penetration);

				deflectResult = {
					hasArmor: true,
					coverageKey,
					coverageLabel: game.i18n.localize(
						`USR.Area${coverageKey.charAt(0).toUpperCase() + coverageKey.slice(1)}`,
					),
					maxDie,
					maxBonus,
					maxImpact,
					rollVal,
					rollFormula,
					totalDeflect,
					penetration,
					netDeflect,
				};

				const primaryDamage = Math.max(0, totalDamage - netDeflect);

				if (isMelee) {
					const weaponImpact =
						(item.system.impact ?? 0) + committedImpactBonus;
					const impactDamage = Math.max(
						0,
						weaponImpact + bonusDamage - maxImpact,
					);
					const impactLethalityKey =
						item.system.lethality === "stun" ? "x" : "l";
					const impactLethality = game.i18n.localize(
						usr.wounds[impactLethalityKey]?.label ?? "USR.Unknown",
					);

					const weightMap = usr.lethalityWeights;
					const primaryWeight = weightMap[lethalityKey] || 1;
					const impactWeight = weightMap[impactLethalityKey] || 1;
					const primaryWeighted = primaryDamage * primaryWeight;
					const impactWeighted = impactDamage * impactWeight;

					const useImpact =
						impactDamage > 0 &&
						(primaryDamage === 0 ||
							impactWeighted > primaryWeighted ||
							(impactWeighted === primaryWeighted &&
								impactWeight > primaryWeight));

					impactResult = {
						weaponImpact,
						bonusDamage,
						armorImpact: maxImpact,
						damage: impactDamage,
						lethalityKey: impactLethalityKey,
						lethality: impactLethality,
						used: useImpact,
					};

					if (useImpact) {
						finalDamage = impactDamage;
						lethalityKey = impactLethalityKey;
					} else {
						finalDamage = primaryDamage;
					}
				} else {
					finalDamage = primaryDamage;
				}
			}
		}
	}

	const target = game.user.targets.first();
	const targetName = target
		? target.name
		: targetActor
			? targetActor.name
			: null;
	// Damage minus what the armor actually deflected. Penetration is only shown
	// when armor was hit, as the part of the armor roll it cancelled.
	let formulaString = `${totalDamage}`;
	let formulaDetail = "";
	if (deflectResult) {
		const { totalDeflect, penetration, netDeflect } = deflectResult;
		formulaString = game.i18n.format("USR.DamageFormulaArmor", {
			damage: totalDamage,
			deflect: netDeflect,
		});
		if (penetration) {
			formulaDetail = game.i18n.format("USR.DamageFormulaPenetration", {
				deflect: totalDeflect,
				penetration,
			});
		}
	}

	const canApplyDamage = !!targetActor && finalDamage > 0;
	const locationArea = location?.area ?? "none";

	const committedLabel =
		effectiveCommitted === "lethality"
			? game.i18n.localize("USR.CommittedStrikeLethality")
			: effectiveCommitted === "damage"
				? game.i18n.localize("USR.CommittedStrikeDamage")
				: "";

	const result = {
		item: item.toObject ? item.toObject(false) : item,
		location: game.i18n.localize(location?.label ?? "USR.Unknown"),
		locationArea,
		lethality: game.i18n.localize(usr.wounds[lethalityKey]?.label ?? "USR.Unknown"),
		lethalityKey: lethalityKey,
		damage: finalDamage,
		baseDamage: effectiveBaseDamage,
		bonusDamage: bonusDamage,
		totalDamage: totalDamage,
		dice: roll.dice[0].results.map((r) => r.result),
		total: total,
		deflectResult,
		impactResult,
		bypassArmor: bypassArmor && isMelee,
		committedMode: effectiveCommitted,
		committedLabel,
		targetName,
		canApplyDamage,
		hasTargetRedChip:
			canApplyDamage && (targetActor.system.chips?.red ?? 0) > 0,
		formulaString,
		formulaDetail,
	};

	if (skipMessage) {
		return result;
	}

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/helpers/damage-roll.hbs",
		result,
	);

	const messageData = {
		content,
		speaker: ChatMessage.getSpeaker({ actor }),
		flavor: game.i18n.format("USR.DamageFlavor", {
			name: foundry.utils.escapeHTML(item.name),
		}),
	};

	if (canApplyDamage) {
		messageData.flags = {
			usr: {
				damageData: {
					targetUuid: targetActor.uuid,
					amount: finalDamage,
					type: lethalityKey,
					location: locationArea,
					applied: false,
				},
			},
		};
	}

	return ChatMessage.create(messageData, messageModeOptions());
}

export async function createCombatInteraction(
	attacker,
	target,
	item,
	attackResult,
	flavor,
	{ bypassArmor = false, committedMode = null } = {},
) {
	const defenseWeapons = getDefenseWeapons(target);

	const combatant = getCombatant(target);
	const inCombat = isActiveCombat() && !!combatant;
	const committedLabel =
		committedMode === "lethality"
			? game.i18n.localize("USR.CommittedStrikeLethalityTag")
			: committedMode === "damage"
				? game.i18n.localize("USR.CommittedStrikeDamageTag")
				: "";

	const data = {
		attacker: {
			id: attacker.id,
			uuid: attacker.uuid,
			name: attacker.name,
			img: attacker.img,
		},
		target: {
			id: target.id,
			uuid: target.uuid,
			name: target.name,
			img: target.img,
			inCombat,
			position: getCombatantPosition(combatant),
			acted: combatant?.getFlag("usr", "acted") === true,
			fullDefense: combatant?.getFlag("usr", "fullDefense") === true,
		},
		item: {
			id: item.id || item._id,
			name: item.name,
			img: item.img,
			type: item.type,
			system: item.system.toObject ? item.system.toObject() : item.system,
		},
		attackSuccesses: attackResult.successes,
		defenseSuccesses: 0,
		netSuccesses: attackResult.successes,
		defenseWeapons,
		bypassArmor: !!bypassArmor,
		committedMode: committedMode ?? null,
		committedLabel,
		resolved: attackResult.successes === 0,
		roll: attackResult, // Include full roll result for dice display
	};

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/chat/combat-interaction.hbs",
		data,
	);

	const messageData = {
		content,
		speaker: ChatMessage.getSpeaker({ actor: attacker }),
		flavor: flavor || game.i18n.localize("USR.RollWaitingForDefense"),
		flags: {
			usr: {
				attackData: data,
			},
		},
	};

	return ChatMessage.create(messageData, messageModeOptions());
}

export async function showRoll(roll, result, speaker, flavor = "") {
	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/helpers/roll.hbs",
		result,
	);
	const messageData = {
		content,
		speaker,
		flavor,
	};

	if (result.isTraitRoll && result.rollMetadata) {
		messageData.flags = {
			usr: {
				rollData: result.rollMetadata,
			},
		};
	}

	if (roll) {
		return roll.toMessage(messageData, messageModeOptions());
	}
	return ChatMessage.create(messageData, messageModeOptions());
}

/**
 * Mark a use of a trait or specialization towards a free XP roll.
 * @param {Actor} actor
 * @param {string} traitKey
 * @param {string} [specTitle]
 * @param {number} difficulty
 */
async function awardUsage(actor, traitKey, specTitle, difficulty) {
	const isCore = !!actor.system.traits[traitKey];
	const traits = foundry.utils.deepClone(
		isCore ? actor.system.traits : actor.system.skillTraits,
	);
	let trait = traits[traitKey];
	if (!trait && !isCore && CONFIG.usr.traits.skills.includes(traitKey)) {
		trait = traits[traitKey] = defaultSkillTrait(traitKey);
	}
	if (!trait) return;

	const traitMax = CONFIG.usr.traitMax || 7;
	const specMax = CONFIG.usr.specMax || 3;
	const increment = usageIncrement(difficulty);
	let awarded = false;

	if (specTitle && Array.isArray(trait.spec)) {
		const spec = trait.spec.find((s) => s.title === specTitle);
		if (spec) {
			const specValue = Number.isFinite(spec.value) ? spec.value : 0;
			if (specValue < specMax) {
				spec.roll = (Number.isFinite(spec.roll) ? spec.roll : 0) + increment;
				awarded = true;
			}
		} else if (CONFIG.usr.specializations[traitKey]?.[specTitle]) {
			trait.spec.push({
				title: specTitle,
				value: 1,
				modifier: 0,
				roll: increment,
				xp: 0,
			});
			awarded = true;
		}
	}

	if (!awarded) {
		const traitValue = Number.isFinite(trait.value) ? trait.value : 0;
		if (traitValue < traitMax) {
			trait.roll = (Number.isFinite(trait.roll) ? trait.roll : 0) + increment;
		}
	}

	const updateKey = isCore ? "system.traits" : "system.skillTraits";
	await actor.update({ [updateKey]: traits });
}

/**
 * Roll for XP on a trait or specialization, paying with a free roll earned
 * from usage or, failing that, with 1 XP.
 * @param {object} data
 * @param {Actor} data.actor
 * @param {string} data.trait     The trait key
 * @param {string} [data.spec]    The specialization title, to roll on it instead
 * @returns {Promise<boolean>}    Whether a roll was made
 */
export async function rollXp({ actor, trait: traitKey, spec: specTitle }) {
	const isCore = !!actor.system.traits[traitKey];
	const traits = foundry.utils.deepClone(
		isCore ? actor.system.traits : (actor.system.toObject().skillTraits ?? {}),
	);
	const trait = (traits[traitKey] ??= defaultSkillTrait(traitKey));
	const target = specTitle
		? trait.spec?.find((s) => s.title === specTitle)
		: trait;
	const maxLevel = specTitle
		? CONFIG.usr.specMax || 3
		: CONFIG.usr.traitMax || 7;
	if (!target || target.value >= maxLevel) return false;

	// Pay with a free roll earned from usage, or with 1 XP.
	const update = {};
	if (target.roll > 0) {
		if (target.roll >= 64) target.roll = 8;
		else if (target.roll >= 8) target.roll = 1;
		else target.roll = 0;
	} else if (actor.system.xp > 0) {
		update["system.xp"] = actor.system.xp - 1;
	} else {
		return false;
	}

	// Specializations need 3 dots per level, traits 5.
	const originalValue = target.value;
	const needed = specTitle ? originalValue * 3 + 10 : originalValue * 2 + 6;
	const dotsPerLevel = specTitle ? 3 : 5;

	const roll = await new Roll("2d10").evaluate();
	const isSuccess = roll.total > needed;
	if (isSuccess) {
		target.xp++;
		if (target.xp >= dotsPerLevel) {
			target.value++;
			target.xp -= dotsPerLevel;
		}
	}

	const specLabelKey = specTitle
		? usr.specializations[traitKey]?.[target.title]
		: null;
	const rawName = specTitle
		? specLabelKey
			? game.i18n.localize(specLabelKey)
			: target.title
		: game.i18n.localize(trait.label);
	const name = foundry.utils.escapeHTML(rawName);
	await roll.toMessage(
		{
			speaker: ChatMessage.getSpeaker({ actor }),
			flavor: game.i18n.format("USR.XpRollFlavor", {
				name,
				level: originalValue,
				needed,
				result: game.i18n.localize(isSuccess ? "USR.XpSuccess" : "USR.XpFailure"),
			}),
		},
		messageModeOptions(),
	);

	update[isCore ? "system.traits" : "system.skillTraits"] = traits;
	await actor.update(update);
	return true;
}

export async function rollChip(actor, dice = 1) {
	const parsedDice = Number.parseInt(dice, 10);
	const diceCount = Number.isFinite(parsedDice) && parsedDice > 0 ? parsedDice : 1;
	const chips = actor.system.chips;
	const total =
		chips.white + chips.green + chips.blue + chips.red + chips.black;
	const roll = await new Roll(`${diceCount}d6cs>${total}`).evaluate();
	const result = {
		type: "d6",
		dice: [],
		successes: roll.total,
		formula: game.i18n.format("USR.RollChipFormula", { dice: diceCount, total }),
		total: game.i18n.localize("USR.RollNoChip"),
	};
	for (const die of roll.dice[0].results) {
		result.dice.push({ value: die.result, success: die.result > total });
	}
	const speaker = ChatMessage.getSpeaker({ actor });
	if (roll.total > 0) {
		const newChips = {
			white: chips.white,
			green: chips.green,
			blue: chips.blue,
			red: chips.red,
			black: chips.black,
		};
		const chip = await new Roll("1d5").evaluate();
		const chipOrder = [
			["white", "USR.ChipWhite"],
			["green", "USR.ChipGreen"],
			["blue", "USR.ChipBlue"],
			["red", "USR.ChipRed"],
			["black", "USR.ChipBlack"],
		];
		const entry = chipOrder[chip.total - 1];
		if (entry) {
			newChips[entry[0]]++;
			result.total = game.i18n.localize(entry[1]);
		}
		await actor.update({ "system.chips": newChips });
	}
	await showRoll(roll, result, speaker, game.i18n.localize("USR.FateChip"));
}

/**
 * Message ids of rolls currently being rerolled by this client.
 * @type {Set<string>}
 */
const rerollingMessages = new Set();

export async function handleReroll(message, actor, rollData, chipType) {
	if (rollData.rerolled || rerollingMessages.has(message.id)) return false;
	const chipKey = chipType === "green" ? "green" : "white";
	const chipCount = actor.system.chips?.[chipKey] ?? 0;
	if (chipCount <= 0) {
		ui.notifications.error(
			game.i18n.format("USR.NotifyNoChips", {
				chip: game.i18n.localize(
					chipKey === "green" ? "USR.ChipGreen" : "USR.ChipWhite",
				),
			}),
		);
		return false;
	}
	rerollingMessages.add(message.id);
	try {
		// Mark the original message as rerolled first, so the buttons can't be used
		// again even if a later step fails. Non-owners ask the GM via socket.
		if (message.isOwner) {
			await message.update({ "flags.usr.rollData.rerolled": true });
		} else {
			game.socket.emit("system.usr", {
				type: "markRerolled",
				messageId: message.id,
			});
		}

		await actor.update({ [`system.chips.${chipKey}`]: chipCount - 1 });

		let item = rollData.itemData ?? null;
		if (rollData.itemUuid) item = await fromUuid(rollData.itemUuid);

		const isGreen = chipKey === "green";
		const rerollResult = await usrRoll({
			actor,
			item,
			trait: rollData.trait,
			spec: rollData.spec,
			difficulty: rollData.difficulty,
			difficultyModifier: rollData.difficultyModifier ?? 0,
			// Green: reroll with an extra die, but only one success counts.
			diceBonus: (rollData.diceBonus ?? 0) + (isGreen ? 1 : 0),
			maxSuccesses: isGreen ? 1 : undefined,
			customModifier: rollData.customModifier ?? 0,
			bypassArmor: rollData.bypassArmor === true,
			committedMode: rollData.committedMode ?? null,
			rollContext: rollData.rollContext ?? null,
			roundsFired: rollData.roundsFired,
			isReroll: true,
			skipDamage: rollData.skipDamage === true,
			awardUsage: false,
			flavor: `${rollData.flavor} ${game.i18n.format("USR.RerollFlavor", {
				chip: game.i18n.localize(isGreen ? "USR.ChipGreen" : "USR.ChipWhite"),
			})}`,
		});

		// Sync combatant state if rerolling an Initiative or Aim roll.
		const ctx = rollData.rollContext;
		if (ctx && rerollResult?.result) {
			const combat = ctx.combatId
				? game.combats.get(ctx.combatId)
				: game.combat;
			const combatant = combat?.combatants.get(ctx.combatantId);
			if (combatant && isActiveCombat(combat)) {
				if (ctx.kind === "initiative") {
					await combatant.update({
						initiative: rerollResult.result.successes ?? 0,
					});
				} else if (ctx.kind === "aim") {
					const base = Number.isFinite(ctx.baseSuccesses)
						? ctx.baseSuccesses
						: 0;
					const totalAim = base + (rerollResult.result.successes ?? 0);
					await combatant.update({
						"flags.usr.aim": {
							successes: totalAim,
							targetUuid: ctx.targetUuid ?? null,
							targetName: ctx.targetName ?? "",
						},
					});
				}
			}
		}

		return true;
	} finally {
		rerollingMessages.delete(message.id);
	}
}
