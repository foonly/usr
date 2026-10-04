import { usr } from "./config.mjs";

const { DialogV2 } = foundry.applications.api;

function getDialogValue(dialog, selector) {
	return dialog.element.querySelector(selector)?.value ?? "";
}

export async function useChip(data) {
	const { actor, type } = data;

	if (type === "red") {
		if (!(actor.system.chips.red > 0)) return null;

		const bleedingLevels = ["none", "low", "medium", "high"];
		const currentBleeding = actor.system.bleeding || "none";
		const canAdrenaline = currentBleeding !== "none";

		const buttons = [
			{
				action: "negate",
				label: game.i18n.localize("USR.ChipRedNegate"),
				icon: "fa-solid fa-shield-halved",
				callback: () => "negate",
			},
			{
				action: "adrenaline",
				label: game.i18n.localize("USR.ChipRedAdrenaline"),
				icon: "fa-solid fa-heart-pulse",
				disabled: !canAdrenaline,
				callback: () => "adrenaline",
			},
			{
				action: "generic",
				label: game.i18n.localize("USR.ChipRedOther"),
				icon: "fa-solid fa-dice",
				callback: () => "generic",
			},
		];

		const action = await DialogV2.wait({
			window: { title: game.i18n.localize("USR.ChipRedDialogTitle") },
			content: `<p>${game.i18n.localize("USR.ChipRedDialogContent")}</p>`,
			buttons,
			classes: ["usr", "dialog"],
			rejectClose: false,
		});

		if (!action) return null;

		// Handle Adrenaline Clench immediately
		if (action === "adrenaline") {
			const currentIndex = bleedingLevels.indexOf(currentBleeding);
			const newBleeding = bleedingLevels[Math.max(0, currentIndex - 1)];
			await actor.update({
				"system.bleeding": newBleeding,
				"system.chips.red": actor.system.chips.red - 1,
			});
			return game.i18n.localize("USR.ChipRedAdrenalineUsed");
		}

		// For negate or generic, we just subtract the chip and return the label
		await actor.update({ "system.chips.red": actor.system.chips.red - 1 });
		return action === "negate"
			? game.i18n.localize("USR.ChipRedNegateUsed")
			: game.i18n.localize("USR.ChipRedFate");
	}

	const confirmation = await DialogV2.confirm({
		content: game.i18n.format("USR.ChipUseConfirm", {
			chip: game.i18n.localize(
				`USR.Chip${data.type.charAt(0).toUpperCase() + data.type.slice(1)}`,
			),
		}),
		rejectClose: false,
	});

	if (!confirmation) {
		return null;
	}

	const newChips = {
		white: data.actor.system.chips.white,
		green: data.actor.system.chips.green,
		blue: data.actor.system.chips.blue,
		red: data.actor.system.chips.red,
		black: data.actor.system.chips.black,
	};

	if (newChips[data.type] > 0) {
		newChips[data.type]--;
		data.actor.update({ "system.chips": newChips });
		return data.type;
	}
}

export async function editAsset(actor, index = -1) {
	const assets = foundry.utils.deepClone(actor.system.assets ?? []);
	let name = "";
	let amount = 0;
	if (index > -1) {
		const asset = assets[index];
		name = asset.name;
		amount = Number.parseInt(asset.amount, 10);
	}

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/helpers/asset-dialog.hbs",
		{ name, amount },
	);

	return new DialogV2({
		classes: ["usr", "dialog", "language"],
		window: {
			title: game.i18n.localize("USR.Asset"),
		},
		content,
		buttons: [
			{
				action: "save",
				icon: "fa-solid fa-earth-europe",
				label: game.i18n.localize("USR.Save"),
				default: true,
				callback: (_event, _button, dialog) => {
					const name = getDialogValue(dialog, "#asset");
					const amount = Number.parseInt(
						getDialogValue(dialog, "#amount") || "0",
						10,
					);

					if (name.length) {
						if (index === -1) {
							assets.push({
								name,
								amount,
							});
						} else {
							const asset = assets[index];
							asset.name = name;
							asset.amount = amount;
						}
						actor.update({ "system.assets": assets });
					}
				},
			},
		],
	}).render({ force: true });
}

export async function editLanguage(actor, index = -1) {
	const languages = foundry.utils.deepClone(actor.system.languages ?? []);
	let name = "";
	let speak = 0;
	let write = 0;
	if (index > -1) {
		const language = languages[index];
		name = language.name;
		speak = Number.parseInt(language.speak, 10);
		write = Number.parseInt(language.write, 10);
	}

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/helpers/language-dialog.hbs",
		{
			name,
			speakList: usr.speak.map((label, i) => {
				return { label: game.i18n.localize(label), active: i === speak };
			}),
			writeList: usr.write.map((label, i) => {
				return { label: game.i18n.localize(label), active: i === write };
			}),
		},
	);

	return new DialogV2({
		classes: ["usr", "dialog", "language"],
		window: {
			title: game.i18n.localize("USR.Language"),
		},
		content,
		buttons: [
			{
				action: "save",
				icon: "fa-solid fa-earth-europe",
				label: game.i18n.localize("USR.Save"),
				default: true,
				callback: (_event, _button, dialog) => {
					const name = getDialogValue(dialog, "#language");
					const speak = Number.parseInt(
						getDialogValue(dialog, "#speak") || "0",
						10,
					);
					const write = Number.parseInt(
						getDialogValue(dialog, "#write") || "0",
						10,
					);

					if (name.length) {
						if (index === -1) {
							languages.push({
								name,
								speak,
								write,
							});
						} else {
							const language = languages[index];
							language.name = name;
							language.speak = speak;
							language.write = write;
						}
						languages.sort(languageSort);
						actor.update({ "system.languages": languages });
					}
				},
			},
		],
	}).render({ force: true });
}

