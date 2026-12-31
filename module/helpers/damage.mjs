import { usr } from "./config.mjs";
import { showRoll } from "./roll.mjs";
import { messageModeOptions } from "./chat.mjs";
import { getDialogValue } from "./dialog.mjs";
import {
	breakCombatConcentration,
	getCombatant,
	isActiveCombat,
} from "./combat.mjs";

const { DialogV2 } = foundry.applications.api;

export async function removeStun(actor) {
	const health = foundry.utils.deepClone(actor.system.health);
	if (health.x > 0) {
		health.x--;
		await actor.update({ "system.health": health });
	}
}

export async function addHealingPoints(actor) {
	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/helpers/heal-dialog.hbs",
		{},
	);

	return new DialogV2({
		classes: ["usr", "dialog", "heal"],
		window: {
			title: game.i18n.localize("USR.HealDialogTitle"),
		},
		content,
		buttons: [
			{
				action: "heal",
				icon: "fa-solid fa-mortar-pestle",
				label: game.i18n.localize("USR.Heal"),
				default: true,
				callback: async (_event, _button, dialog) => {
					let total = 0;
					const health = foundry.utils.deepClone(actor.system.health);
					const added = Number.parseInt(getDialogValue(dialog, "#add-hp"), 10);
					health.hp = (health.hp ?? 0) + (Number.isFinite(added) ? added : 0);

					// Wounds can't be healed while the Blood Pool isn't full; HP is kept.
					const blood = actor.system.blood;
					const canHealWounds = blood.value >= blood.max;
					const hasWounds = Object.entries(usr.wounds).some(
						([key, wound]) => wound.hp > 0 && health[key] > 0,
					);
					if (!canHealWounds && hasWounds) {
						ui.notifications.info(
							game.i18n.localize("USR.NotifyBloodPoolNotFull"),
						);
					}

					if (health.hp > 0) {
						Object.keys(usr.wounds).forEach((key) => {
							const wound = usr.wounds[key];
							if (wound.hp > 0) {
								if (!canHealWounds) {
									total += health[key];
									return;
								}
								let nr = health[key];
								if (nr > 0) {
									let healNr = Math.floor(health.hp / wound.hp);
									if (healNr > nr) healNr = nr;
									health[key] -= healNr;
									health.hp -= healNr * wound.hp;
								}
							} else {
								health[key] = 0;
							}
							total += health[key];
						});
					}
					if (total < 1) {
						health.hp = 0;
					}

					await actor.update({ "system.health": health });
				},
			},
		],
	}).render({ force: true });
}

function getArgs(dialog) {
	const type = getDialogValue(dialog, "#wound") ?? "x";
	const location = getDialogValue(dialog, "#location") ?? "none";
	// An empty field gives "", so fall back to 0 for anything that isn't a number.
	let amount = Number.parseInt(getDialogValue(dialog, "#add-damage"), 10);
	amount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
	const spendRed = dialog.element.querySelector("#spend-red")?.checked ?? false;
	return { type, location, amount, spendRed };
}

async function applyRedChipMitigation(actor, args) {
	if (args.spendRed) {
		const redChips = actor.system.chips?.red ?? 0;
		if (redChips > 0) {
			await actor.update({ "system.chips.red": redChips - 1 });
			// Negate half the damage, rounded down.
			args.amount -= Math.floor(args.amount / 2);
			await ChatMessage.create(
				{
					speaker: ChatMessage.getSpeaker({ actor }),
					content: game.i18n.localize("USR.ChipRedNegatedHalf"),
					flavor: game.i18n.localize("USR.ChipMitigation"),
				},
				messageModeOptions(),
			);
		}
	}
}

