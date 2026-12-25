/**
 * Mots des liens de quizz : la graine du tirage s'écrit « nom-adjectif » (renard-malicieux).
 *
 * Les listes sont figées : un mot retiré ou déplacé changerait les questions des liens déjà
 * partagés. On peut seulement en ajouter une nouvelle version (voir quiz.ts).
 * Minuscules sans accent ni trait d'union ; noms et adjectifs au masculin, pour qu'ils s'accordent.
 */
export const NOMS = [
	'renard', 'castor', 'heron', 'hibou', 'lynx', 'loup', 'ours', 'cerf',
	'blaireau', 'ecureuil', 'herisson', 'faucon', 'aigle', 'phoque', 'dauphin', 'macareux',
	'flamant', 'chamois', 'bouquetin', 'mouflon', 'sanglier', 'lievre', 'lapin', 'canard',
	'cygne', 'goeland', 'pelican', 'perroquet', 'colibri', 'lezard', 'crabe', 'homard',
	'saumon', 'brochet', 'papillon', 'scarabee', 'grillon', 'volcan', 'glacier', 'rocher',
	'galet', 'phare', 'moulin', 'chateau', 'clocher', 'village', 'sentier', 'jardin',
	'verger', 'vignoble', 'marais', 'lagon', 'recif', 'rivage', 'port', 'fleuve',
	'torrent', 'ruisseau', 'sommet', 'plateau', 'vallon', 'bocage', 'maquis', 'mistral'
];

export const ADJECTIFS = [
	'malicieux', 'joyeux', 'curieux', 'courageux', 'discret', 'rapide', 'agile', 'tranquille',
	'paisible', 'sauvage', 'fier', 'brave', 'malin', 'gourmand', 'reveur', 'bavard',
	'timide', 'vaillant', 'intrepide', 'fidele', 'sage', 'solide', 'robuste', 'leger',
	'vif', 'alerte', 'patient', 'tenace', 'habile', 'espiegle', 'farceur', 'coquin',
	'radieux', 'lumineux', 'brillant', 'dore', 'argente', 'azur', 'turquoise', 'vermeil',
	'ensoleille', 'brumeux', 'givre', 'venteux', 'orageux', 'printanier', 'estival', 'hivernal',
	'matinal', 'nocturne', 'lointain', 'secret', 'mysterieux', 'legendaire', 'celebre', 'antique',
	'eternel', 'geant', 'minuscule', 'immense', 'majestueux', 'superbe', 'magnifique', 'charmant'
];