function languageSort(a, b) {
	if (a.speak !== b.speak) {
		return b.speak - a.speak;
	}
	if (a.write !== b.write) {
		return b.write - a.write;
	}
	if (a.name < b.name) {
		return -1;
	}
	if (a.name > b.name) {
		return 1;
	}
	return 0;
}

export async function editKnowledge(actor, index = -1) {
	const knowledge = foundry.utils.deepClone(actor.system.knowledge ?? []);
	let name = "";
	let level = 0;
	let approved = true;

	if (index > -1) {
		const know = knowledge[index];
		name = know.name;
		level = Number.parseInt(know.level, 10);
		approved = know.approved !== false;
	}

	const categories = Object.entries(usr.knowledgeCategories).reduce(
		(acc, [slug, labelKey]) => {
			acc[slug] = game.i18n.localize(labelKey);
			return acc;
		},
		{},
	);

	// Add world knowledge from settings
	const worldKnowledge = game.settings.get("usr", "worldKnowledge");
	if (worldKnowledge) {
		worldKnowledge.split(",").forEach((k) => {
			const trimmed = k.trim();
			if (trimmed) categories[trimmed] = trimmed;
		});
	}

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/helpers/knowledge-dialog.hbs",
		{
			name,
			categories,
			levelList: usr.knowledge.map((label, i) => {
				return { label: game.i18n.localize(label), active: i === level };
			}),
			showApproval: game.user.isGM,
			approved,
		},
	);

	return new DialogV2({
		classes: ["usr", "dialog", "knowledge"],
		window: {
			title: game.i18n.localize("USR.Knowledge"),
		},
		content,
		buttons: [
			{
				action: "save",
				icon: "fa-solid fa-book",
				label: game.i18n.localize("USR.Save"),
				default: true,
				callback: (_event, _button, dialog) => {
					let name = getDialogValue(dialog, "#knowledge");
					const selectValue = getDialogValue(dialog, "#knowledge-select");
					if (selectValue) {
						name = categories[selectValue];
					}
					const level = Number.parseInt(getDialogValue(dialog, "#level"), 10);
					// Only GMs can approve. A player's new or changed entry needs approval.
					const approvedElement = dialog.element.querySelector("#approved");
					let isApproved;
					if (game.user.isGM) {
						isApproved = approvedElement ? approvedElement.checked : true;
					} else if (index === -1) {
						isApproved = false;
					} else {
						const existing = knowledge[index];
						const changed =
							existing.name !== name ||
							Number.parseInt(existing.level, 10) !== level;
						isApproved = changed ? false : existing.approved !== false;
					}

					if (name.length) {
						if (index === -1) {
							knowledge.push({
								name,
								level,
								approved: isApproved,
							});
						} else {
							knowledge[index].name = name;
							knowledge[index].level = level;
							knowledge[index].approved = isApproved;
						}
						knowledge.sort(knowledgeSort);
						actor.update({ "system.knowledge": knowledge });
					}
				},
			},
		],
	}).render({ force: true });
}

export async function editContact(actor, index = -1) {
	const contacts = foundry.utils.deepClone(actor.system.contacts ?? []);
	let name = "";
	let type = "individual";
	let level = 0;
	let shortDescription = "";
	let details = "";

	if (index > -1) {
		const contact = contacts[index];
		name = contact.name;
		type = contact.type;
		level = contact.level;
		shortDescription = contact.shortDescription;
		details = contact.details;
	}

	const content = await foundry.applications.handlebars.renderTemplate(
		"systems/usr/templates/helpers/contact-dialog.hbs",
		{
			name,
			type,
			level,
			shortDescription,
			details,
			levelList: usr.contactLevels.map((label, i) => {
				return { label: game.i18n.localize(label), active: i === level };
			}),
			typeList: Object.entries(usr.contactTypes).map(([key, label]) => {
				return { key, label: game.i18n.localize(label), active: key === type };
			}),
		},
	);

	const buttons = [
		{
			action: "save",
			icon: "fa-solid fa-address-book",
			label: game.i18n.localize("USR.Save"),
			default: true,
			callback: (_event, _button, dialog) => {
				const name = getDialogValue(dialog, "#contact-name");
				const type = getDialogValue(dialog, "#contact-type");
				let level = Number.parseInt(
					getDialogValue(dialog, "#contact-level"),
					10,
				);
				const shortDescription = getDialogValue(dialog, "#contact-short");
				const details = getDialogValue(dialog, "#contact-details");

				// Group contacts can only be at level 0 or 1.
				if (type === "group" && level > 1) {
					level = 1;
				}

				if (name.length) {
					if (index === -1) {
						contacts.push({
							name,
							type,
							level,
							shortDescription,
							details,
						});
					} else {
						contacts[index] = {
							name,
							type,
							level,
							shortDescription,
							details,
						};
					}
					actor.update({ "system.contacts": contacts });
				}
			},
		},
	];

	// Only existing contacts can be deleted.
	if (index > -1) {
		buttons.push({
			action: "delete",
			icon: "fa-solid fa-trash",
			label: game.i18n.localize("USR.Delete"),
			callback: () => {
				contacts.splice(index, 1);
				actor.update({ "system.contacts": contacts });
			},
		});
	}

	return new DialogV2({
		classes: ["usr", "dialog", "contact"],
		window: {
			title: game.i18n.localize("USR.Contact"),
		},
		content,
		buttons,
	}).render({ force: true });
}

function knowledgeSort(a, b) {
	if (a.level !== b.level) {
		return b.level - a.level;
	}
	if (a.name < b.name) {
		return -1;
	}
	if (a.name > b.name) {
		return 1;
	}
	return 0;
}
