// Import data models.
import * as models from "./data/_module.mjs";
// Import document classes.
import { usrActor } from "./documents/actor.mjs";
import { usrItem } from "./documents/item.mjs";
import { usrCombat } from "./documents/combat.mjs";
import { usrCombatant } from "./documents/combatant.mjs";
// Import sheet classes.
import { usrActorSheet } from "./sheets/actor-sheet.mjs";
import { usrItemSheet } from "./sheets/item-sheet.mjs";
import { usrCombatTracker } from "./sheets/combat-tracker.mjs";
import { usrUnitSheet } from "./sheets/unit-sheet.mjs";
// Import helper/utility classes and constants.
import { preloadHandlebarsTemplates } from "./helpers/templates.mjs";
import { usr } from "./helpers/config.mjs";
import { usrRoll, rollDamage, handleReroll } from "./helpers/roll.mjs";
import { applyIncomingDamage } from "./helpers/damage.mjs";
import {
	applyHazardResolution,
	applyUnitClashResults,
	openHazardDefenseDialog,
	rollUnitMorale,
} from "./helpers/mass-combat.mjs";
import {
	MIGRATION_VERSION,
	migrateWorld,
	needsMigration,
} from "./helpers/migration.mjs";
import {
	buildBreakConcentrationUpdates,
	getCombatant,
	getCombatantPosition,
	getDefenseDifficulty,
	getDefenseWeapons,
	isActiveCombat,
} from "./helpers/combat.mjs";
import { messageModeOptions } from "./helpers/chat.mjs";

/* -------------------------------------------- */
/*  Init Hook                                   */
/* -------------------------------------------- */

Hooks.once("init", async function () {
	// Add utility classes to the global game object so that they're more easily
	// accessible in global contexts.
	game.usr = {
		usrActor,
		usrItem,
		rollItemMacro,
		usrRoll,
		rollDamage,
		migrate: migrateWorld,
	};

	// Add custom constants for configuration.
	CONFIG.usr = usr;

	// Register data models
	CONFIG.Actor.dataModels = {
		character: models.CharacterData,
		npc: models.NpcData,
		unit: models.UnitData,
	};
	CONFIG.Item.dataModels = {
		item: models.ItemData,
		melee: models.MeleeData,
		ranged: models.RangedData,
		armor: models.ArmorData,
	};

	/**
	 * Set an initiative formula for the system
	 * @type {String}
	 */
	CONFIG.Combat.initiative = {
		formula: "0",
		decimals: 0,
	};
	CONFIG.Combat.initiativeIcon = {
		icon: "/icons/svg/dice-target.svg",
		hover: "/icons/svg/dice-target.svg",
	};

	// Define custom Document classes
	CONFIG.Actor.documentClass = usrActor;
	CONFIG.Item.documentClass = usrItem;
	CONFIG.Combat.documentClass = usrCombat;
	CONFIG.Combatant.documentClass = usrCombatant;

	// Register sheet application classes
	CONFIG.ui.combat = usrCombatTracker;
	foundry.documents.collections.Actors.unregisterSheet(
		"core",
		foundry.applications.sheets.ActorSheet,
	);
	foundry.documents.collections.Actors.registerSheet("usr", usrActorSheet, {
		types: ["character", "npc"],
		makeDefault: true,
	});
	foundry.documents.collections.Actors.registerSheet("usr", usrUnitSheet, {
		types: ["unit"],
		makeDefault: true,
	});
	foundry.documents.collections.Items.unregisterSheet(
		"core",
		foundry.applications.sheets.ItemSheet,
	);
	foundry.documents.collections.Items.registerSheet("usr", usrItemSheet, {
		makeDefault: true,
	});

	// Register world settings
	game.settings.register("usr", "systemVersion", {
		name: "USR.SettingSystemVersion",
		scope: "world",
		config: false,
		type: String,
		default: "0.0.0",
	});

	game.settings.register("usr", "worldKnowledge", {
		name: "USR.SettingWorldKnowledge",
		hint: "USR.SettingWorldKnowledgeHint",
		scope: "world",
		config: true,
		type: String,
		default: "",
	});

	// Register Handlebars helpers. Core already provides eq, ne, gt and concat.
	Handlebars.registerHelper("capitalize", function (str) {
		if (typeof str !== "string") return "";
		return str.charAt(0).toUpperCase() + str.slice(1);
	});

	// Preload Handlebars templates.
	return preloadHandlebarsTemplates();
});

