import type {
	LocalFile,
	WorkspaceFilePutRequest,
	WorkspaceServerFile,
	WorkspaceServerFileWithContent,
	SyncPushResult,
	SyncPullResult,
	SyncResult,
} from './types';

function localFileToPutRequest(file: LocalFile, deleted?: boolean): WorkspaceFilePutRequest {
	return {
		name: file.name,
		content: file.content,
		baseVersion: file.baseVersion,
		deleted: deleted,
	};
}

function conflictCopyName(existingNames: string[], baseName: string): string {
	const nameWithoutExt = baseName.replace(/\.md$/i, '');
	const ext = baseName.endsWith('.md') ? '.md' : '';

	// If base name is free, use it directly
	if (!existingNames.includes(baseName)) return baseName;

	// Base name taken — use "(server conflict)" suffix
	const firstCandidate = `${nameWithoutExt} (server conflict)${ext}`;
	if (!existingNames.includes(firstCandidate)) return firstCandidate;

	let counter = 1;
	while (counter < 1000) {
		const candidate = `${nameWithoutExt} (server conflict) (${counter})${ext}`;
		if (!existingNames.includes(candidate)) return candidate;
		counter++;
	}

	return `${nameWithoutExt} (server conflict) (${Date.now()})${ext}`;
}

export class SyncEngine {
	private serverUrl: string;
	private fetchFn: typeof fetch;

	constructor(serverUrl: string, fetchFn: typeof fetch = globalThis.fetch) {
		this.serverUrl = serverUrl.replace(/\/+$/, '');
		this.fetchFn = fetchFn;
	}

	/**
	 * Push a single dirty file to the server (create, update, or delete).
	 * On 409 conflict: returns SyncPushResult with conflict info so caller can
	 * create a conflict copy locally. Never overwrites local data.
	 * On success: returns SyncPushResult with success=true and serverVersion;
	 * caller should update local baseVersion and set dirty=false.
	 */
	async pushFile(file: LocalFile): Promise<SyncPushResult> {
		const url = `${this.serverUrl}/api/workspace/files/${file.id}`;
		const isDeleted = file.deletedAt !== null;
		const body = localFileToPutRequest(file, isDeleted);

		try {
			const response = await this.fetchFn(url, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body),
			});

			if (response.ok) {
				const responseData = await response.json() as Record<string, unknown>;
				return {
					fileId: file.id,
					success: true,
					serverVersion: typeof responseData.version === 'number' ? responseData.version : undefined,
				};
			}

			if (response.status === 409) {
				const conflictBody = await response.json() as { serverFile?: { version?: number; content?: string; name?: string } };
				return {
					fileId: file.id,
					success: false,
					conflict: {
						serverVersion: conflictBody.serverFile?.version ?? 0,
						serverContent: conflictBody.serverFile?.content ?? '',
						serverName: conflictBody.serverFile?.name ?? file.name,
					},
				};
			}

			// Other error — will retry later
			return {
				fileId: file.id,
				success: false,
				error: `Server returned ${response.status}`,
			};
		} catch (err) {
			return {
				fileId: file.id,
				success: false,
				error: err instanceof Error ? err.message : String(err),
			};
		}
	}

	/**
	 * Push all dirty files sequentially, including deleted files.
	 */
	async pushDirty(localFiles: LocalFile[]): Promise<SyncPushResult[]> {
		const results: SyncPushResult[] = [];
		// Push all dirty files — including soft-deleted ones (deletedAt !== null)
		const dirtyFiles = localFiles.filter((f) => f.dirty);

		for (const file of dirtyFiles) {
			const result = await this.pushFile(file);
			results.push(result);
		}

		return results;
	}

	/**
	 * Fetch the list of server files for this account.
	 */
	async fetchServerList(): Promise<WorkspaceServerFile[]> {
		const url = `${this.serverUrl}/api/workspace/files`;
		const response = await this.fetchFn(url);

		if (!response.ok) {
			throw new Error(`Failed to fetch server file list: ${response.status}`);
		}

		return response.json();
	}

	/**
	 * Fetch a single file with content from the server.
	 */
	async fetchServerFile(id: string): Promise<WorkspaceServerFileWithContent> {
		const url = `${this.serverUrl}/api/workspace/files/${id}`;
		const response = await this.fetchFn(url);

		if (!response.ok) {
			throw new Error(`Failed to fetch server file ${id}: ${response.status}`);
		}

		return response.json();
	}

	/**
	 * Pull files from the server using version-based comparison.
	 * Server timestamps are epoch seconds; caller converts to ms on reconciliation.
	 * Local is source of truth — never overwrite a dirty local file.
	 */
	async pullFiles(localFiles: Map<string, LocalFile>): Promise<SyncPullResult> {
		const serverFiles = await this.fetchServerList();
		const fetched: WorkspaceServerFileWithContent[] = [];

		for (const serverFile of serverFiles) {
			const local = localFiles.get(serverFile.id);

			// Skip if local copy exists and is dirty (source of truth)
			if (local && local.dirty) continue;

			// Fetch if missing locally
			if (!local) {
				const full = await this.fetchServerFile(serverFile.id);
				fetched.push(full);
				continue;
			}

			// Compare using version, not updatedAt
			if (serverFile.version > local.baseVersion) {
				const full = await this.fetchServerFile(serverFile.id);
				fetched.push(full);
			}
		}

		return { fetched: fetched.length, files: fetched };
	}

	/**
	 * Full sync: push dirty files, then pull from server.
	 * Returns results for caller to reconcile against local state.
	 */
	async sync(localFiles: Map<string, LocalFile>): Promise<SyncResult> {
		const localArray = Array.from(localFiles.values());
		const pushed = await this.pushDirty(localArray);
		const pulled = await this.pullFiles(localFiles);

		return { pushed, pulled };
	}
}

/**
 * Create a conflict copy from server content.
 * Uses "(server conflict)" suffix naming.
 * Returns a new LocalFile with a fresh id and conflict-resolved name.
 */
export function createConflictCopy(
	serverContent: string,
	serverName: string,
	existingNames: string[],
): LocalFile {
	const now = Date.now();
	const id = crypto.randomUUID?.() ?? `conflict-${now}-${Math.random().toString(36).slice(2, 8)}`;
	const name = conflictCopyName(existingNames, serverName);

	return {
		id,
		name,
		content: serverContent,
		baseVersion: 0,
		dirty: true,
		createdAt: now,
		updatedAt: now,
		deletedAt: null,
	};
}
