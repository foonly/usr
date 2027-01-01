import { usr } from "../helpers/config.mjs";
import {
	openBattleHazardDialog,
	openUnitClashDialog,
	rollUnitCombat,
	rollUnitMorale,
	unitManeuver,
	unitRegroup,
} from "../helpers/mass-combat.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheet } = foundry.applications.sheets;

/**
 * Compact tactical sheet for Mass Combat Units.
 */
export class usrUnitSheet extends HandlebarsApplicationMixin(ActorSheet) {
	static DEFAULT_OPTIONS = {
		classes: ["usr", "sheet", "actor", "unit"],
		position: {
			width: 680,
			height: 780,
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
			template: "systems/usr/templates/actor/actor-unit-sheet.hbs",
			root: true,
			scrollable: [".unit-sheet-body"],
		},
	};

	get title() {
		return this.actor.name || super.title;
	}

	/** @override */
	async _prepareContext(options) {
		const context = await super._prepareContext(options);
		const actorData = this.actor.toObject(false);
		actorData.system.damage = this.actor.system.damage;
		actorData.system.strength = this.actor.system.strength;
		actorData.system.condition = this.actor.system.condition;
		actorData.system.scaleLabel = this.actor.system.scaleLabel;
		actorData.system.tagList = this.actor.system.tagList;
		actorData.system.broken = this.actor.system.broken;

		const cohesionVal = actorData.system.cohesion?.value ?? 4;
		const cohesionDots = Array.from({ length: 5 }, (_, i) => ({
			index: i + 1,
			filled: i < cohesionVal,
		}));

		const scaleOptions = usr.unitScaleLabels.reduce((acc, labelKey, idx) => {
			acc[idx] = game.i18n.localize(labelKey);
			return acc;
		}, {});

		const weapons = this.actor.items
			.filter((i) => i.type === "melee" || i.type === "ranged")
			.map((i) => {
				const obj = i.toObject(false);
				obj.isMelee = i.type === "melee";
				obj.summary =
					i.type === "melee"
						? `${i.system.damage} (${game.i18n.localize(
								`USR.Lethality${i.system.lethality.charAt(0).toUpperCase() + i.system.lethality.slice(1)}`,
							)})`
						: `${i.system.damage} (Pen ${i.system.penetration})`;
				return obj;
			});

		const enrichedNotes =
			await foundry.applications.ux.TextEditor.implementation.enrichHTML(
				actorData.system.notes ?? "",
				{
					relativeTo: this.actor,
					secrets: this.actor.isOwner,
				},
			);

		Object.assign(context, {
			actor: actorData,
			system: actorData.system,
			config: usr,
			owner: this.actor.isOwner,
			documentUUID: this.actor.uuid,
			cohesionDots,
			scaleOptions,
			weapons,
			enrichedNotes,
		});

		return context;
	}

	/** @override */
	async _onRender(context, options) {
		await super._onRender(context, options);

		this.element.classList.add("unit");
		this.window.content?.classList.add("flexcol", "unit");

		const html = this.form ?? this.element;
		const on = (selector, handler) => {
			for (const element of html.querySelectorAll(selector)) {
				element.addEventListener("click", handler);
			}
		};

		on(".item-edit", (event) => {
			event.preventDefault();
			const item = this.actor.items.get(event.currentTarget.dataset.itemId);
			item?.sheet.render({ force: true });
		});

		if (!this.isEditable) return;

		on(".unit-roll-combat", async (event) => {
			event.preventDefault();
			await rollUnitCombat(this.actor);
		});

		on(".unit-roll-morale", async (event) => {
			event.preventDefault();
			await rollUnitMorale(this.actor);
		});

		on(".unit-clash-btn", async (event) => {
			event.preventDefault();
			await openUnitClashDialog(this.actor);
		});

		on(".unit-hazard-btn", async (event) => {
			event.preventDefault();
			const itemId = event.currentTarget.dataset.itemId;
			const weapon = itemId ? this.actor.items.get(itemId) : null;
			await openBattleHazardDialog(this.actor, weapon);
		});

		on(".unit-regroup-btn", async (event) => {
			event.preventDefault();
			await unitRegroup(this.actor);
		});

		on(".unit-maneuver-btn", async (event) => {
			event.preventDefault();
			await unitManeuver(this.actor);
		});

		on(".unit-cohesion-dec", async (event) => {
			event.preventDefault();
			const cur = this.actor.system.cohesion?.value ?? 4;
			if (cur > 0) await this.actor.update({ "system.cohesion.value": cur - 1 });
		});

		on(".unit-cohesion-inc", async (event) => {
			event.preventDefault();
			const cur = this.actor.system.cohesion?.value ?? 4;
			if (cur < 5) await this.actor.update({ "system.cohesion.value": cur + 1 });
		});

		on(".unit-cohesion-dot", async (event) => {
			event.preventDefault();
			const idx = Number.parseInt(event.currentTarget.dataset.index, 10);
			if (!Number.isFinite(idx)) return;
			const cur = this.actor.system.cohesion?.value ?? 4;
			const next = idx === cur ? idx - 1 : idx;
			await this.actor.update({ "system.cohesion.value": Math.clamp(next, 0, 5) });
		});

		on(".unit-strength-box", async (event) => {
			event.preventDefault();
			const idx = Number.parseInt(event.currentTarget.dataset.index, 10);
			if (!Number.isFinite(idx)) return;
			const cur = this.actor.system.casualties ?? 0;
			const next = idx === cur ? idx - 1 : idx;
			const updates = { "system.casualties": Math.clamp(next, 0, 6) };
			if (next >= 6) {
				updates["system.routed"] = true;
				updates["system.wavering"] = true;
			}
			await this.actor.update(updates);
		});

		on(".item-create", async (event) => {
			event.preventDefault();
			const type = event.currentTarget.dataset.type || "melee";
			const pretty = type.charAt(0).toUpperCase() + type.slice(1);
			await Item.create(
				{
					name: game.i18n.localize(`USR.New${pretty}`),
					type,
				},
				{ parent: this.actor },
			);
		});

		on(".item-delete", async (event) => {
			event.preventDefault();
			const item = this.actor.items.get(event.currentTarget.dataset.itemId);
			await item?.deleteDialog();
		});
	}
}
