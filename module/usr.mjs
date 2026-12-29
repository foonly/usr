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
// Import helper/utility classes and constants.
import { preloadHandlebarsTemplates } from "./helpers/templates.mjs";
import { usr } from "./helpers/config.mjs";
import { usrRoll, rollDamage, handleReroll } from "./helpers/roll.mjs";
import { applyIncomingDamage } from "./helpers/damage.mjs";
import {
	MIGRATION_VERSION,
	migrateWorld,
	needsMigration,
} from "./helpers/migration.mjs";
import {
	getCombatant,
	getDefenseDifficulty,
	getDefenseWeapons,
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
			const inCombat = !!game.combat?.active && !!combatant;

			const templateData = {
				...attackData,
				target: {
					...attackData.target,
					inCombat,
					position: combatant?.getFlag("usr", "position") ?? 4,
					acted: combatant?.getFlag("usr", "action.acted") ?? false,
					stance: combatant?.getFlag("usr", "action.stance") ?? "neutral",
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
						default: true,
						callback: async (event, button, dialog) => {
							const formData = new foundry.applications.ux.FormDataExtended(
								dialog.element.querySelector("form"),
							).object;
							const itemId = formData.defenseItem;
							const diceBonus = parseInt(formData.boostDice || "0", 10);
							const actionType = formData.actionType || "main";

							let positionCost = diceBonus;
							if (
								actionType === "extra" &&
								templateData.target.stance !== "defensive"
							) {
								positionCost += 1;
							}

							if (inCombat && positionCost > templateData.target.position) {
								ui.notifications.warn(
									game.i18n.localize("USR.NotifyNotEnoughPosition"),
								);
								return false;
							}

							// Execute Roll
							let rollResult;

							if (itemId === "unarmed") {
								const difficulty = inCombat
									? getDefenseDifficulty(templateData.target.stance)
									: 3;

								rollResult = await game.usr.usrRoll({
									actor: target,
									trait: "melee",
									difficulty: difficulty - 1,
									diceBonus: diceBonus,
									flavor: game.i18n.localize("USR.DefenseUnarmed"),
									skipDamage: true,
									createMessage: false,
								});
							} else {
								const item = target.items.get(itemId);
								if (item) {
									rollResult = await item.rollDefend({
										diceBonus,
										createMessage: false,
									});
								}
							}

							// Handle Combatant updates
							if (inCombat && combatant) {
								const updates = {
									"flags.usr.position":
										templateData.target.position - positionCost,
								};
								if (actionType !== "extra")
									updates["flags.usr.action.acted"] = true;
								await combatant.update(updates);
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

			// Add interactivity after render
			const html = dialog.element;
			const slider = html.querySelector(".boost-dice-slider");
			const valueDisplay = html.querySelector(".boost-value");
			const actionRadios = html.querySelectorAll('input[name="actionType"]');
			const maxPosition = templateData.target.position;
			const stance = templateData.target.stance;

			const updateSlider = () => {
				const actionType =
					html.querySelector('input[name="actionType"]:checked')?.value ||
					"main";
				let currentMax = maxPosition;

				// Extra action cost (1 Position) unless in defensive stance
				if (actionType === "extra" && stance !== "defensive") {
					currentMax = Math.max(0, maxPosition - 1);
				}

				if (slider) {
					slider.max = currentMax;
					if (parseInt(slider.value, 10) > currentMax) {
						slider.value = currentMax;
					}
					if (valueDisplay) valueDisplay.textContent = slider.value;
				}

				// Update max label if it exists
				const maxLabel = html.querySelector(".slider-labels span:last-child");
				if (maxLabel)
					maxLabel.textContent = game.i18n.format("USR.DefenseBoostMax", {
						max: currentMax,
					});
			};

			if (slider) {
				slider.addEventListener("input", (e) => {
					if (valueDisplay) valueDisplay.textContent = e.target.value;
				});
			}

			actionRadios.forEach((radio) => {
				radio.addEventListener("change", updateSlider);
			});

			// Initial run
			updateSlider();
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
 * Sync active combatant's target flag when manually targeting on canvas.
 * Enforce single targeting by releasing other targets.
 */
Hooks.on("targetToken", (user, token, targeted) => {
	if (user.id !== game.user.id) return;

	const refreshActorSheets = () => {
		for (const app of foundry.applications.instances.values()) {
			if (app instanceof usrActorSheet && app.rendered) {
				app.render();
			}
		}
	};

	if (!targeted) {
		refreshActorSheets();
		return;
	}

	// Enforce single target
	for (let t of user.targets) {
		if (t !== token) t.setTarget(false, { releaseOthers: false, group: true });
	}

	refreshActorSheets();

	if (!game.combat?.active || game.combat.getFlag("usr", "phase") !== 3) return;

	const activeCombatant = game.combat.turns[game.combat.turn];
	if (!activeCombatant || (!activeCombatant.isOwner && !game.user.isGM)) return;

	const targetedCombatant = game.combat.combatants.find(
		(c) => c.tokenId === token.document.id,
	);
	if (targetedCombatant && targetedCombatant.id !== activeCombatant.id) {
		activeCombatant.setFlag("usr", "action.targetId", targetedCombatant.id);
	}
});

/**
 * Draw the position tracker on tokens when in combat.
 */
Hooks.on("refreshToken", (token) => {
	const combatant = token.combatant;

	if (!combatant || !game.combat?.active) {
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
	const position = combatant.getFlag("usr", "position") ?? 4;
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
 * 1. Refresh token when combatant position changes.
 * 2. Automatic phase transitions (Phase 1 -> Phase 2 and Phase 2 -> Phase 3).
 */
Hooks.on("updateCombatant", async (combatant, changed, options, userId) => {
	if (foundry.utils.hasProperty(changed, "flags.usr.position")) {
		const token = combatant.token?.object;
		if (token) token.renderFlags.set({ refreshState: true });
	}

	// Automatic transitions
	const combat = combatant.parent;
	if (!combat || !combat.active) return;

	// Only active GM should perform the automatic transitions
	const activeGM = game.users.activeGM;
	if (!activeGM || game.user.id !== activeGM.id) return;

	const phase = combat.getFlag("usr", "phase") || 1;

	// Phase 1 -> Phase 2 transition when all non-defeated combatants have defined their actions
	if (
		phase === 1 &&
		foundry.utils.hasProperty(changed, "flags.usr.action.stance")
	) {
		const activeCombatants = combat.combatants.filter((c) => !c.isDefeated);
		if (activeCombatants.length > 0) {
			const allDefined = activeCombatants.every((c) => {
				const action = c.getFlag("usr", "action");
				return !!action?.stance;
			});
			if (allDefined) {
				await combat.nextPhase();
			}
		}
	}

	// Phase 2 -> Phase 3 transition when all non-defeated combatants have rolled initiative
	if (phase === 2 && "initiative" in changed) {
		const activeCombatants = combat.combatants.filter((c) => !c.isDefeated);
		if (activeCombatants.length > 0) {
			const allRolled = activeCombatants.every((c) => c.initiative !== null);
			if (allRolled) {
				await combat.nextPhase();
			}
		}
	}
});

/**
 * Handle turn changes in combat (Phase 3 only):
 * 1. Mark the previous combatant as acted (for GM only).
 * 2. Select, target, and pan to the active combatant's token (for GM & owner).
 */
Hooks.on("updateCombat", async (combat, changed, options, userId) => {
	if (!combat.active) return;

	const phase = combat.getFlag("usr", "phase");
	if (phase !== 3) return;

	// Only trigger if turn index has changed
	if (!("turn" in changed)) return;

	const currentTurn = changed.turn;
	const activeGM = game.users.activeGM;

	// 1. Mark previous active combatant as acted (GM only)
	if (activeGM && game.user.id === activeGM.id) {
		const priorTurn = combat.previous?.turn ?? null;
		if (
			priorTurn !== null &&
			priorTurn !== undefined &&
			priorTurn !== currentTurn
		) {
			const priorCombatant = combat.turns[priorTurn];
			if (priorCombatant && !priorCombatant.getFlag("usr", "action.acted")) {
				await priorCombatant.setFlag("usr", "action.acted", true);
			}
		}
	}

	// 2. Select and pan to the new active combatant's token
	if (currentTurn === null || currentTurn === undefined) return;
	const combatant = combat.turns[currentTurn];
	if (!combatant) return;

	// Only proceed if the current user is the owner of the combatant or a GM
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

	// Handle targeting
	const action = combatant.getFlag("usr", "action");
	if (action?.targetId && !action.targetId.startsWith("custom:")) {
		const targetCombatant = combat.combatants.get(action.targetId);
		const targetToken = targetCombatant?.token?.object;
		if (targetToken && targetToken.isVisible) {
			targetToken.setTarget(true, { releaseOthers: true });
		} else {
			canvas.tokens.setTargets([]);
		}
	} else {
		canvas.tokens.setTargets([]);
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
