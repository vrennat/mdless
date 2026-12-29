export interface Account {
	id: string;
	email: string;
	createdAt: number;
	lastLoginAt: number;
}

export interface Session {
	id: string;
	accountId: string;
	tokenHash: string;
	createdAt: number;
	expiresAt: number;
}
