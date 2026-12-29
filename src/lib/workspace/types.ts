export interface LocalFile {
	id: string;
	name: string;
	content: string;
	baseVersion: number;
	dirty: boolean;
	createdAt: number;
	updatedAt: number;
	deletedAt: number | null;
}

export interface SyncOperation {
	id: string;
	fileId: string;
	type: 'create' | 'update' | 'delete';
	payload: string;
	createdAt: number;
	retries: number;
}

export interface Tab {
	id: string;
	fileId: string;
	name: string;
}

export interface WorkspacePreferences {
	activeTabIds: string[];
	activeFileId: string | null;
	showPreview: boolean;
}

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

export interface WorkspaceFilePutRequest {
	name: string;
	content: string;
	baseVersion: number;
	deleted?: boolean;
}

export interface WorkspaceServerFile {
	id: string;
	accountId: string;
	name: string;
	sizeBytes: number;
	version: number;
	contentHash: string;
	r2Key: string;
	createdAt: number;
	updatedAt: number;
	deletedAt: number | null;
}

export interface WorkspaceServerFileWithContent extends WorkspaceServerFile {
	content: string;
}

export interface SyncPushResult {
	fileId: string;
	success: boolean;
	/** Server-assigned version after successful push */
	serverVersion?: number;
	/** Set when server returned 409 conflict */
	conflict?: {
		serverVersion: number;
		serverContent: string;
		serverName: string;
	};
	error?: string;
}

export interface SyncPullResult {
	fetched: number;
	files: WorkspaceServerFileWithContent[];
}

export interface SyncResult {
	pushed: SyncPushResult[];
	pulled: SyncPullResult;
}
