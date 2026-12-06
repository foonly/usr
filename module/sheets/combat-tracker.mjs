/**
 * Extend the base CombatTracker to provide USR-specific functionality.
 * @extends {foundry.applications.sidebar.tabs.CombatTracker}
 */
export class usrCombatTracker
	extends foundry.applications.sidebar.tabs.CombatTracker
{
	/** @inheritdoc */
	static DEFAULT_OPTIONS = {
		actions: {
			selectAction: usrCombatTracker.#onSelectAction,
			toggleActed: usrCombatTracker.#onToggleActed,
			nextPhase: usrCombatTracker.#onNextPhase,
			previousPhase: usrCombatTracker.#onPreviousPhase,
			startTurn: usrCombatTracker.#onStartTurn,
			increasePosition: usrCombatTracker.#onIncreasePosition,
			decreasePosition: usrCombatTracker.#onDecreasePosition,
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

		const phase = combat.getFlag("usr", "phase") || 1;
		context.phase = phase;
		const phaseNames = {
			1: "USR.PhaseDefineActions",
			2: "USR.PhaseResolveInitiative",
			3: "USR.PhaseResolveCombat",
		};
		context.phaseName = game.i18n.localize(phaseNames[phase]);

		// Hide active turn indicator if not in Phase 3
		if (phase !== 3) {
			for (const turn of context.turns || []) {
				turn.active = false;
				// The template styles the row from css, which core already built.
				turn.css = (turn.css ?? "")
					.split(" ")
					.filter((c) => c && c !== "active")
					.join(" ");
			}
		}

		if (partId === "tracker") {
			for (const t of context.turns || []) {
				const combatant = combat.combatants.get(t.id);
				if (!combatant) continue;

				const action = combatant.getFlag("usr", "action") || {};
				const position = combatant.getFlag("usr", "position") ?? 4;
				let targetName = "";
				if (action.targetId) {
					if (action.targetId.startsWith("custom:")) {
						targetName = action.targetId.replace("custom:", "");
					} else {
						const target = combat.combatants.get(action.targetId);
						targetName =
							target?.name || game.i18n.localize("USR.TrackerUnknownTarget");
					}
				}

				t.usrAction = action;
				// Display labels for the stored stance and status ids
				const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
				t.usrStanceLabel = action.stance
					? game.i18n.localize(`USR.Stance${cap(action.stance)}`)
					: "";
				t.usrStatusLabel = action.status
					? game.i18n.localize(`USR.TrackerStatus${cap(action.status)}`)
					: "";
				t.usrPosition = position;
				t.usrPositionDots = Array.from({ length: 5 }, (_, i) => i < position);
				t.usrTargetName = targetName;
				t.hasUsrAction = !!action.stance;
			}
		}

		return context;
	}

	/** @inheritdoc */
	async _onRender(context, options) {
		await super._onRender(context, options);
		if (!this.viewed) return;
		this.element.querySelectorAll(".combatant").forEach((li) => {
			const combatantId = li.dataset.combatantId;
			const combatant = this.viewed.combatants.get(combatantId);
			if (!combatant) return;
			const action = combatant.getFlag("usr", "action");
			if (action?.stance) {
				li.classList.add("ready");
			}
		});
	}

	/**
	 * Handle selecting an action for a combatant.
	 * @param {PointerEvent} event
	 * @param {HTMLElement} target
	 */
	static async #onSelectAction(event, target) {
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant) return;

		// Clone the stored flag so adding transient template properties never mutates it
		const action = foundry.utils.deepClone(
			combatant.getFlag("usr", "action") || {
				stance: "neutral",
				type: "melee",
				targetId: "",
				movement: "none",
				description: "",
			},
		);

		// Prepare target options (all other combatants)
		const targets = this.viewed.combatants
			.filter((c) => c.id !== combatantId)
			.map((c) => ({ id: c.id, name: c.name }));

		const isCustomTarget = action.targetId?.startsWith("custom:");
		if (isCustomTarget) {
			action.customTargetName = action.targetId.replace("custom:", "");
		}

		const currentPosition = combatant.getFlag("usr", "position") ?? 4;

		const content = await foundry.applications.handlebars.renderTemplate(
			"systems/usr/templates/combat/action-selection.hbs",
			{
				action,
				targets,
				isCustomTarget,
				currentPosition,
				stances: {
					aggressive: game.i18n.localize("USR.StanceAggressive"),
					neutral: game.i18n.localize("USR.StanceNeutral"),
					defensive: game.i18n.localize("USR.StanceDefensive"),
				},
				types: {
					melee: game.i18n.localize("USR.TraitMelee"),
					ranged: game.i18n.localize("USR.TraitRanged"),
				},
				movements: {
					none: game.i18n.localize("USR.None"),
					slow: game.i18n.localize("USR.MovementSlow"),
					fast: game.i18n.localize("USR.MovementFast"),
				},
			},
		);

		const { DialogV2 } = foundry.applications.api;
		const dialog = new DialogV2({
			window: {
				title: game.i18n.format("USR.TrackerSelectActionTitle", {
					name: combatant.name,
				}),
			},
			position: {
				width: 450,
			},
			classes: ["usr", "usr-action-selection-dialog"],
			content,
			buttons: [
				{
					action: "save",
					label: "USR.TrackerSaveAction",
					default: true,
					callback: async (event, button, dialog) => {
						const formData = new foundry.applications.ux.FormDataExtended(
							dialog.element.querySelector("form"),
						).object;

						if (!formData.stance) {
							ui.notifications.warn(
								game.i18n.localize("USR.NotifySelectStance"),
							);
							return false;
						}

						if (formData.targetType === "custom") {
							formData.targetId = `custom:${formData.customTarget}`;
						}
						delete formData.targetType;
						delete formData.customTarget;

						// Stance-based validation
						if (formData.stance === "defensive") {
							formData.targetId = "";
						}
						if (formData.stance === "neutral" && formData.movement === "fast") {
							formData.movement = "slow";
						}

						if (formData.boostType === "initiative") {
							formData.boostAmount =
								Number.parseInt(formData.boostAmount, 10) || 0;
						} else {
							delete formData.boostAmount;
						}

						await combatant.setFlag("usr", "action", {
							...formData,
							revealed: false,
							acted: false,
							status: null,
						});
					},
				},
			],
		});

		dialog.render({ force: true }).then(() => {
			const html = dialog.element;
			const stanceRadios = html.querySelectorAll('input[name="stance"]');
			const movementRadios = html.querySelectorAll('input[name="movement"]');
			const typeSelector = html.querySelector('select[name="targetType"]');
			const targetGroup = html.querySelector(".target-group");
			const combatantSelector = html.querySelector(".target-id-selector");
			const customInput = html.querySelector(".custom-target-input");
			const fastRadio = html.querySelector(
				'input[name="movement"][value="fast"]',
			);
			const boostRadios = html.querySelectorAll('input[name="boostType"]');
			const boostAmountContainer = html.querySelector(
				".boost-amount-container",
			);

			const updateForm = () => {
				const stance = html.querySelector(
					'input[name="stance"]:checked',
				)?.value;
				const targetType = typeSelector.value;
				const boostType = html.querySelector(
					'input[name="boostType"]:checked',
				)?.value;

				// Handle Target Visibility
				if (stance === "defensive") {
					targetGroup.style.display = "none";
				} else {
					targetGroup.style.display = "flex";
				}

				// Handle Boost Amount Visibility
				if (boostType === "initiative") {
					boostAmountContainer.style.display = "block";
				} else {
					boostAmountContainer.style.display = "none";
				}

				// Handle Target Type Toggling
				if (targetType === "custom") {
					combatantSelector.style.display = "none";
					customInput.style.display = "block";
				} else {
					combatantSelector.style.display = "block";
					customInput.style.display = "none";
				}

				// Handle Fast Movement Availability
				if (stance === "neutral") {
					if (fastRadio.checked) {
						html.querySelector('input[name="movement"][value="slow"]').checked =
							true;
					}
					fastRadio.disabled = true;
					fastRadio.closest(".radio-label").classList.add("disabled");
				} else {
					fastRadio.disabled = false;
					fastRadio.closest(".radio-label").classList.remove("disabled");
				}
			};

			stanceRadios.forEach((r) => r.addEventListener("change", updateForm));
			movementRadios.forEach((r) => r.addEventListener("change", updateForm));
			boostRadios.forEach((r) => r.addEventListener("change", updateForm));
			typeSelector.addEventListener("change", updateForm);
			updateForm(); // Initial call
		});
	}

	/**
	 * Handle toggling the acted status for a combatant.
	 */
	static async #onToggleActed(event, target) {
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant) return;
		const current = combatant.getFlag("usr", "action.acted") || false;
		await combatant.setFlag("usr", "action.acted", !current);
	}

	/**
	 * Handle starting the turn for a combatant.
	 * @param {PointerEvent} event
	 * @param {HTMLElement} target
	 */
	static async #onStartTurn(event, target) {
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combat = this.viewed;
		if (!combat) return;

		const turnIndex = combat.turns.findIndex((t) => t.id === combatantId);
		if (turnIndex === -1) return;

		await combat.update({ turn: turnIndex });
	}

	/**
	 * Handle moving to the next phase or turn.
	 */
	static async #onNextPhase(event, target) {
		const combat = this.viewed;
		if (!combat) return;

		let currentPhase = combat.getFlag("usr", "phase");
		if (currentPhase === undefined) currentPhase = 1;

		if (currentPhase === 3) {
			if (combat.turn === null) {
				await combat.update({ turn: 0 });
			} else {
				await combat.nextTurn();
			}
			return;
		}

		await combat.nextPhase();
	}

	/**
	 * Handle moving to the previous phase or turn.
	 */
	static async #onPreviousPhase(event, target) {
		const combat = this.viewed;
		if (!combat) return;

		let currentPhase = combat.getFlag("usr", "phase");
		if (currentPhase === undefined) currentPhase = 1;

		if (currentPhase === 3) {
			if (combat.turn === 0 || combat.turn === null) {
				await combat.update({ "flags.usr.phase": 2, turn: null });
			} else {
				await combat.previousTurn();
			}
			return;
		}

		await combat.previousPhase();
	}

	/**
	 * Handle increasing position for a combatant.
	 * @param {PointerEvent} event
	 * @param {HTMLElement} target
	 */
	static async #onIncreasePosition(event, target) {
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant) return;
		const current = combatant.getFlag("usr", "position") ?? 4;
		if (current < 5) {
			await combatant.setFlag("usr", "position", current + 1);
		}
	}

	/**
	 * Handle decreasing position for a combatant.
	 * @param {PointerEvent} event
	 * @param {HTMLElement} target
	 */
	static async #onDecreasePosition(event, target) {
		const combatantId = target.closest(".combatant").dataset.combatantId;
		const combatant = this.viewed.combatants.get(combatantId);
		if (!combatant) return;
		const current = combatant.getFlag("usr", "position") ?? 4;
		if (current > 0) {
			await combatant.setFlag("usr", "position", current - 1);
		}
	}
}
