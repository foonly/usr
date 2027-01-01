export const usr = {};

usr.damageModifier = [
	0, // 0
	0, // 1
	0, // 2
	-1, // 3
	-1, // 4
	-2, // 5
	-2, // 6
	-3, // 7
	-3, // 8
	-4, // 9
	-4, // 10
	-10, // 11
	-10, // 12
];

usr.wounds = {
	x: { label: "USR.LethalityStun", hp: 0 },
	l: { label: "USR.LethalityLight", hp: 3 },
	m: { label: "USR.LethalityModerate", hp: 7 },
	s: { label: "USR.LethalitySerious", hp: 12 },
	d: { label: "USR.LethalityDeadly", hp: 16 },
};

// Skill levels for languages and knowledge, indexed by the stored level.
const skillLevels = ["USR.None", "USR.LevelBasic", "USR.LevelGood", "USR.LevelAdvanced"];

usr.speak = skillLevels;

usr.write = skillLevels;

usr.knowledge = skillLevels;

usr.lethalityTypes = {
	stun: "USR.LethalityStun",
	light: "USR.LethalityLight",
	moderate: "USR.LethalityModerate",
	serious: "USR.LethalitySerious",
	deadly: "USR.LethalityDeadly",
};

usr.lethalityWeights = {
	x: 1,
	l: 2,
	m: 3,
	s: 4,
	d: 5,
};

usr.deflectDice = {
	none: "USR.None",
	d2: "d2",
	d4: "d4",
	d6: "d6",
	d8: "d8",
};

usr.deflectDieWeights = {
	none: 0,
	d2: 1,
	d4: 2,
	d6: 3,
	d8: 4,
};

usr.deflectDieMaxValues = {
	none: 0,
	d2: 2,
	d4: 4,
	d6: 6,
	d8: 8,
};

usr.specializations = {
	mobility: {
		stealth: "USR.SpecStealth",
		running: "USR.SpecRunning",
		climbing: "USR.SpecClimbing",
		swimming: "USR.SpecSwimming",
		acrobatics: "USR.SpecAcrobatics",
		jumping: "USR.SpecJumping",
	},
	melee: {
		unarmed: "USR.SpecUnarmed",
		axes: "USR.SpecAxes",
		swords: "USR.SpecSwords",
		knives: "USR.SpecKnives",
		clubs: "USR.SpecClubs",
		bayonets: "USR.SpecBayonets",
		whips: "USR.SpecWhips",
	},
	ranged: {
		rifles: "USR.SpecRifles",
		pistols: "USR.SpecPistols",
		shotguns: "USR.SpecShotguns",
		artillery: "USR.SpecArtillery",
		bows: "USR.SpecBows",
		thrown: "USR.SpecThrown",
		muskets: "USR.SpecMuskets",
		crossbows: "USR.SpecCrossbows",
	},
	medicine: {
		firstAid: "USR.SpecFirstAid",
		surgery: "USR.SpecSurgery",
		treatment: "USR.SpecTreatment",
		assessment: "USR.SpecAssessment",
		pharmacology: "USR.SpecPharmacology",
		veterinary: "USR.SpecVeterinary",
		forensics: "USR.SpecForensics",
		psychiatry: "USR.SpecPsychiatry",
	},
	engineering: {
		architecture: "USR.SpecArchitecture",
		fortifications: "USR.SpecFortifications",
		mechanics: "USR.SpecMechanics",
		chemistry: "USR.SpecChemistry",
		steamEngines: "USR.SpecSteamEngines",
		civilEngineering: "USR.SpecCivilEngineering",
		explosives: "USR.SpecExplosives",
		telegraphy: "USR.SpecTelegraphy",
	},
	charisma: {
		entertainment: "USR.SpecEntertainment",
		persuasion: "USR.SpecPersuasion",
		leadership: "USR.SpecLeadership",
		acting: "USR.SpecActing",
		gambling: "USR.SpecGambling",
		rhetoric: "USR.SpecRhetoric",
		intimidation: "USR.SpecIntimidation",
		haggling: "USR.SpecHaggling",
		etiquette: "USR.SpecEtiquette",
		diplomacy: "USR.SpecDiplomacy",
	},
	animals: {
		falconry: "USR.SpecFalconry",
		riding: "USR.SpecRiding",
		dogs: "USR.SpecDogs",
		training: "USR.SpecTraining",
		breaking: "USR.SpecBreaking",
		herding: "USR.SpecHerding",
	},
	subterfuge: {
		lockpicking: "USR.SpecLockpicking",
		pickpocketing: "USR.SpecPickpocketing",
		camouflage: "USR.SpecCamouflage",
		forgery: "USR.SpecForgery",
		disguise: "USR.SpecDisguise",
		safeCracking: "USR.SpecSafeCracking",
		sleightOfHand: "USR.SpecSleightOfHand",
		shadowing: "USR.SpecShadowing",
	},
	craftsmanship: {
		smithing: "USR.SpecSmithing",
		carpentry: "USR.SpecCarpentry",
		cooking: "USR.SpecCooking",
		tailoring: "USR.SpecTailoring",
		leatherworking: "USR.SpecLeatherworking",
		gunsmithing: "USR.SpecGunsmithing",
		printing: "USR.SpecPrinting",
		brewing: "USR.SpecBrewing",
	},
	survival: {
		traps: "USR.SpecTraps",
		tracking: "USR.SpecTracking",
		herbology: "USR.SpecHerbology",
		hunting: "USR.SpecHunting",
		fishing: "USR.SpecFishing",
		foraging: "USR.SpecForaging",
		scouting: "USR.SpecScouting",
		weatherSense: "USR.SpecWeatherSense",
	},
	naval: {
		navigation: "USR.SpecNavigation",
		sailing: "USR.SpecSailing",
		gunnery: "USR.SpecGunnery",
		piloting: "USR.SpecPiloting",
		rigging: "USR.SpecRigging",
		whaling: "USR.SpecWhaling",
	},
};