/* -------------------------------------------- */
/*  Ready Hook                                  */
/* -------------------------------------------- */

Hooks.once("ready", async function () {
	// Register socket listener for message updates (required for non-owners to update attack messages)
	game.socket.on("system.usr", async (request) => {
		const message = game.messages.get(request?.messageId);
		if (!message) return;

		// Exactly one client handles the update: the active GM, or the
		// message author if no GM is connected.
		const activeGM = game.users.activeGM;
		const handler = activeGM ?? (message.author?.active ? message.author : null);
		if (handler?.id !== game.user.id) return;

		if (request.type === "resolveInteraction") {
			await applyInteractionResolution(message, request.defenseRoll);
		} else if (request.type === "resolveHazard") {
			await applyHazardResolution(message, request.defenseRoll);
		} else if (
			request.type === "markRerolled" &&
			message.getFlag("usr", "rollData")
		) {
			await message.update({ "flags.usr.rollData.rerolled": true });
		} else if (
			request.type === "markDamageApplied" &&
			message.getFlag("usr", "damageData")
		) {
			await message.update({ "flags.usr.damageData.applied": true });
		}
	});

	// Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
	// The hook must return false synchronously to stop core creating its own macro.
	Hooks.on("hotbarDrop", (bar, data, slot) => {
		if (data.type !== "Item") return;
		createItemMacro(data, slot);
		return false;
	});

	// Only the active GM migrates, so several connected GMs don't all do it.
	if (!game.users.activeGM?.isSelf) return;
	if (!needsMigration()) return;

	console.log(
		`USR | Stored data version ${game.settings.get("usr", "systemVersion")} is older than ${MIGRATION_VERSION}, running migration...`,
	);
	try {
		// Only record the new version if every document migrated, so failures are retried.
		if (await migrateWorld()) {
			await game.settings.set("usr", "systemVersion", MIGRATION_VERSION);
			console.log(`USR | Version setting updated to ${MIGRATION_VERSION}`);
		}
	} catch (err) {
		console.error("USR | Migration failed:", err);
	}
});

/* -------------------------------------------- */
/*  Chat Hooks                                  */
/* -------------------------------------------- */

