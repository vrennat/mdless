import { $ } from 'bun';

async function applySchema(): Promise<{ exitCode: number; output: string }> {
	const result = await $`bunx wrangler d1 execute mdless-db --local --file=schema.sql`.quiet().nothrow();
	return {
		exitCode: result.exitCode,
		output: `${result.stdout.toString()}${result.stderr.toString()}`,
	};
}

let result = await applySchema();
if (result.exitCode === 0) {
	console.log(result.output.trim());
	process.exit(0);
}

if (!result.output.includes('no such column: expires_at')) {
	console.error(result.output.trim());
	process.exit(result.exitCode);
}

console.log('Upgrading legacy local paste schema...');
const upgrade = await $`bunx wrangler d1 execute mdless-db --local --file=migrations/0002_legacy_paste_expiry.sql`.quiet().nothrow();
if (upgrade.exitCode !== 0) {
	console.error(`${upgrade.stdout.toString()}${upgrade.stderr.toString()}`.trim());
	process.exit(upgrade.exitCode);
}

result = await applySchema();
if (result.exitCode !== 0) {
	console.error(result.output.trim());
	process.exit(result.exitCode);
}
console.log(result.output.trim());
