/**
 * Table de référence des 107 territoires : ce qui s'apprend dans l'app
 * (numéro, nom, chef-lieu) est tenu à la main ici. Wikidata et Wikipédia
 * ne fournissent que le reste (population, gentilé, voisins, résumé, photo),
 * et servent à contrôler cette table.
 */
export type Base = {
	code: string;
	nom: string;
	chefLieu: string;
	region: string;
	/** Titre de l'article Wikipédia quand le territoire ne se retrouve pas par son code INSEE */
	titre?: string;
	/** Autres saisies acceptées pour le chef-lieu (ancien nom, usage courant) */
	alias?: string[];
};

const HEXAGONE: Record<string, string> = {
	ARA: '01 03 07 15 26 38 42 43 63 69 73 74',
	BFC: '21 25 39 58 70 71 89 90',
	BRE: '22 29 35 56',
	CVL: '18 28 36 37 41 45',
	COR: '2A 2B',
	GES: '08 10 51 52 54 55 57 67 68 88',
	HDF: '02 59 60 62 80',
	IDF: '75 77 78 91 92 93 94 95',
	NOR: '14 27 50 61 76',
	NAQ: '16 17 19 23 24 33 40 47 64 79 86 87',
	OCC: '09 11 12 30 31 32 34 46 48 65 66 81 82',
	PDL: '44 49 53 72 85',
	PAC: '04 05 06 13 83 84'
};
const D2R: Record<string, string> = {};
for (const [r, cs] of Object.entries(HEXAGONE)) for (const c of cs.split(' ')) D2R[c] = r;

const DEPARTEMENTS = `01:Ain:Bourg-en-Bresse|02:Aisne:Laon|03:Allier:Moulins|04:Alpes-de-Haute-Provence:Digne-les-Bains|05:Hautes-Alpes:Gap|06:Alpes-Maritimes:Nice|07:Ardèche:Privas|08:Ardennes:Charleville-Mézières|09:Ariège:Foix|10:Aube:Troyes|11:Aude:Carcassonne|12:Aveyron:Rodez|13:Bouches-du-Rhône:Marseille|14:Calvados:Caen|15:Cantal:Aurillac|16:Charente:Angoulême|17:Charente-Maritime:La Rochelle|18:Cher:Bourges|19:Corrèze:Tulle|2A:Corse-du-Sud:Ajaccio|2B:Haute-Corse:Bastia|21:Côte-d'Or:Dijon|22:Côtes-d'Armor:Saint-Brieuc|23:Creuse:Guéret|24:Dordogne:Périgueux|25:Doubs:Besançon|26:Drôme:Valence|27:Eure:Évreux|28:Eure-et-Loir:Chartres|29:Finistère:Quimper|30:Gard:Nîmes|31:Haute-Garonne:Toulouse|32:Gers:Auch|33:Gironde:Bordeaux|34:Hérault:Montpellier|35:Ille-et-Vilaine:Rennes|36:Indre:Châteauroux|37:Indre-et-Loire:Tours|38:Isère:Grenoble|39:Jura:Lons-le-Saunier|40:Landes:Mont-de-Marsan|41:Loir-et-Cher:Blois|42:Loire:Saint-Étienne|43:Haute-Loire:Le Puy-en-Velay|44:Loire-Atlantique:Nantes|45:Loiret:Orléans|46:Lot:Cahors|47:Lot-et-Garonne:Agen|48:Lozère:Mende|49:Maine-et-Loire:Angers|50:Manche:Saint-Lô|51:Marne:Châlons-en-Champagne|52:Haute-Marne:Chaumont|53:Mayenne:Laval|54:Meurthe-et-Moselle:Nancy|55:Meuse:Bar-le-Duc|56:Morbihan:Vannes|57:Moselle:Metz|58:Nièvre:Nevers|59:Nord:Lille|60:Oise:Beauvais|61:Orne:Alençon|62:Pas-de-Calais:Arras|63:Puy-de-Dôme:Clermont-Ferrand|64:Pyrénées-Atlantiques:Pau|65:Hautes-Pyrénées:Tarbes|66:Pyrénées-Orientales:Perpignan|67:Bas-Rhin:Strasbourg|68:Haut-Rhin:Colmar|69:Rhône:Lyon|70:Haute-Saône:Vesoul|71:Saône-et-Loire:Mâcon|72:Sarthe:Le Mans|73:Savoie:Chambéry|74:Haute-Savoie:Annecy|75:Paris:Paris|76:Seine-Maritime:Rouen|77:Seine-et-Marne:Melun|78:Yvelines:Versailles|79:Deux-Sèvres:Niort|80:Somme:Amiens|81:Tarn:Albi|82:Tarn-et-Garonne:Montauban|83:Var:Toulon|84:Vaucluse:Avignon|85:Vendée:La Roche-sur-Yon|86:Vienne:Poitiers|87:Haute-Vienne:Limoges|88:Vosges:Épinal|89:Yonne:Auxerre|90:Territoire de Belfort:Belfort|91:Essonne:Évry-Courcouronnes|92:Hauts-de-Seine:Nanterre|93:Seine-Saint-Denis:Bobigny|94:Val-de-Marne:Créteil|95:Val-d'Oise:Pontoise`;