Hooks.on("renderChatMessageHTML", (message, html, data) => {
	// Handle reroll buttons for trait/specialization rolls
	const rollData = message.getFlag("usr", "rollData");
	if (rollData) {
		const actor = rollData.actorUuid
			? fromUuidSync(rollData.actorUuid)
			: game.actors.get(rollData.actorId);
		const rerollButtons = html.querySelector(".reroll-buttons");

		if (rerollButtons) {
			if (rollData.rerolled || !actor || (!actor.isOwner && !game.user.isGM)) {
				rerollButtons.remove();
			} else {
				const setButtonsDisabled = (disabled) => {
					rerollButtons
						.querySelectorAll("button")
						.forEach((btn) => (btn.disabled = disabled));
				};
				const bindReroll = (selector, chipType) => {
					const btn = rerollButtons.querySelector(selector);
					if (!btn) return;
					btn.addEventListener("click", async (event) => {
						event.preventDefault();
						setButtonsDisabled(true);
						const didReroll = await handleReroll(
							message,
							actor,
							rollData,
							chipType,
						);
						if (!didReroll) setButtonsDisabled(false);
					});
				};
				bindReroll(".white-reroll", "white");
				bindReroll(".green-reroll", "green");
			}
		}
	}

	// Handle direct "Resist & Apply" damage buttons on damage roll messages
	const damageData = message.getFlag("usr", "damageData");
	const damageButtons = html.querySelector(".damage-apply-buttons");
	if (damageButtons) {
		const target = damageData?.targetUuid
			? fromUuidSync(damageData.targetUuid)
			: null;

		if (
			!damageData ||
			damageData.applied ||
			!target ||
			(!target.isOwner && !game.user.isGM)
		) {
			damageButtons.remove();
		} else {
			const redBtn = damageButtons.querySelector(".apply-resist-red");
			if (redBtn && !(target.system.chips?.red > 0)) {
				redBtn.remove();
			}

			const setButtonsDisabled = (disabled) => {
				damageButtons
					.querySelectorAll("button")
					.forEach((btn) => (btn.disabled = disabled));
			};

			const bindApply = (selector, spendRed) => {
				const btn = damageButtons.querySelector(selector);
				if (!btn) return;
				btn.addEventListener("click", async (event) => {
					event.preventDefault();
					if (
						applyingDamageMessages.has(message.id) ||
						message.getFlag("usr", "damageData")?.applied
					) {
						return;
					}
					if (spendRed && !(target.system.chips?.red > 0)) {
						ui.notifications.error(
							game.i18n.format("USR.NotifyNoChips", {
								chip: game.i18n.localize("USR.ChipRed"),
							}),
						);
						return;
					}
					applyingDamageMessages.add(message.id);
					setButtonsDisabled(true);
					try {
						if (message.isOwner) {
							await message.update({ "flags.usr.damageData.applied": true });
						} else {
							game.socket.emit("system.usr", {
								type: "markDamageApplied",
								messageId: message.id,
							});
						}
						await applyIncomingDamage(target, {
							amount: damageData.amount,
							type: damageData.type,
							location: damageData.location,
							spendRed,
						});
					} finally {
						applyingDamageMessages.delete(message.id);
					}
				});
			};

			bindApply(".apply-resist", false);
			bindApply(".apply-resist-red", true);
		}
	}

	// Handle Unit Clash chat cards
	const clashCard = html.querySelector(".unit-clash-card");
	if (clashCard) {
		const clashData = message.getFlag("usr", "clashData");
		const applyBtn = clashCard.querySelector(".clash-apply-btn");
		if (applyBtn) {
			if (!game.user.isGM || clashData?.applied) {
				applyBtn.remove();
			} else {
				applyBtn.addEventListener("click", async (event) => {
					event.preventDefault();
					applyBtn.disabled = true;
					await applyUnitClashResults(message);
				});
			}
		}

		for (const moraleBtn of clashCard.querySelectorAll(".clash-morale-btn")) {
			if (!game.user.isGM) {
				moraleBtn.remove();
			} else {
				moraleBtn.addEventListener("click", async (event) => {
					event.preventDefault();
					const doc = fromUuidSync(moraleBtn.dataset.unitUuid);
					const unit = doc?.actor ?? doc;
					if (unit?.type === "unit") {
						moraleBtn.disabled = true;
						await rollUnitMorale(unit, {
							reason: game.i18n.localize("USR.UnitClash"),
						});
					}
				});
			}
		}
		return;
	}

	// Handle Battle Hazard chat cards
	const hazardCard = html.querySelector(".battle-hazard-card");
	if (hazardCard) {
		const hazardData = message.getFlag("usr", "hazardData");
		const hazardBtn = hazardCard.querySelector(".open-hazard-defense");
		if (hazardBtn && hazardData && !hazardData.resolved) {
			const targetDoc = fromUuidSync(hazardData.target?.uuid);
			const targetActor = targetDoc?.actor ?? targetDoc;
			if (!targetActor || (!targetActor.isOwner && !game.user.isGM)) {
				hazardBtn.style.display = "none";
			} else {
				hazardBtn.addEventListener("click", async (event) => {
					event.preventDefault();
					await openHazardDefenseDialog(message, hazardData);
				});
			}
		}
		return;
	}

	const interaction = html.querySelector(".combat-interaction");
	if (!interaction) return;

	const attackData =
		message.getFlag("usr", "attackData") ||
		message.getFlag("usr", "defenseData");
	if (!attackData || attackData.resolved) return;

	const attacker = fromUuidSync(attackData.attacker.uuid);
	const target = fromUuidSync(attackData.target.uuid);
	if (!attacker || !target) return;

	// Defend Button (Opens Dialog)
	const defendButton = html.querySelector(".open-defense-dialog");
	if (defendButton) {
		// Only show to target or GM
		if (!target.isOwner && !game.user.isGM) {
			defendButton.style.display = "none";
		}

		defendButton.addEventListener("click", async (event) => {
			event.preventDefault();
			if (isInteractionResolved(message)) return;

			const defenseWeapons = getDefenseWeapons(target);

			const combatant = getCombatant(target);
			const inCombat = isActiveCombat() && !!combatant;
			const currentPos = getCombatantPosition(combatant);
			const fullDefense = combatant?.getFlag("usr", "fullDefense") === true;
			const acted = combatant?.getFlag("usr", "acted") === true;
			const mainActionUsed =
				combatant?.getFlag("usr", "mainActionUsed") === true;
			const canUseFullDefense = !mainActionUsed && !acted;
			const canDefend =
				!inCombat || fullDefense || currentPos >= 1 || canUseFullDefense;

			const committedLabel =
				attackData.committedMode === "lethality"
					? game.i18n.localize("USR.CommittedStrikeLethalityTag")
					: attackData.committedMode === "damage"
						? game.i18n.localize("USR.CommittedStrikeDamageTag")
						: "";

			const templateData = {
				...attackData,
				committedLabel,
				target: {
					...attackData.target,
					inCombat,
					position: currentPos,
					acted,
					mainActionUsed,
					canUseFullDefense,
					canDefend,
					fullDefense,
				},
				defenseWeapons,
				// Names are escaped here because the sentence is rendered as HTML.
				attackingText: game.i18n.format("USR.DefenseAttacking", {
					attacker: `<strong>${foundry.utils.escapeHTML(attackData.attacker.name)}</strong>`,
					weapon: `<strong>${foundry.utils.escapeHTML(attackData.item.name)}</strong>`,
				}),
			};

			const { DialogV2 } = foundry.applications.api;
			const content = await foundry.applications.handlebars.renderTemplate(
				"systems/usr/templates/dialog/defense-setup.hbs",
				templateData,
			);

			const dialog = new DialogV2({
				window: {
					title: game.i18n.format("USR.DefenseSelectTitle", {
						name: target.name,
					}),
				},
				content,
				classes: ["usr", "defense-dialog"],
				buttons: [
					{
						action: "defend",
						label: "USR.DefensePerform",
						class: "defend",
						disabled: !canDefend,
						default: canDefend,
						callback: async (event, button, dialog) => {
							const formData = new foundry.applications.ux.FormDataExtended(
								dialog.element.querySelector("form"),
							).object;
							const itemId = formData.defenseItem;
							const defenseMode =
								formData.defenseMode ||
								(fullDefense ? "fullDefense" : "reactive");

							const useFullDefense =
								inCombat && (fullDefense || defenseMode === "fullDefense");
							const positionCost = inCombat && !useFullDefense ? 1 : 0;

							if (inCombat) {
								if (useFullDefense && !fullDefense && !canUseFullDefense) {
									ui.notifications.warn(
										game.i18n.localize("USR.NotifyMainActionUsed"),
									);
									return false;
								}
								if (positionCost > currentPos) {
									ui.notifications.warn(
										game.i18n.localize("USR.NotifyNotEnoughPosition"),
									);
									return false;
								}
							}

							// Execute Roll (base 3D, or 4D with Full Defense)
							let rollResult;

							if (itemId === "unarmed") {
								const difficulty = getDefenseDifficulty(useFullDefense);
								const unarmedSpec = target.system.traits?.melee?.spec?.find(
									(s) => s.title.toLowerCase() === "unarmed",
								);

								rollResult = await game.usr.usrRoll({
									actor: target,
									trait: "melee",
									spec: unarmedSpec?.title ?? "",
									difficulty: difficulty - 1,
									flavor: game.i18n.localize("USR.DefenseUnarmed"),
									skipDamage: true,
									createMessage: false,
								});
							} else {
								const item = target.items.get(itemId);
								if (item) {
									rollResult = await item.rollDefend({
										fullDefense: useFullDefense,
										createMessage: false,
									});
								}
							}

							// Handle Combatant updates (spend Position, set Full Defense + Main Action, break Aim/Reload).
							// Reactive Full Defense consumes Main Action, NOT the combatant's upcoming turn (acted).
							if (inCombat && combatant) {
								const updates = {
									...buildBreakConcentrationUpdates(combatant, {
										breakAim: true,
										breakReload: true,
									}),
								};
								if (positionCost > 0) {
									updates["flags.usr.position"] = currentPos - positionCost;
								}
								if (useFullDefense && !fullDefense) {
									updates["flags.usr.fullDefense"] = true;
									updates["flags.usr.mainActionUsed"] = true;
								}
								if (Object.keys(updates).length > 0) {
									await combatant.update(updates);
								}
							}

							// Create Defense Message and Resolve
							await resolveInteraction(
								message,
								attackData,
								rollResult?.result,
								target,
								attacker,
							);
						},
					},
					{
						action: "skip",
						label: "USR.DefenseSkip",
						class: "skip",
						default: !canDefend,
						callback: async (event, button, dialog) => {
							await resolveInteraction(
								message,
								attackData,
								null,
								target,
								attacker,
							);
						},
					},
				],
			});

			await dialog.render({ force: true });
		});
	}
});

