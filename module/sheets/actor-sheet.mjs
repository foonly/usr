import { rollChip, rollXp, usrRoll } from "../helpers/roll.mjs";
import { addDamage, addHealingPoints, removeStun } from "../helpers/damage.mjs";
import { TraitSheet } from "./trait-sheet.mjs";
import {
	editLanguage,
	editKnowledge,
	editContact,
	editAsset,
	useChip,
} from "../helpers/dialog.mjs";
import { usr } from "../helpers/config.mjs";
import {
	breakCombatConcentration,
	chooseCommittedStrike,
	getAimState,
	getBypassPenalty,
	getCombatant,
	getCombatantPosition,
	getDefenseDifficulty,
	getReloadState,
	isFullDefense,
	MAX_POSITION,
	performAimAction,
	performFullDefense,
	performRegainPosition,
	performReloadAction,
	performTacticalSprint,
} from "../helpers/combat.mjs";
import { messageModeOptions } from "../helpers/chat.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheet } = foundry.applications.sheets;

/**
 * Extend the basic ActorSheet with some very simple modifications.
 */
export class usrActorSheet extends HandlebarsApplicationMixin(ActorSheet) {
	static DEFAULT_OPTIONS = {
		classes: ["usr", "sheet", "actor"],
		position: {
			width: 720,
			height: 720,
		},
		window: {
			contentClasses: ["standard-form"],
			resizable: true,
		},
		form: {
			submitOnChange: true,
		},
	};

	static PARTS = {
		sheet: {
			template: "systems/usr/templates/actor/actor-character-sheet.hbs",
			root: true,
			scrollable: [".sheet-body"],
		},
	};

	static TABS = {
		primary: {
			tabs: [
				{ id: "bio" },
				{ id: "traits" },
				{ id: "combat" },
				{ id: "knowledge" },
				{ id: "items" },
			],
			initial: "traits",
		},
	};

	get title() {
		return this.actor.name || super.title;
	}

	get template() {
		return `systems/usr/templates/actor/actor-${this.actor.type}-sheet.hbs`;
	}

	/* -------------------------------------------- */

	/** @override */
	_configureRenderParts(options) {
		const parts = super._configureRenderParts(options);
		parts.sheet.template = this.template;
		return parts;
	}

	/* -------------------------------------------- */