const ALIAS: Record<string, string[]> = {
	'04': ['Digne'],
	'91': ['Évry'],
	'95': ['Cergy', 'Cergy-Pontoise'],
	'986': ['Mata Utu']
};

// Ordre des tuiles des maquettes
const OUTRE_MER: Base[] = [
	{ code: '971', nom: 'Guadeloupe', chefLieu: 'Basse-Terre', region: 'OM', titre: 'Guadeloupe' },
	{ code: '972', nom: 'Martinique', chefLieu: 'Fort-de-France', region: 'OM', titre: 'Martinique' },
	{ code: '973', nom: 'Guyane', chefLieu: 'Cayenne', region: 'OM', titre: 'Guyane' },
	{ code: '974', nom: 'La Réunion', chefLieu: 'Saint-Denis', region: 'OM', titre: 'La Réunion' },
	{ code: '976', nom: 'Mayotte', chefLieu: 'Mamoudzou', region: 'OM', titre: 'Mayotte' },
	{ code: '975', nom: 'Saint-Pierre-et-Miquelon', chefLieu: 'Saint-Pierre', region: 'OM', titre: 'Saint-Pierre-et-Miquelon' },
	{ code: '977', nom: 'Saint-Barthélemy', chefLieu: 'Gustavia', region: 'OM', titre: 'Saint-Barthélemy (Antilles françaises)' },
	{ code: '978', nom: 'Saint-Martin', chefLieu: 'Marigot', region: 'OM', titre: 'Saint-Martin (Antilles françaises)' },
	{ code: '986', nom: 'Wallis-et-Futuna', chefLieu: 'Mata-Utu', region: 'OM', titre: 'Wallis-et-Futuna' },
	{ code: '987', nom: 'Polynésie française', chefLieu: 'Papeete', region: 'OM', titre: 'Polynésie française' },
	{ code: '988', nom: 'Nouvelle-Calédonie', chefLieu: 'Nouméa', region: 'OM', titre: 'Nouvelle-Calédonie' }
];

/** Ces cinq territoires ont un « chef-lieu », pas une préfecture (choix validé dans la spécification). */
export const CHEF_LIEU = new Set(['977', '978', '986', '987', '988']);

export const BASE: Base[] = [
	...DEPARTEMENTS.split('|').map((l) => {
		const [code, nom, chefLieu] = l.split(':');
		return { code, nom, chefLieu, region: D2R[code] } as Base;
	}),
	...OUTRE_MER
].map((b) => (ALIAS[b.code] ? { ...b, alias: ALIAS[b.code] } : b));

/**
 * Gentilés de repli, utilisés quand ni Wikidata ni l'introduction de l'article Wikipédia
 * n'en donnent. Un territoire absent de cette table et des sources n'affiche pas de gentilé.
 */
export const GENTILES: Record<string, string> = Object.fromEntries(
	`01:Aindinois|02:Axonais|04:Bas-Alpins|05:Haut-Alpins|06:Maralpins|07:Ardéchois|08:Ardennais|09:Ariégeois|10:Aubois|11:Audois|12:Aveyronnais|13:Bucco-Rhodaniens|14:Calvadosiens|15:Cantaliens|16:Charentais|17:Charentais-Maritimes|19:Corréziens|21:Côte-d'Oriens|22:Costarmoricains|23:Creusois|25:Doubiens|26:Drômois|27:Eurois|28:Euréliens|29:Finistériens|30:Gardois|31:Haut-Garonnais|32:Gersois|33:Girondins|34:Héraultais|35:Bretilliens|36:Indriens|37:Tourangeaux|38:Isérois|39:Jurassiens|40:Landais|41:Loir-et-Chériens|42:Ligériens|43:Altiligériens|45:Loirétains|46:Lotois|47:Lot-et-Garonnais|48:Lozériens|49:Angevins|50:Manchois|51:Marnais|52:Haut-Marnais|53:Mayennais|54:Meurthe-et-Mosellans|55:Meusiens|56:Morbihannais|57:Mosellans|58:Nivernais|59:Nordistes|60:Oisiens|61:Ornais|62:Pas-de-Calaisiens|63:Puydômois|65:Haut-Pyrénéens|67:Bas-Rhinois|68:Haut-Rhinois|69:Rhodaniens|70:Haut-Saônois|71:Saône-et-Loiriens|72:Sarthois|73:Savoyards|74:Haut-Savoyards|75:Parisiens|76:Seinomarins|77:Seine-et-Marnais|78:Yvelinois|79:Deux-Sévriens|80:Samariens|81:Tarnais|82:Tarn-et-Garonnais|83:Varois|84:Vauclusiens|85:Vendéens|86:Viennois|87:Haut-Viennois|88:Vosgiens|89:Icaunais|90:Terrifortains|91:Essonniens|92:Altoséquanais|93:Séquano-Dionysiens|94:Val-de-Marnais|95:Valdoisiens|971:Guadeloupéens|972:Martiniquais|973:Guyanais|974:Réunionnais|975:Saint-Pierrais et Miquelonnais|976:Mahorais|977:Saint-Barthinois|978:Saint-Martinois|986:Wallisiens et Futuniens|987:Polynésiens|988:Néo-Calédoniens`
		.split('|')
		.map((l) => l.split(':') as [string, string])
);