/**
 * Message ids of combat interactions currently being resolved by this client.
 * @type {Set<string>}
 */
const resolvingInteractions = new Set();

/**
 * Message ids of damage cards currently being applied by this client.
 * @type {Set<string>}
 */
const applyingDamageMessages = new Set();

/**
 * Check whether a combat interaction message has already been resolved.
 * @param {ChatMessage} message
 * @returns {boolean}
 */
function isInteractionResolved(message) {
	return (
		resolvingInteractions.has(message.id) ||
		!!message.getFlag("usr", "attackData")?.resolved
	);
}

/**
 * Extract only the display fields of a defense roll result so socket payloads
 * stay minimal and never carry arbitrary HTML.
 * @param {object|null|undefined} defenseRoll
 * @returns {object|null}
 */
function sanitizeDefenseRoll(defenseRoll) {
	if (!defenseRoll || typeof defenseRoll !== "object") return null;
	const successes = Number.isFinite(defenseRoll.successes)
		? Math.max(0, Math.floor(defenseRoll.successes))
		: 0;
	const dice = Array.isArray(defenseRoll.dice)
		? defenseRoll.dice.map((d) => ({
				value: Number(d?.value) || 0,
				success: !!d?.success,
			}))
		: [];
	return {
		formula: typeof defenseRoll.formula === "string" ? defenseRoll.formula : "",
		total: typeof defenseRoll.total === "string" ? defenseRoll.total : "",
		type: "d10",
		successes,
		dice,
	};
}