export async function addDamage(actor) {
	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/helpers/damage-dialog.hbs",
		{
			wounds: usr.wounds,
			redChips: actor.system.chips?.red ?? 0,
		},
	);

	return new DialogV2({
		classes: ["usr", "dialog", "damage"],
		window: {
			title: game.i18n.localize("USR.TakeDamage"),
		},
		content,
		buttons: [
			{
				action: "damage",
				icon: "fa-solid fa-burst",
				label: game.i18n.localize("USR.Damage"),
				callback: async (_event, _button, dialog) => {
					const args = getArgs(dialog);
					if (args.amount <= 0) return;
					await applyRedChipMitigation(actor, args);
					await setDamage(args.amount, args.type, actor);
					if (["m", "s", "d"].includes(args.type) && args.amount > 0) {
						await triggerTraumaCheck(actor, args.type, args.amount, args.location);
					}
				},
			},
			{
				action: "resist",
				icon: "fa-solid fa-person-burst",
				label: game.i18n.localize("USR.Resist"),
				default: true,
				callback: async (_event, _button, dialog) => {
					const args = getArgs(dialog);
					if (args.amount <= 0) return;
					await applyRedChipMitigation(actor, args);
					await resistDamage(args.amount, args.type, actor, args.location);
				},
			},
		],
	}).render({ force: true });
}

/**
 * Apply incoming damage to an actor using the resist mechanic, optionally
 * spending a Red Fate Chip first to halve incoming damage (rounded down).
 * @param {Actor} actor
 * @param {object} options
 * @param {number} options.amount
 * @param {string} options.type       Wound key ("x", "l", "m", "s", "d")
 * @param {string} [options.location] Body area ("head", "arms", "torso", "legs", "none")
 * @param {boolean} [options.spendRed]
 * @returns {Promise<boolean>}
 */
export async function applyIncomingDamage(
	actor,
	{ amount, type, location = "none", spendRed = false },
) {
	if (!actor || !(amount > 0)) return false;
	const args = { amount, type, location, spendRed };
	if (args.spendRed) {
		const redChips = actor.system.chips?.red ?? 0;
		if (redChips <= 0) {
			ui.notifications.error(
				game.i18n.format("USR.NotifyNoChips", {
					chip: game.i18n.localize("USR.ChipRed"),
				}),
			);
			return false;
		}
		await applyRedChipMitigation(actor, args);
	}
	if (args.amount > 0) {
		await resistDamage(args.amount, args.type, actor, args.location);
	}
	return true;
}

async function resistDamage(amount, type, actor, location = "none") {
	const resist = actor.system.damage.resistance[type];
	const woundLabel = game.i18n.localize(usr.wounds[type].label);

	const roll = await new Roll(`${amount}d10`).evaluate();
	const result = {
		amount,
		type: "d10",
		resist,
		dice: [],
		successes: 0,
		critical: false,
		formula: game.i18n.format("USR.ResistFormula", {
			resist,
			wound: woundLabel,
		}),
		total: "",
	};

	for (const die of roll.dice[0].results) {
		result.dice.push({
			value: die.result,
			success: die.result <= resist,
		});
		if (die.result <= resist) {
			result.successes++;
		}
	}
	const remaining = amount - result.successes;
	result.total = game.i18n.format("USR.ResistRemaining", {
		remaining,
		amount,
	});

	const speaker = ChatMessage.getSpeaker({ actor: actor });
	await showRoll(
		roll,
		result,
		speaker,
		game.i18n.format("USR.ResistFlavor", { amount, wound: woundLabel }),
	);

	if (remaining > 0) {
		await setDamage(remaining, type, actor);

		if (["m", "s", "d"].includes(type)) {
			await triggerTraumaCheck(actor, type, remaining, location);
		}
	}
}

