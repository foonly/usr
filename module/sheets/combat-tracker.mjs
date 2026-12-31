import {
	getAimState,
	getCombatantPosition,
	getReloadState,
	MAX_POSITION,
	performFullDefense,
	performRegainPosition,
	performTacticalSprint,
} from "../helpers/combat.mjs";

/**
 * Extend the base CombatTracker for USR single-phase, Position-driven combat.
 * @extends {foundry.applications.sidebar.tabs.CombatTracker}
 */
export class usrCombatTracker
	extends foundry.applications.sidebar.tabs.CombatTracker
{
	/** @inheritdoc */
	static DEFAULT_OPTIONS = {
		actions: {
			toggleActed: usrCombatTracker.#onToggleActed,
			toggleMainAction: usrCombatTracker.#onToggleMainAction,
			startTurn: usrCombatTracker.#onStartTurn,
			increasePosition: usrCombatTracker.#onIncreasePosition,
			decreasePosition: usrCombatTracker.#onDecreasePosition,
			regainPosition: usrCombatTracker.#onRegainPosition,
			fullDefense: usrCombatTracker.#onFullDefense,
			tacticalSprint: usrCombatTracker.#onTacticalSprint,
		},
	};

	/** @inheritdoc */
	static PARTS = {
		header: {
			template: "systems/usr/templates/combat/header.hbs",
		},
		tracker: {
			template: "systems/usr/templates/combat/tracker.hbs",
			scrollable: [".plain"],
		},
		footer: {
			template: "systems/usr/templates/combat/footer.hbs",
		},
	};

	/** @inheritdoc */
	async _preparePartContext(partId, context, options) {
		await super._preparePartContext(partId, context, options);
		const combat = this.viewed;
		if (!combat) return context;

		if (partId === "tracker") {
			for (const t of context.turns || []) {
				const combatant = combat.combatants.get(t.id);
				if (!combatant) continue;

				const position = getCombatantPosition(combatant);
				const aim = getAimState(combatant);
				const reload = getReloadState(combatant);
				let reloadRequired = 0;
				let reloadWeaponName = "";
				if (reload.itemId && reload.progress > 0 && combatant.actor) {
					const weapon = combatant.actor.items.get(reload.itemId);
					if (weapon) {
						reloadRequired = weapon.system.reload ?? 1;
						reloadWeaponName = weapon.name;
					}
				}

				t.usrPosition = position;
				t.usrPositionDots = Array.from(
					{ length: MAX_POSITION },
					(_, i) => i < position,
				);
				t.usrActed = combatant.getFlag("usr", "acted") === true;
				t.usrMainActionUsed =
					combatant.getFlag("usr", "mainActionUsed") === true;
				t.usrFullDefense = combatant.getFlag("usr", "fullDefense") === true;
				t.usrAim = aim;
				t.usrHasAim = aim.successes > 0;
				t.usrReload =
					reloadRequired > 0
						? {
								progress: reload.progress,
								required: reloadRequired,
								weaponName: reloadWeaponName,
							}
						: null;
				t.usrHasDetails =
					t.usrFullDefense || t.usrHasAim || Boolean(t.usrReload);
				t.usrHasInitiative =
					combatant.initiative !== null && combatant.initiative !== undefined;
			}
		}

		return context;
	}

	/**
	 * Handle toggling the acted (turn finished) status for a combatant.
	 */
	static async #onToggleActed(event, target) {
		if (!game.user.isGM) return;
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant) return;
		const current = combatant.getFlag("usr", "acted") === true;
		await combatant.setFlag("usr", "acted", !current);
	}

	/**
	 * Handle toggling whether the combatant's Main Action has been used this round.
	 */
	static async #onToggleMainAction(event, target) {
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant || (!combatant.isOwner && !game.user.isGM)) return;
		const current = combatant.getFlag("usr", "mainActionUsed") === true;
		await combatant.setFlag("usr", "mainActionUsed", !current);
	}

	/**
	 * Handle starting the turn for a combatant.
	 * @param {PointerEvent} event
	 * @param {HTMLElement} target
	 */
	static async #onStartTurn(event, target) {
		if (!game.user.isGM) return;
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combat = this.viewed;
		if (!combat) return;

		const turnIndex = combat.turns.findIndex((t) => t.id === combatantId);
		if (turnIndex === -1) return;

		await combat.update({ turn: turnIndex });
	}

	/**
	 * Handle increasing position for a combatant.
	 * @param {PointerEvent} event
	 * @param {HTMLElement} target
	 */
	static async #onIncreasePosition(event, target) {
		if (!game.user.isGM) return;
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant) return;
		const current = getCombatantPosition(combatant);
		if (current < MAX_POSITION) {
			await combatant.setFlag("usr", "position", current + 1);
		}
	}

	/**
	 * Handle decreasing position for a combatant.
	 * @param {PointerEvent} event
	 * @param {HTMLElement} target
	 */
	static async #onDecreasePosition(event, target) {
		if (!game.user.isGM) return;
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant) return;
		const current = getCombatantPosition(combatant);
		if (current > 0) {
			await combatant.setFlag("usr", "position", current - 1);
		}
	}

	/**
	 * Handle the Regain Position (+3) main action.
	 */
	static async #onRegainPosition(event, target) {
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant || (!combatant.isOwner && !game.user.isGM)) return;
		await performRegainPosition(combatant);
	}

	/**
	 * Handle toggling/activating Full Defense for the round.
	 */
	static async #onFullDefense(event, target) {
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant || (!combatant.isOwner && !game.user.isGM)) return;
		await performFullDefense(combatant);
	}

	/**
	 * Handle the Tactical Sprint (1 Position) action.
	 */
	static async #onTacticalSprint(event, target) {
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant || (!combatant.isOwner && !game.user.isGM)) return;
		await performTacticalSprint(combatant);
	}
}