/**
 * Update an attack chat message in place with the resolved defense result.
 * Must be run by a client with permission to update the message (owner or GM).
 * @param {ChatMessage} attackMsg
 * @param {object|null} defenseRoll
 */
async function applyInteractionResolution(attackMsg, defenseRoll) {
	const attackData = attackMsg.getFlag("usr", "attackData");
	if (!attackData || attackData.resolved) return;

	const sanitizedDefense = sanitizeDefenseRoll(defenseRoll);
	const defenseSuccesses = sanitizedDefense?.successes ?? 0;
	const netSuccesses = attackData.attackSuccesses - defenseSuccesses;

	const summaryData = foundry.utils.deepClone(attackData);
	summaryData.resolved = true;
	summaryData.defenseSuccesses = defenseSuccesses;
	summaryData.netSuccesses = netSuccesses;
	summaryData.defenseRoll = sanitizedDefense;

	const updatedContent = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/chat/combat-interaction.hbs",
		summaryData,
	);

	await attackMsg.update({
		content: updatedContent,
		"flags.usr.attackData": summaryData,
	});
}

async function resolveInteraction(
	attackMsg,
	attackData,
	defenseRoll,
	target,
	attacker,
) {
	if (isInteractionResolved(attackMsg)) return;
	resolvingInteractions.add(attackMsg.id);
	try {
		console.log("USR | Resolving Combat Interaction", {
			attackData,
			defenseRoll,
		});

		const sanitizedDefense = sanitizeDefenseRoll(defenseRoll);
		const defenseSuccesses = sanitizedDefense?.successes ?? 0;
		const netSuccesses = attackData.attackSuccesses - defenseSuccesses;

		// Update the original attack message in place. Non-owners ask the active GM
		// (or the message author) to perform the update via socket.
		if (attackMsg.isOwner) {
			await applyInteractionResolution(attackMsg, sanitizedDefense);
		} else {
			game.socket.emit("system.usr", {
				type: "resolveInteraction",
				messageId: attackMsg.id,
				defenseRoll: sanitizedDefense,
			});
		}

		// Auto-roll damage in a SEPARATE message only if hit
		if (netSuccesses > 0) {
			const weapon = attacker.items.get(attackData.item.id) || attackData.item;
			await game.usr.rollDamage(attacker, weapon, netSuccesses, target, false, {
				bypassArmor: !!attackData.bypassArmor,
				committedMode: attackData.committedMode ?? null,
			});
		}
	} finally {
		resolvingInteractions.delete(attackMsg.id);
	}
}

