// See https://svelte.dev/docs/kit/types#app
import type { Account } from '$lib/server/auth/types';

declare global {
	namespace App {
		interface Error {
			message: string;
			code?: string;
		}
		interface Locals {
			/** Legacy — references users(id) FK, not accounts(id). Not populated by hooks. */
			user?: {
				id: string;
				email?: string;
				displayName?: string;
			};
			account?: Account;
		}
		interface PageData {}
		interface PageState {}
		interface Platform {
			env: {
				DB: D1Database;
				CONTENT: R2Bucket;
				CLEANUP_SECRET?: string;
				ENVIRONMENT?: string;
				EMAIL_FROM?: string;
				APP_ORIGIN?: string;
				EMAIL?: SendEmail;
			};
			context: ExecutionContext;
			caches: CacheStorage & { default: Cache };
		}
	}
}

export {};