usr.bleedingLevels = {
	none: "USR.BleedingNone",
	low: "USR.BleedingLow",
	medium: "USR.BleedingMedium",
	high: "USR.BleedingHigh",
};

usr.traitMax = 7;
usr.specMax = 3;
usr.weightUnit = "lbs";
usr.weightFactor = 1;
usr.traits = {
	core: [
		"fortitude",
		"intelligence",
		"initiative",
		"willpower",
		"awareness",
		"mobility",
		"melee",
		"ranged",
	],
	skills: [
		"medicine",
		"engineering",
		"charisma",
		"survival",
		"subterfuge",
		"animals",
		"craftsmanship",
		"naval",
	],
};

usr.knowledgeCategories = {
	history: "USR.KnowHistory",
	folklore: "USR.KnowFolklore",
	law: "USR.KnowLaw",
	literature: "USR.KnowLiterature",
	science: "USR.KnowScience",
	religion: "USR.KnowReligion",
	politics: "USR.KnowPolitics",
};

usr.contactLevels = [
	"USR.ContactLevel0",
	"USR.ContactLevel1",
	"USR.ContactLevel2",
	"USR.ContactLevel3",
];

usr.contactTypes = {
	individual: "USR.ContactTypeIndividual",
	group: "USR.ContactTypeGroup",
};

usr.rangeTables = {
	normal: [
		[2, 3, 6, 11, 15], // Acc 0
		[2, 5, 15, 20, 30], // Acc 1
		[3, 7, 20, 33, 55], // Acc 2
		[4, 10, 25, 45, 80], // Acc 3
		[4, 13, 35, 60, 110], // Acc 4
		[4, 15, 45, 75, 130], // Acc 5
		[4, 15, 45, 75, 130], // Acc 6 (Same as 5)
		[4, 15, 45, 75, 130], // Acc 7 (Same as 5)
	],
	aimed: [
		[4, 8, 15, 25], // Acc 0
		[12, 20, 35, 50], // Acc 1
		[25, 40, 60, 100], // Acc 2
		[50, 90, 140, 180], // Acc 3
		[60, 100, 190, 350], // Acc 4
		[70, 130, 240, 500], // Acc 5
		[80, 150, 300, 700], // Acc 6
		[100, 180, 400, 900], // Acc 7
	],
};

usr.rangeLabels = {
	normal: [
		"USR.RangePB",
		"USR.RangeShort",
		"USR.RangeMedium",
		"USR.RangeLong",
		"USR.RangeVLong",
	],
	aimed: [
		"USR.RangeShort",
		"USR.RangeMedium",
		"USR.RangeLong",
		"USR.RangeVLong",
	],
};

usr.rangeDice = {
	normal: [6, 4, 3, 2, 1],
	aimed: [4, 3, 2, 1],
};

usr.rangeAimRequired = [1, 2, 3, 4];