/* -------------------------------------------- */
/*  Combat & Token Hooks                        */
/* -------------------------------------------- */

/**
 * Enforce single targeting by releasing other targets, and refresh combat-tab actor sheets.
 */
Hooks.on("targetToken", (user, token, targeted) => {
	if (user.id !== game.user.id) return;

	if (targeted) {
		for (let t of user.targets) {
			if (t !== token) t.setTarget(false, { releaseOthers: false, group: true });
		}
	}

	refreshOpenActorSheets({ combatTabOnly: true });
});

/**
 * Re-render matching open actor sheets so combat status (Position, Full Defense,
 * Aim, Reload, Target) stays in sync without interrupting unrelated sheets.
 * @param {object} [options]
 * @param {Actor|null} [options.actor=null]
 * @param {boolean} [options.combatTabOnly=false]
 */
function refreshOpenActorSheets({ actor = null, combatTabOnly = false } = {}) {
	for (const app of foundry.applications.instances.values()) {
		if (!(app instanceof usrActorSheet) || !app.rendered) continue;
		if (actor && app.actor?.uuid !== actor.uuid) continue;
		if (combatTabOnly && app.tabGroups?.primary !== "combat") continue;
		app.render();
	}
}

/**
 * Trigger a token state redraw for all combatants in a combat encounter
 * (e.g. when starting or ending combat so Position pips appear/disappear).
 * @param {Combat|null|undefined} combat
 */