	/** @override */
	async _prepareContext(options) {
		if (options.isFirstRender && game.combat?.active && getCombatant(this.actor)) {
			this.tabGroups.primary = "combat";
		}
		const context = await super._prepareContext(options);
		const actorData = this.actor.toObject(false);
		// Add derived data for the sheet
		actorData.system.damage = this.actor.system.damage;
		actorData.system.blood = this.actor.system.blood;
		actorData.system.armorCoverage = this.actor.system.armorCoverage;
		actorData.system.encumbrance = this.actor.system.encumbrance;
		actorData.system.equipped = {
			weight:
				Math.round(
					2 * this.actor.system.equippedWeight * CONFIG.usr.weightFactor,
				) / 2,
			unit: CONFIG.usr.weightUnit || "lbs",
		};

		const showEmptySpecs = !!this.actor.getFlag("usr", "showEmptySpecs");
		context.showEmptySpecs = showEmptySpecs;

		// Handle all traits localization and unification
		context.allTraits = [];

		// Helper to process a trait
		const processTrait = (key, traitData) => {
			const trait = foundry.utils.deepClone(traitData);
			trait.key = key;
			trait.localizedLabel = game.i18n.localize(trait.label);

			// Calculate star level based on roll progress
			const getStarLevel = (roll) => {
				if (roll >= 64) return 3;
				if (roll >= 8) return 2;
				if (roll > 0) return 1;
				return 0;
			};
			trait.starLevel = getStarLevel(trait.roll);

			if (trait.hasSpec) {
				const specConfig = usr.specializations[key] || {};
				const processedSpecs = [];
				const existingSpecs = new Map();

				if (Array.isArray(trait.spec)) {
					trait.spec.forEach((spec) => {
						spec.localizedTitle = specConfig[spec.title]
							? game.i18n.localize(specConfig[spec.title])
							: spec.title;
						spec.isLegacy = !specConfig[spec.title];
						spec.starLevel = getStarLevel(spec.roll);
						existingSpecs.set(spec.title, spec);
						processedSpecs.push(spec);
					});
				}

				if (showEmptySpecs) {
					for (const [slug, labelKey] of Object.entries(specConfig)) {
						if (!existingSpecs.has(slug)) {
							processedSpecs.push({
								title: slug,
								localizedTitle: game.i18n.localize(labelKey),
								value: 0,
								modifier: 0,
								roll: 0,
								xp: 0,
								isLegacy: false,
								starLevel: 0,
							});
						}
					}
				}
				trait.spec = processedSpecs;
			} else {
				trait.spec = [];
			}
			return trait;
		};

		// Core Traits
		for (const [key, trait] of Object.entries(actorData.system.traits)) {
			context.allTraits.push(processTrait(key, trait));
		}

		// Skill Traits
		const skillTraitKeys = CONFIG.usr.traits.skills;
		const savedSkillTraits = actorData.system.skillTraits || {};

		for (const key of skillTraitKeys) {
			const savedTrait = savedSkillTraits[key];
			const traitData = {
				label: `USR.Trait${key.charAt(0).toUpperCase() + key.slice(1)}`,
				value: 1,
				xp: 0,
				roll: 0,
				hasSpec: true,
				spec: [],
				...savedTrait,
			};
			context.allTraits.push(processTrait(key, traitData));
		}

		const items = this.actor.items.map((item) => item.toObject(false));
		const biography = actorData.system.biography ?? "";
		const enrichedBiography =
			await foundry.applications.ux.TextEditor.implementation.enrichHTML(
				biography,
				{
					relativeTo: this.actor,
					secrets: this.actor.isOwner,
				},
			);

		context.contactList = (actorData.system.contacts || []).map((contact) => {
			return {
				...contact,
				levelLabel: game.i18n.localize(usr.contactLevels[contact.level]),
				typeLabel: game.i18n.localize(usr.contactTypes[contact.type]),
			};
		});

		const customModifier = this.actor.getFlag("usr", "customModifier") ?? 0;
		const customModifierContinuous = !!this.actor.getFlag(
			"usr",
			"customModifierContinuous",
		);
		const customModOptions = {
			2: "+2",
			1: "+1",
			0: game.i18n.localize("USR.None"),
			"-1": "-1",
			"-2": "-2",
			"-3": "-3",
			"-4": "-4",
		};

		const targetToken = game.user.targets.first();
		const targetActor = targetToken?.actor ?? null;
		const currentTarget = targetToken
			? {
					name: targetToken.name,
					img:
						targetToken.document?.texture?.src ||
						targetActor?.img ||
						CONST.DEFAULT_TOKEN,
				}
			: null;

		const combatant = game.combat?.active ? getCombatant(this.actor) : null;
		let combatStatus = null;
		if (combatant) {
			const position = getCombatantPosition(combatant);
			const aim = getAimState(combatant);
			const reload = getReloadState(combatant);
			combatStatus = {
				position,
				positionDots: Array.from(
					{ length: MAX_POSITION },
					(_, i) => i < position,
				),
				fullDefense: combatant.getFlag("usr", "fullDefense") === true,
				acted: combatant.getFlag("usr", "acted") === true,
				mainActionUsed: combatant.getFlag("usr", "mainActionUsed") === true,
				aim,
				hasAim: aim.successes > 0,
				reload,
			};
		}

		Object.assign(context, {
			actor: actorData,
			items,
			system: actorData.system,
			config: usr,
			flags: actorData.flags,
			owner: this.actor.isOwner,
			rollData: this.actor.getRollData(),
			documentUUID: this.actor.uuid,
			enrichedBiography,
			customModifier,
			customModifierContinuous,
			customModOptions,
			currentTarget,
			inCombat: Boolean(combatant),
			combatStatus,
		});

		if (actorData.type === "character") {
			this._prepareItems(context);
			this._prepareCharacterData(context);
		}

		if (actorData.type === "npc") {
			this._prepareItems(context);
		}

		return context;
	}

	/**
	 * Organize and classify items for character sheets.
	 * @param {object} context The sheet rendering context.
	 */
	_prepareCharacterData(context) {
		context.chipsList = [];
		for (const color of Object.keys(context.system.chips)) {
			for (let i = 0; i < context.system.chips[color]; i++) {
				context.chipsList.push(color);
			}
		}
		context.languageList = context.system.languages.map((lang) => {
			return {
				name: lang.name,
				speak: game.i18n.localize(usr.speak[lang.speak]),
				write: game.i18n.localize(usr.write[lang.write]),
			};
		});
		context.knowledgeList = context.system.knowledge.map((know) => {
			return {
				name: know.name,
				level: game.i18n.localize(usr.knowledge[know.level]),
				approved: know.approved,
			};
		});
	}

