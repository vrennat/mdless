// Slug generation with adjective-verb-noun pattern

// D1Database type is available globally via @cloudflare/workers-types

const adjectives = [
	// Personality
	'grumpy', 'sleepy', 'suspicious', 'confused', 'dramatic',
	'sassy', 'chaotic', 'wholesome', 'cursed', 'blessed',
	'moody', 'cheerful', 'sneaky', 'bold', 'timid',
	'fierce', 'gentle', 'witty', 'clumsy', 'graceful',
	'quirky', 'mysterious', 'jolly', 'grouchy', 'peppy',
	'mellow', 'feisty', 'chill', 'hyper', 'lazy',
	// Physical
	'fluffy', 'wobbly', 'sparkly', 'crunchy', 'soggy',
	'thicc', 'smol', 'chonky', 'lanky', 'pointy',
	'fuzzy', 'spiky', 'squishy', 'bouncy', 'wiggly',
	'shiny', 'dusty', 'rusty', 'glossy', 'lumpy',
	'puffy', 'crispy', 'gooey', 'frosty', 'toasty',
	// Emotional
	'anxious', 'zen', 'feral', 'cozy', 'unhinged',
	'blissful', 'melancholy', 'ecstatic', 'serene', 'restless',
	'giddy', 'wistful', 'content', 'frazzled', 'peaceful',
	// Colors & states
	'cosmic', 'electric', 'neon', 'vintage', 'retro',
	'golden', 'silver', 'bronze', 'crystal', 'velvet',
	'midnight', 'sunset', 'rainbow', 'pastel', 'holographic',
	// Misc fun
	'legendary', 'epic', 'mythic', 'ancient', 'futuristic',
	'enchanted', 'haunted', 'magical', 'quantum', 'atomic',
	'turbo', 'mega', 'ultra', 'supreme', 'ultimate',
	'radical', 'stellar', 'groovy', 'funky', 'jazzy'
];

const verbs = [
	// Movement
	'dancing', 'moonwalking', 'yeeting', 'zooming', 'vibing',
	'stumbling', 'prancing', 'waddling', 'rolling', 'bouncing',
	'sliding', 'gliding', 'hopping', 'skipping', 'leaping',
	'tumbling', 'spinning', 'twirling', 'floating', 'diving',
	'surfing', 'skating', 'drifting', 'swooping', 'soaring',
	// Sound
	'yodeling', 'screaming', 'whispering', 'honking', 'beatboxing',
	'humming', 'singing', 'whistling', 'mumbling', 'roaring',
	'squeaking', 'chirping', 'howling', 'crooning', 'rapping',
	// Action
	'judging', 'pondering', 'scheming', 'manifesting', 'procrastinating',
	'plotting', 'dreaming', 'snacking', 'napping', 'lurking',
	'hiding', 'peeking', 'stalking', 'hunting', 'gathering',
	'building', 'crafting', 'cooking', 'baking', 'brewing',
	'hacking', 'coding', 'debugging', 'deploying', 'shipping',
	// Fun
	'dabbing', 'flexing', 'trolling', 'memeing', 'streaming',
	'gaming', 'speedrunning', 'grinding', 'chilling', 'lounging',
	'jamming', 'rocking', 'partying', 'celebrating', 'adventuring'
];

const nouns = [
	// Animals
	'penguin', 'walrus', 'llama', 'capybara', 'axolotl',
	'platypus', 'quokka', 'wombat', 'narwhal', 'raccoon',
	'otter', 'sloth', 'pangolin', 'armadillo', 'koala',
	'panda', 'hedgehog', 'chinchilla', 'ferret', 'meerkat',
	'lemur', 'gecko', 'iguana', 'chameleon', 'octopus',
	'dolphin', 'manatee', 'beluga', 'orca', 'seahorse',
	'pelican', 'flamingo', 'toucan', 'parrot', 'owl',
	'puffin', 'kiwi', 'ostrich', 'peacock', 'corgi',
	// Objects
	'potato', 'cactus', 'toaster', 'sock', 'nugget',
	'waffle', 'pretzel', 'burrito', 'taco', 'dumpling',
	'noodle', 'pickle', 'avocado', 'coconut', 'mango',
	'teapot', 'kettle', 'blanket', 'pillow', 'hammock',
	'ukulele', 'kazoo', 'tambourine', 'bongo', 'harmonica',
	// Creatures
	'goblin', 'wizard', 'gremlin', 'cryptid', 'mothman',
	'dragon', 'unicorn', 'phoenix', 'kraken', 'yeti',
	'sasquatch', 'vampire', 'werewolf', 'zombie', 'ghost',
	'fairy', 'gnome', 'troll', 'ogre', 'sprite',
	// Tech/misc
	'robot', 'cyborg', 'android', 'drone', 'satellite',
	'asteroid', 'comet', 'nebula', 'pulsar', 'quasar',
	'pixel', 'glitch', 'virus', 'bitmap', 'vector'
];

function getRandomElement<T>(arr: T[]): T {
	return arr[Math.floor(Math.random() * arr.length)];
}

export function generateHumanSlug(): string {
	const adj = getRandomElement(adjectives);
	const verb = getRandomElement(verbs);
	const noun = getRandomElement(nouns);
	return `${adj}-${verb}-${noun}`;
}

function generateRandomSlug(length = 8): string {
	const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
	const bytes = new Uint8Array(length);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, b => chars[b % chars.length]).join('');
}

export function generateSlug(): string {
	return generateRandomSlug();
}

export async function generateUniqueSlug(db: D1Database, maxAttempts = 3): Promise<string> {
	for (let i = 0; i < maxAttempts; i++) {
		const slug = generateSlug();
		const existing = await db
			.prepare('SELECT 1 FROM pastes WHERE slug = ? UNION SELECT 1 FROM reserved_slugs WHERE slug = ?')
			.bind(slug, slug)
			.first();

		if (!existing) {
			return slug;
		}
	}

	// If we've had 3 collisions, use a longer random slug
	return generateRandomSlug(12);
}

// Custom slug validation
const CUSTOM_SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$|^[a-z0-9]{3}$/;

export function isValidCustomSlug(slug: string): boolean {
	if (!CUSTOM_SLUG_REGEX.test(slug)) {
		return false;
	}
	// No consecutive hyphens
	if (slug.includes('--')) {
		return false;
	}
	return true;
}

export async function isSlugAvailable(db: D1Database, slug: string): Promise<boolean> {
	const existing = await db
		.prepare('SELECT 1 FROM pastes WHERE slug = ? UNION SELECT 1 FROM reserved_slugs WHERE slug = ?')
		.bind(slug, slug)
		.first();
	return !existing;
}