function refreshCombatTokens(combat) {
	if (!combat) return;
	for (const combatant of combat.combatants) {
		const token = combatant.token?.object;
		if (token) token.renderFlags.set({ refreshState: true });
	}
}

/**
 * Draw the position tracker on tokens when in an active, started combat.
 */
Hooks.on("refreshToken", (token) => {
	const combatant = token.combatant;

	if (!combatant || !isActiveCombat()) {
		if (token.usrPosition) token.usrPosition.visible = false;
		return;
	}

	// Recreate the container if a token redraw destroyed or removed it.
	if (
		!token.usrPosition ||
		token.usrPosition.destroyed ||
		token.usrPosition.parent !== token
	) {
		token.usrPosition = token.addChild(new PIXI.Container());
	}
	token.usrPosition.visible = true;

	// refreshToken fires often (e.g. while animating), so only redraw when
	// the position or the token size changed.
	const position = getCombatantPosition(combatant);
	const drawKey = `${position}:${token.w}:${token.h}`;
	if (token.usrPosition.usrDrawKey === drawKey) return;
	token.usrPosition.usrDrawKey = drawKey;
	token.usrPosition.removeChildren().forEach((c) => c.destroy());

	const w = 8;
	const h = 8;
	const g = 2;
	const totalW = 5 * w + 4 * g;

	const graphics = new PIXI.Graphics();
	for (let i = 0; i < 5; i++) {
		const isFilled = i < position;
		graphics.beginFill(isFilled ? 0xffffff : 0x333333, 0.9);
		graphics.lineStyle(1, 0x000000, 1);
		graphics.drawRect(i * (w + g), 0, w, h);
		graphics.endFill();
	}
	token.usrPosition.addChild(graphics);

	// Position at the bottom center of the token
	token.usrPosition.x = (token.w - totalW) / 2;
	token.usrPosition.y = token.h - h - 5;
});

/**
 * Handle combatant updates:
 * 1. Refresh token pips when combatant position changes.
 * 2. Refresh that combatant's open actor sheet so combat status stays live.
 * 3. When the last active combatant finishes rolling initiative (and no turn is
 *    active yet), have the active GM activate turn 0 automatically.
 */
Hooks.on("updateCombatant", async (combatant, changed) => {
	if (foundry.utils.hasProperty(changed, "flags.usr.position")) {
		const token = combatant.token?.object;
		if (token) token.renderFlags.set({ refreshState: true });
	}
	if (
		combatant.actor &&
		(foundry.utils.hasProperty(changed, "flags.usr") || "initiative" in changed)
	) {
		refreshOpenActorSheets({ actor: combatant.actor });
	}

	if (!("initiative" in changed)) return;
	const combat = combatant.parent;
	if (!combat || !combat.active || combat.round <= 0 || combat.turn !== null) {
		return;
	}
	if (!game.users.activeGM?.isSelf) return;

	const activeCombatants = combat.combatants.filter((c) => !c.isDefeated);
	const allRolled =
		activeCombatants.length > 0 &&
		activeCombatants.every(
			(c) => c.initiative !== null && c.initiative !== undefined,
		);
	if (allRolled) {
		await combat.update({ turn: 0 });
	}
});

Hooks.on("createCombatant", (combatant) => {
	const token = combatant.token?.object;
	if (token) token.renderFlags.set({ refreshState: true });
	if (combatant.actor) refreshOpenActorSheets({ actor: combatant.actor });
});

Hooks.on("deleteCombatant", (combatant) => {
	const token = combatant.token?.object;
	if (token) token.renderFlags.set({ refreshState: true });
	if (combatant.actor) refreshOpenActorSheets({ actor: combatant.actor });
});

Hooks.on("deleteCombat", (combat) => {
	refreshCombatTokens(combat);
	refreshOpenActorSheets();
});

/**
 * Handle turn changes in combat:
 * 1. Refresh tokens & sheets when a round starts/advances.
 * 2. Mark the previous combatant as acted (GM only, when advancing within the same round).
 * 3. Select and pan to the active combatant's token (GM & owner).
 */