	/**
	 * Organize and classify items for actor sheets.
	 * @param {object} context The sheet rendering context.
	 */
	_prepareItems(context) {
		const gear = [];
		const melee = [];
		const ranged = [];
		const armor = [];
		const equippedMelee = [];
		const equippedRanged = [];
		const equippedArmor = [];

		for (const item of context.items) {
			item.img ||= CONST.DEFAULT_TOKEN;
			item.system.calcWeight =
				Math.round(2 * item.system.weight * CONFIG.usr.weightFactor) / 2;

			if (item.type === "item") {
				gear.push(item);
			} else if (item.type === "melee") {
				const specKey = item.system.specialization;
				const specConfig = usr.specializations.melee[specKey];
				item.system.specializationLabel = specConfig
					? game.i18n.localize(specConfig)
					: specKey;
				melee.push(item);
				if (item.system.equipped) equippedMelee.push(item);
			} else if (item.type === "ranged") {
				const specKey = item.system.specialization;
				const specConfig = usr.specializations.ranged[specKey];
				item.system.specializationLabel = specConfig
					? game.i18n.localize(specConfig)
					: specKey;
				item.system.damageText = `${item.system.damage + 1}+`;
				if (item.system.penetration > 0) {
					item.system.damageText += ` (${item.system.penetration + item.system.damage + 1}+)`;
				}
				ranged.push(item);
				if (item.system.equipped) equippedRanged.push(item);
				item.system.noReload = (item.system.reload ?? 1) === 0;
				item.isOutOfAmmo = item.system.noReload
					? (item.system.ammo ?? 0) <= 0
					: (item.system.magazine ?? 0) <= 0;
				const activeReload = context.combatStatus?.reload;
				item.reloadProgress =
					activeReload &&
					activeReload.itemId === item._id &&
					activeReload.progress > 0
						? {
								progress: activeReload.progress,
								required: item.system.reload ?? 1,
							}
						: null;
				// Prepare range tables for combat cards
				const acc = Math.clamp(item.system.accuracy, 0, 7);
				item.rangeTables = {
					normal: usr.rangeTables.normal[acc].map((val, i) => ({
						label: usr.rangeLabels.normal[i],
						dice: usr.rangeDice.normal[i],
						value: val,
					})),
					aimed: usr.rangeTables.aimed[acc].map((val, i) => ({
						label: usr.rangeLabels.aimed[i],
						dice: usr.rangeDice.aimed[i],
						aimRequired: usr.rangeAimRequired[i],
						value: val,
					})),
				};
			} else if (item.type === "armor") {
				const bonus = item.system.deflectBonus ?? 0;
				if (item.system.deflectDie === "none") {
					item.system.deflection = bonus;
					item.system.deflectionText = bonus;
				} else {
					const dieValue = usr.deflectDieMaxValues[item.system.deflectDie] ?? 0;
					const deviation = dieValue - 1;
					item.system.deflection = bonus + 1 + dieValue;
					item.system.deflectionText = `${item.system.deflection} ±${deviation}`;
				}
				armor.push(item);
				if (item.system.equipped) equippedArmor.push(item);
			}
		}

		context.gear = gear;
		context.melee = melee;
		context.ranged = ranged;
		context.armor = armor;
		context.equippedMelee = equippedMelee;
		context.equippedRanged = equippedRanged;
		context.equippedArmor = equippedArmor;

		// Prepare Unarmed Attack
		context.unarmed = { ...this._getUnarmedWeapon(), isUnarmed: true };
	}

	/**
	 * Build the plain weapon data used for unarmed attacks and defense.
	 * @returns {object}
	 */
	_getUnarmedWeapon() {
		const traits = this.actor.system.traits;
		const fortitude = traits.fortitude.value + (traits.fortitude.modifier ?? 0);

		// Check for Unarmed specialization
		const unarmedSpec = traits.melee?.spec?.find(
			(s) => s.title.toLowerCase() === "unarmed",
		);

		return {
			id: "unarmed",
			name: game.i18n.localize("USR.Unarmed"),
			img: "icons/skills/melee/unarmed-punch-fist.webp",
			type: "melee",
			system: {
				damage: Math.round(fortitude * 0.75),
				lethality: "stun",
				quickness: 4,
				impact: Math.max(1, Math.ceil(fortitude / 3)),
				defenseBonus: -1,
				reach: 0,
				specialization: unarmedSpec?.title ?? "",
			},
		};
	}

