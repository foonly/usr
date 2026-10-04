import { usr } from "./config.mjs";
import { showRoll } from "./roll.mjs";
import { messageModeOptions } from "./chat.mjs";

const { DialogV2 } = foundry.applications.api;

function getDialogValue(dialog, selector) {
	return dialog.element.querySelector(selector)?.value;
}

export function removeStun(actor) {
	const health = foundry.utils.deepClone(actor.system.health);
	if (health.x > 0) {
		health.x--;
		actor.update({ "system.health": health });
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
				callback: (_event, _button, dialog) => {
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

					actor.update({ "system.health": health });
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
			ChatMessage.create({
				speaker: ChatMessage.getSpeaker({ actor }),
				content: game.i18n.localize("USR.ChipRedNegatedHalf"),
				flavor: game.i18n.localize("USR.ChipMitigation"),
			});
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
					setDamage(args.amount, args.type, actor);
					if (["m", "s", "d"].includes(args.type) && args.amount > 0) {
						triggerTraumaCheck(actor, args.type, args.amount, args.location);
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
					resistDamage(args.amount, args.type, actor, args.location);
				},
			},
		],
	}).render({ force: true });
}

function resistDamage(amount, type, actor, location = "none") {
	const resist = actor.system.damage.resistance[type];
	const woundLabel = game.i18n.localize(usr.wounds[type].label);

	new Roll(`${amount}d10`).evaluate().then((roll) => {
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
		let remaining = amount - result.successes;
		result.total = game.i18n.format("USR.ResistRemaining", {
			remaining,
			amount,
		});

		const speaker = ChatMessage.getSpeaker({ actor: actor });
		showRoll(
			roll,
			result,
			speaker,
			game.i18n.format("USR.ResistFlavor", { amount, wound: woundLabel }),
		);

		if (remaining > 0) {
			setDamage(remaining, type, actor);

			if (["m", "s", "d"].includes(type)) {
				triggerTraumaCheck(actor, type, remaining, location);
			}
		}
	});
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
				ChatMessage.create({
					speaker: ChatMessage.getSpeaker({ actor }),
					content: game.i18n.localize("USR.ChipRedNegatedTrauma"),
					flavor: game.i18n.localize("USR.ChipMitigation"),
				});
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
		const bleedingOrder = ["none", "low", "medium", "high"];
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
			bloodRoll.toMessage({
				speaker: ChatMessage.getSpeaker({ actor }),
				flavor: game.i18n.localize("USR.TraumaBloodLoss"),
			});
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

		const locationLabel = game.i18n.localize(
			`USR.Area${location.charAt(0).toUpperCase() + location.slice(1)}`,
		);
		const content = `
			<div class="trauma-roll">
				<h3>${game.i18n.format("USR.TraumaCheckTitle", { title })}</h3>
				<p><strong>${game.i18n.localize("USR.TraumaRoll")}:</strong> ${roll.formula} = ${total}</p>
				<p>${localizedLabel}</p>
				${location !== "none" ? `<p><strong>${game.i18n.localize("USR.HitLocation")}:</strong> ${locationLabel}</p>` : ""}
				${subTableText ? `<div class="trauma-subeffect" style="margin-top: 0.5rem; padding: 0.4rem; background: rgba(0,0,0,0.15); border-left: 2px solid var(--usr-accent); border-radius: 2px;"><p><strong>${game.i18n.localize("USR.TraumaLocationInjury")}:</strong> ${subTableText}</p></div>` : ""}
				<p><strong>${game.i18n.localize("USR.TraumaSystemicBleeding")}:</strong> ${game.i18n.localize(`USR.Bleeding${result.bleeding.charAt(0).toUpperCase() + result.bleeding.slice(1)}`)}</p>
			</div>
		`;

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

function setDamage(amount, type, actor) {
	const health = foundry.utils.deepClone(actor.system.health);
	health[type] += amount;

	actor.update({ "system.health": health });

	const speaker = ChatMessage.getSpeaker({ actor });
	const content = game.i18n.format("USR.DamageReceived", {
		amount,
		wound: game.i18n.localize(usr.wounds[type].label),
	});
	ChatMessage.create(
		{
			content,
			speaker,
			flavor: game.i18n.localize("USR.DamageReceivedFlavor"),
		},
		messageModeOptions(),
	);
}
