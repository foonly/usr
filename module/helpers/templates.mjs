/**
 * Define a set of template paths to pre-load
 * Pre-loaded templates are compiled and cached for fast access when rendering
 * @return {Promise}
 */
export const preloadHandlebarsTemplates = async function () {
	return foundry.applications.handlebars.loadTemplates([
		// Actor partials.
		"systems/usr/templates/actor/parts/actor-biography.hbs",
		"systems/usr/templates/actor/parts/actor-combat.hbs",
		"systems/usr/templates/actor/parts/actor-traits.hbs",
		"systems/usr/templates/actor/parts/actor-trait.hbs",
		"systems/usr/templates/actor/parts/actor-knowledge.hbs",
		"systems/usr/templates/actor/parts/actor-items.hbs",

		// Helper partials
		"systems/usr/templates/helpers/roll.hbs",
		"systems/usr/templates/helpers/damage-roll.hbs",
		"systems/usr/templates/helpers/burst-damage-roll.hbs",
		"systems/usr/templates/helpers/trauma-roll.hbs",

		// Mass combat templates
		"systems/usr/templates/chat/unit-clash.hbs",
		"systems/usr/templates/chat/battle-hazard.hbs",
	]);
};