usr.traumaTable = [
	{ total: 13, label: "USR.TraumaGlancingBlow", bleeding: "none" },
	{ total: 16, label: "USR.TraumaFalteringPain", bleeding: "none" },
	{ total: 18, label: "USR.TraumaFleshWound", bleeding: "low" },
	{ total: 20, label: "USR.TraumaGrizzledScar", bleeding: "medium" },
	{ total: 22, label: "USR.TraumaBluntTrauma", bleeding: "low" },
	{ total: 24, label: "USR.TraumaBoneFracture", bleeding: "low" },
	{ total: 26, label: "USR.TraumaArterialGash", bleeding: "high" },
	{ total: 29, label: "USR.TraumaTraumaticKnockout", bleeding: "medium" },
	{ total: 31, label: "USR.TraumaSevereNerveInjury", bleeding: "low" },
	{ total: 34, label: "USR.TraumaCatastrophicMaiming", bleeding: "high" },
	{ total: 100, label: "USR.TraumaDeathsDoor", bleeding: "high" },
];

usr.traumaSubTable = {
	head: {
		scar: "USR.TraumaHeadScar",
		fracture: "USR.TraumaHeadFracture",
		nerve: "USR.TraumaHeadNerve",
		maim: "USR.TraumaHeadMaim",
	},
	arms: {
		scar: "USR.TraumaArmsScar",
		fracture: "USR.TraumaArmsFracture",
		nerve: "USR.TraumaArmsNerve",
		maim: "USR.TraumaArmsMaim",
	},
	torso: {
		scar: "USR.TraumaTorsoScar",
		fracture: "USR.TraumaTorsoFracture",
		nerve: "USR.TraumaTorsoNerve",
		maim: "USR.TraumaTorsoMaim",
	},
	legs: {
		scar: "USR.TraumaLegsScar",
		fracture: "USR.TraumaLegsFracture",
		nerve: "USR.TraumaLegsNerve",
		maim: "USR.TraumaLegsMaim",
	},
};

usr.hitLocationMelee = [
	{ roll: [2], label: "USR.LocationHeadA", area: "head", diceCost: -3, lethality: 2 },
	{ roll: [3], label: "USR.LocationHeadB", area: "head", diceCost: -3, lethality: 1 },
	{ roll: [4], label: "USR.LocationArmsB", area: "arms", diceCost: -2, lethality: -2 },
	{ roll: [5, 6, 7], label: "USR.LocationArmsA", area: "arms", diceCost: -2, lethality: -1 },
	{ roll: [8, 9, 10, 11, 12], label: "USR.LocationTorsoA", area: "torso", diceCost: -1, lethality: 1 },
	{ roll: [13, 14], label: "USR.LocationTorsoB", area: "torso", diceCost: -1, lethality: 0 },
	{ roll: [15, 16, 17, 18], label: "USR.LocationLegsB", area: "legs", diceCost: -2, lethality: -1 },
	{ roll: [19, 20], label: "USR.LocationLegsA", area: "legs", diceCost: -2, lethality: 0 },
];

usr.hitLocationRanged = [
	{ roll: [2], label: "USR.LocationHeadA", area: "head", lethality: "d" },
	{ roll: [3], label: "USR.LocationHeadB", area: "head", lethality: "s" },
	{ roll: [4, 5, 6], label: "USR.LocationArmsA", area: "arms", lethality: "m" },
	{ roll: [7], label: "USR.LocationArmsB", area: "arms", lethality: "l" },
	{ roll: [8], label: "USR.LocationTorsoA", area: "torso", lethality: "d" },
	{ roll: [9, 10, 11, 12], label: "USR.LocationTorsoB", area: "torso", lethality: "s" },
	{ roll: [13, 14], label: "USR.LocationTorsoC", area: "torso", lethality: "m" },
	{ roll: [15, 16, 17, 18], label: "USR.LocationLegsB", area: "legs", lethality: "m" },
	{ roll: [19, 20], label: "USR.LocationLegsA", area: "legs", lethality: "s" },
];

usr.unitScaleLabels = [
	"USR.UnitScale0",
	"USR.UnitScale1",
	"USR.UnitScale2",
	"USR.UnitScale3",
	"USR.UnitScale4",
];

usr.unitStrengthModifier = [0, 0, -1, -2, -3, -4, -10];

usr.unitStrengthConditions = [
	"USR.UnitCondSteady",
	"USR.UnitCondSteady",
	"USR.UnitCondBloodied",
	"USR.UnitCondBattered",
	"USR.UnitCondDepleted",
	"USR.UnitCondShattered",
	"USR.UnitCondBroken",
];

usr.unitHazardThreat = {
	win: { front: 1, exposed: 0, rear: 0 },
	tie: { front: 2, exposed: 1, rear: 0 },
	loss: { front: 3, exposed: 2, rear: 0 },
	rout: { front: 4, exposed: 3, rear: 2 },
};