export async function triggerTraumaCheck(
	actor,
	type,
	netDamage,
	location = "none",
) {
	try {
		console.log(
			`USR | Triggering Trauma Check for ${actor.name} (Type: ${type}, Net Damage: ${netDamage}, Location: ${location})`,
		);

		// Check for Red Chips
		const redChips = actor.system.chips?.red ?? 0;
		if (redChips > 0) {
			const spend = await DialogV2.confirm({
				window: { title: game.i18n.localize("USR.TraumaNegateTitle") },
				content: `<p>${game.i18n.format("USR.TraumaNegateContent", { count: redChips })}</p>`,
				classes: ["usr", "dialog"],
			});

			if (spend) {
				await actor.update({ "system.chips.red": redChips - 1 });
				await ChatMessage.create(
					{
						speaker: ChatMessage.getSpeaker({ actor }),
						content: game.i18n.localize("USR.ChipRedNegatedTrauma"),
						flavor: game.i18n.localize("USR.ChipMitigation"),
					},
					messageModeOptions(),
				);
				return;
			}
		}

		let modifier = 0;
		if (type === "m") modifier = netDamage;
		else if (type === "s") modifier = netDamage * 2;
		else if (type === "d") modifier = netDamage * 3;

		const roll = await new Roll(`2d10 + ${modifier}`).evaluate();
		const total = roll.total;

		let result = usr.traumaTable[usr.traumaTable.length - 1];
		for (const entry of usr.traumaTable) {
			if (total <= entry.total) {
				result = entry;
				break;
			}
		}

		// Apply bleeding if worse than current
		const bleedingOrder = Object.keys(usr.bleedingLevels);
		const currentBleeding = actor.system.bleeding || "none";
		if (
			bleedingOrder.indexOf(result.bleeding) >
			bleedingOrder.indexOf(currentBleeding)
		) {
			await actor.update({ "system.bleeding": result.bleeding });
		}

		// Handle Death's Door (Lose 1D4 Blood Points)
		if (result.label === "USR.TraumaDeathsDoor") {
			const bloodRoll = await new Roll("1d4").evaluate();
			const currentBlood = actor.system.blood.value;
			await actor.update({
				"system.blood.value": Math.max(0, currentBlood - bloodRoll.total),
			});
			await bloodRoll.toMessage(
				{
					speaker: ChatMessage.getSpeaker({ actor }),
					flavor: game.i18n.localize("USR.TraumaBloodLoss"),
				},
				messageModeOptions(),
			);
		}

		const speaker = ChatMessage.getSpeaker({ actor });
		const localizedLabel = game.i18n.localize(result.label);
		const title = localizedLabel.includes(":")
			? localizedLabel.split(":")[0]
			: game.i18n.localize("USR.TraumaCheck");

		// Sub-table mapping for locations
		const subTableKeyMap = {
			"USR.TraumaGrizzledScar": "scar",
			"USR.TraumaBoneFracture": "fracture",
			"USR.TraumaSevereNerveInjury": "nerve",
			"USR.TraumaCatastrophicMaiming": "maim",
		};

		let subTableText = "";
		if (location !== "none") {
			const subKey = subTableKeyMap[result.label];
			if (subKey) {
				const subTableStringKey = usr.traumaSubTable[location]?.[subKey];
				if (subTableStringKey) {
					subTableText = game.i18n.localize(subTableStringKey);
				}
			}
		}

		const locationLabel =
			location !== "none"
				? game.i18n.localize(
						`USR.Area${location.charAt(0).toUpperCase() + location.slice(1)}`,
					)
				: "";
		const bleedingLabel = game.i18n.localize(
			`USR.Bleeding${result.bleeding.charAt(0).toUpperCase() + result.bleeding.slice(1)}`,
		);
		const content = await foundry.applications.handlebars.renderTemplate(
			"systems/usr/templates/helpers/trauma-roll.hbs",
			{
				title,
				formula: roll.formula,
				total,
				localizedLabel,
				locationLabel,
				subTableText,
				bleedingLabel,
			},
		);

		await roll.toMessage(
			{
				speaker,
				flavor: game.i18n.localize("USR.TraumaCheck"),
				content,
			},
			messageModeOptions(),
		);
		console.log(
			"USR | Trauma Check message created successfully via roll.toMessage.",
		);
	} catch (error) {
		console.error("USR | Error in triggerTraumaCheck:", error);
	}
}

async function setDamage(amount, type, actor) {
	const health = foundry.utils.deepClone(actor.system.health);
	health[type] += amount;

	await actor.update({ "system.health": health });

	// Taking damage in combat breaks any active Aim or Reload progress.
	if (isActiveCombat()) {
		const combatant = getCombatant(actor);
		if (combatant) {
			await breakCombatConcentration(combatant, {
				breakAim: true,
				breakReload: true,
			});
		}
	}

	const speaker = ChatMessage.getSpeaker({ actor });
	const content = game.i18n.format("USR.DamageReceived", {
		amount,
		wound: game.i18n.localize(usr.wounds[type].label),
	});
	await ChatMessage.create(
		{
			content,
			speaker,
			flavor: game.i18n.localize("USR.DamageReceivedFlavor"),
		},
		messageModeOptions(),
	);
}