	/* -------------------------------------------- */

	/** @override */
	async _onRender(context, options) {
		await super._onRender(context, options);

		this.element.classList.add(this.actor.type);
		this.window.content?.classList.add("flexcol", this.actor.type);

		const html = this.form ?? this.element;
		const on = (selector, handler) => {
			for (const element of html.querySelectorAll(selector)) {
				element.addEventListener("click", handler);
			}
		};

		on(".item-edit", (event) => {
			event.preventDefault();
			const element = event.currentTarget;
			const item = this.actor.items.get(element.dataset.itemId);
			item?.sheet.render({ force: true });
		});

		// Everything below changes the actor, so only owners of an editable sheet get it.
		if (!this.isEditable) return;

		on(".rollable", this._onRoll.bind(this));

		const parseDatasetIndex = (element) => {
			if (element.dataset.index === undefined || element.dataset.index === "") {
				return -1;
			}
			const parsed = Number.parseInt(element.dataset.index, 10);
			return Number.isFinite(parsed) ? parsed : -1;
		};

		on(".edit-asset", (event) => {
			event.preventDefault();
			editAsset(this.actor, parseDatasetIndex(event.currentTarget));
		});

		on(".edit-language", (event) => {
			event.preventDefault();
			editLanguage(this.actor, parseDatasetIndex(event.currentTarget));
		});

		on(".edit-knowledge", (event) => {
			event.preventDefault();
			editKnowledge(this.actor, parseDatasetIndex(event.currentTarget));
		});

		on(".edit-contact", (event) => {
			event.preventDefault();
			editContact(this.actor, parseDatasetIndex(event.currentTarget));
		});

		on(".add-heal", () => addHealingPoints(this.actor));
		on(".add-damage", () => addDamage(this.actor));
		on(".remove-stun", () => removeStun(this.actor));
		on(".apply-bleeding", () => {
			const currentBlood = this.actor.system.blood.value;
			if (currentBlood > 0) {
				this.actor.update({ "system.blood.value": currentBlood - 1 });
			}
		});
		on(".blood-refill", () => {
			this.actor.update({ "system.blood.value": this.actor.system.blood.max });
		});

		on(".roll-xp", (event) => {
			event.preventDefault();
			const element = event.currentTarget;
			rollXp({
				actor: this.actor,
				trait: element.dataset.trait,
				spec: element.dataset.spec ?? "",
			});
		});

		on(".roll-chip", (event) => {
			event.preventDefault();
			const element = event.currentTarget;
			rollChip(this.actor, element.dataset.rollChip);
		});

		on(".clickable-chip", async (event) => {
			event.preventDefault();
			const element = event.currentTarget;
			const actor = this.actor;
			const result = await useChip({ actor, type: element.dataset.chip });
			if (!result) return;

			const speaker = ChatMessage.getSpeaker({ actor });
			// Regular chips return their color, red chips an already localized label
			const chip = Object.hasOwn(actor.system.chips, result)
				? game.i18n.localize(
						`USR.Chip${result.charAt(0).toUpperCase() + result.slice(1)}`,
					)
				: result;
			const content = game.i18n.format("USR.SheetUsesChip", { chip });
			ChatMessage.create(
				{ content, speaker, flavor: game.i18n.localize("USR.FateChip") },
				messageModeOptions(),
			);
		});

		for (const element of html.querySelectorAll(".fire-mode-select")) {
			element.addEventListener("change", async (event) => {
				event.preventDefault();
				const item = this.actor.items.get(element.dataset.itemId);
				if (item) {
					await item.update({ "system.fireMode": element.value });
				}
			});
		}

		on(".trait-edit", (event) => {
			const key = event.currentTarget.dataset.trait;
			const trait =
				this.actor.system.traits[key] || this.actor.system.skillTraits[key];
			new TraitSheet(trait, key, this.actor).render({ force: true });
		});

		on(".item-create", this._onItemCreate.bind(this));

		on(".item-delete", async (event) => {
			event.preventDefault();
			const element = event.currentTarget;
			const item = this.actor.items.get(element.dataset.itemId);
			await item?.deleteDialog();
		});

		on(".item-toggle-equipped", async (event) => {
			event.preventDefault();
			const element = event.currentTarget;
			const item = this.actor.items.get(element.dataset.itemId);
			if (item) {
				await item.update({ "system.equipped": !item.system.equipped });
			}
		});

		on(".combat-toggle-main-action", async (event) => {
			event.preventDefault();
			const combatant = game.combat?.active ? getCombatant(this.actor) : null;
			if (combatant) {
				const current = combatant.getFlag("usr", "mainActionUsed") === true;
				await combatant.setFlag("usr", "mainActionUsed", !current);
			}
		});

		on(".combat-regain-position", async (event) => {
			event.preventDefault();
			const combatant = game.combat?.active ? getCombatant(this.actor) : null;
			if (combatant) await performRegainPosition(combatant);
		});

		on(".combat-full-defense", async (event) => {
			event.preventDefault();
			const combatant = game.combat?.active ? getCombatant(this.actor) : null;
			if (combatant) await performFullDefense(combatant);
		});

		on(".combat-tactical-sprint", async (event) => {
			event.preventDefault();
			const combatant = game.combat?.active ? getCombatant(this.actor) : null;
			if (combatant) await performTacticalSprint(combatant);
		});

		on(".combat-clear-aim", async (event) => {
			event.preventDefault();
			const combatant = game.combat?.active ? getCombatant(this.actor) : null;
			if (combatant) {
				await breakCombatConcentration(combatant, {
					breakAim: true,
					breakReload: false,
				});
			}
		});

		on(".ranged-aim", async (event) => {
			event.preventDefault();
			const itemId =
				event.currentTarget.dataset.itemId ||
				event.currentTarget.closest(".item")?.dataset.itemId;
			const item = this.actor.items.get(itemId);
			if (item) await performAimAction(this.actor, item, { snap: false });
		});

		on(".ranged-snap-aim", async (event) => {
			event.preventDefault();
			const itemId =
				event.currentTarget.dataset.itemId ||
				event.currentTarget.closest(".item")?.dataset.itemId;
			const item = this.actor.items.get(itemId);
			if (item) await performAimAction(this.actor, item, { snap: true });
		});

		on(".ranged-quick-reload", async (event) => {
			event.preventDefault();
			const itemId =
				event.currentTarget.dataset.itemId ||
				event.currentTarget.closest(".item")?.dataset.itemId;
			const item = this.actor.items.get(itemId);
			if (item) await performReloadAction(this.actor, item, { quick: true });
		});

		on(".item-reload", async (event) => {
			event.preventDefault();
			const element = event.currentTarget;
			const itemId =
				element.dataset.itemId || element.closest(".item")?.dataset.itemId;
			const item = this.actor.items.get(itemId);
			if (item) await performReloadAction(this.actor, item, { quick: false });
		});

		const toggleEmptySpecs = html.querySelector(".toggle-empty-specs");
		if (toggleEmptySpecs) {
			toggleEmptySpecs.addEventListener("change", async (event) => {
				await this.actor.setFlag(
					"usr",
					"showEmptySpecs",
					event.currentTarget.checked,
				);
			});
		}
	}