Hooks.on("updateCombat", async (combat, changed, options) => {
	if (!combat.active) return;

	if ("round" in changed) {
		refreshCombatTokens(combat);
		refreshOpenActorSheets();
	}

	// Only trigger turn actions if turn index changed
	if (!("turn" in changed)) return;

	const currentTurn = changed.turn;
	const activeGM = game.users.activeGM;
	const roundChanged = "round" in changed;

	// 1. Mark previous active combatant's turn as finished (acted) when advancing
	// within the same round. Skip when stepping backwards via Previous Turn.
	// Never touch mainActionUsed here.
	if (
		!roundChanged &&
		options?.direction !== -1 &&
		activeGM &&
		game.user.id === activeGM.id
	) {
		const priorTurn = combat.previous?.turn ?? null;
		const priorCombatantId = combat.previous?.combatantId ?? null;
		if (
			priorTurn !== null &&
			priorTurn !== undefined &&
			currentTurn !== null &&
			currentTurn !== undefined &&
			priorTurn !== currentTurn
		) {
			const priorCombatant = priorCombatantId
				? combat.combatants.get(priorCombatantId)
				: combat.turns[priorTurn];
			if (priorCombatant && priorCombatant.getFlag("usr", "acted") !== true) {
				await priorCombatant.setFlag("usr", "acted", true);
			}
		}
	}

	// 2. Select and pan to the new active combatant's token
	if (currentTurn === null || currentTurn === undefined) return;
	const combatant = combat.turns[currentTurn];
	if (!combatant) return;

	if (!combatant.isOwner && !game.user.isGM) return;

	const token = combatant.token?.object;
	if (token && token.isVisible && token.control) {
		token.control({ releaseOthers: true });
		if (canvas.ready) {
			canvas.animatePan({
				x: token.center.x,
				y: token.center.y,
				duration: 250,
			});
		}
	}
});

/* -------------------------------------------- */
/*  Hotbar Macros                               */
/* -------------------------------------------- */

/**
 * Create a Macro from an Item drop.
 * Get an existing item macro if one exists, otherwise create a new one.
 * @param {Object} data     The dropped data
 * @param {number} slot     The hotbar slot to use
 * @returns {Promise<void>}
 */
async function createItemMacro(data, slot) {
	// First, determine if this is a valid owned item.
	if (!data.uuid.includes("Actor.") && !data.uuid.includes("Token.")) {
		return ui.notifications.warn(
			game.i18n.localize("USR.MacroOwnedItemsOnly"),
		);
	}
	// If it is, retrieve it based on the uuid.
	const item = await Item.fromDropData(data);

	// Create the macro command using the uuid.
	const command = `game.usr.rollItemMacro(${JSON.stringify(data.uuid)});`;
	let macro = game.macros.find(
		(m) => m.name === item.name && m.command === command,
	);
	if (!macro) {
		macro = await Macro.create({
			name: item.name,
			type: "script",
			img: item.img,
			command: command,
			flags: { "usr.itemMacro": true },
		});
	}
	await game.user.assignHotbarMacro(macro, slot);
}

/**
 * Roll an owned Item from a hotbar macro using its UUID.
 * @param {string} itemUuid
 */
function rollItemMacro(itemUuid) {
	// Reconstruct the drop data so that we can load the item.
	const dropData = {
		type: "Item",
		uuid: itemUuid,
	};
	// Load the item from the uuid.
	Item.fromDropData(dropData).then((item) => {
		// Determine if the item loaded and if it's an owned item.
		if (!item || !item.parent) {
			const itemName = item?.name ?? itemUuid;
			return ui.notifications.warn(
				game.i18n.format("USR.MacroItemNotFound", { name: itemName }),
			);
		}

		// Trigger the item roll
		item.roll();
	});
}