	/**
	 * Handle creating a new owned item for the actor using initial data defined in the HTML dataset.
	 * @param {Event} event The originating click event.
	 * @returns {Promise<Item>}
	 * @private
	 */
	async _onItemCreate(event) {
		event.preventDefault();
		const header = event.currentTarget;
		const type = header.dataset.type;
		const data = foundry.utils.deepClone(header.dataset);
		const typeLabel = (type ?? "item").toString();
		const prettyType = typeLabel.charAt(0).toUpperCase() + typeLabel.slice(1);

		const itemData = {
			name: game.i18n.localize(`USR.New${prettyType}`),
			type: type ?? "item",
			system: data,
		};

		delete itemData.system.type;
		return Item.create(itemData, { parent: this.actor });
	}

	/**
	 * Handle clickable rolls.
	 * @param {Event} event The originating click event.
	 * @private
	 */
	async _onRoll(event) {
		event.preventDefault();
		const element = event.currentTarget;

		// Ignore further clicks on the same control until its roll has finished,
		// so a double-click can't roll twice. Other controls stay usable.
		if (this.#rollingElements.has(element)) return;
		this.#rollingElements.add(element);
		try {
			return await this.#roll(element);
		} finally {
			this.#rollingElements.delete(element);
		}
	}

	/**
	 * Controls whose roll is currently in progress.
	 * @type {WeakSet<HTMLElement>}
	 */
	#rollingElements = new WeakSet();

	/**
	 * Perform the roll for a clicked rollable control.
	 * @param {HTMLElement} element
	 */
	async #roll(element) {
		const dataset = element.dataset;

		if (
			dataset.rollType &&
			(dataset.rollType === "item" ||
				dataset.rollType === "attack" ||
				dataset.rollType === "committed" ||
				dataset.rollType === "bypass" ||
				dataset.rollType === "defend")
		) {
			const itemId = element.closest(".item")?.dataset.itemId;
			if (itemId === "unarmed") {
				const unarmedData = this._getUnarmedWeapon();
				const spec = unarmedData.system.specialization;

				if (
					dataset.rollType === "attack" ||
					dataset.rollType === "committed" ||
					dataset.rollType === "bypass"
				) {
					let committedMode = null;
					if (dataset.rollType === "committed") {
						committedMode = await chooseCommittedStrike(this.actor);
						if (!committedMode) return null;
					}

					let flavor = game.i18n.format("USR.SheetUnarmedAttack", {
						name: unarmedData.name,
					});
					let difficultyModifier = 0;

					if (committedMode === "lethality") {
						flavor += ` ${game.i18n.localize("USR.CommittedStrikeLethalityTag")}`;
					} else if (committedMode === "damage") {
						flavor += ` ${game.i18n.localize("USR.CommittedStrikeDamageTag")}`;
					}

					const bypassArmor = dataset.rollType === "bypass";
					if (bypassArmor) {
						const targetActor = game.user.targets.first()?.actor ?? null;
						difficultyModifier += getBypassPenalty(
							unarmedData.system.quickness,
							targetActor,
						);
						flavor += ` ${game.i18n.localize("USR.BypassArmorTag")}`;
					}
					return usrRoll({
						actor: this.actor,
						trait: "melee",
						spec: spec,
						flavor,
						difficulty: 4,
						difficultyModifier,
						bypassArmor,
						committedMode,
						item: unarmedData,
					});
				} else if (dataset.rollType === "defend") {
					const fullDefense = isFullDefense(this.actor);
					const difficulty = getDefenseDifficulty(fullDefense);
					let flavor = `${unarmedData.name} (${game.i18n.localize("USR.Defend")})`;

					if (fullDefense) {
						flavor += ` ${game.i18n.localize("USR.FullDefenseTag")}`;
					}

					return usrRoll({
						actor: this.actor,
						item: unarmedData,
						trait: "melee",
						spec: spec,
						flavor: flavor,
						difficulty: difficulty - 1,
						skipDamage: true,
					});
				}
			}
			const item = this.actor.items.get(itemId);
			if (item) return item.roll({ rollType: dataset.rollType });
		} else if (dataset.rollUsr) {
			let itemId = dataset.itemId;
			if (!itemId) {
				itemId = element.closest(".item")?.dataset.itemId;
			}
			const item = itemId ? this.actor.items.get(itemId) : null;
			const aimRequired = dataset.aimRequired
				? Number.parseInt(dataset.aimRequired, 10)
				: 0;
			await usrRoll({
				actor: this.actor,
				item: item,
				difficulty: Number.parseInt(dataset.rollUsr, 10),
				trait: dataset.trait ?? "",
				spec: dataset.spec ?? "",
				aimRequired: Number.isFinite(aimRequired) ? aimRequired : 0,
				// data-label can contain an item name and the flavor is rendered as HTML.
				flavor: foundry.utils.escapeHTML(dataset.label ?? ""),
			});
			return true;
		} else if (dataset.roll && Roll.validate(dataset.roll)) {
			const label = dataset.label ? foundry.utils.escapeHTML(dataset.label) : "";
			const roll = new Roll(dataset.roll, this.actor.getRollData());
			await roll.toMessage(
				{
					speaker: ChatMessage.getSpeaker({ actor: this.actor }),
					flavor: label,
				},
				messageModeOptions(),
			);
			return roll;
		}
	}
}
