import { putFile } from './db';
import type { LocalFile } from './types';

export type AutosaveErrorCallback = (fileId: string, error: Error) => void;

interface PendingSave {
	snapshot: LocalFile;
	timer: ReturnType<typeof setTimeout>;
}

export class AutosaveScheduler {
	private pending = new Map<string, PendingSave>();
	private activeFlushes = new Map<string, Promise<void>>();
	private readonly baseDelay: number;
	private readonly maxRetries: number;
	onError?: AutosaveErrorCallback;

	constructor(delay = 400, maxRetries = 3) {
		this.baseDelay = delay;
		this.maxRetries = maxRetries;
	}

	schedule(file: LocalFile): void {
		const snapshot: LocalFile = { ...file };
		const existing = this.pending.get(file.id);
		if (existing) clearTimeout(existing.timer);

		const timer = setTimeout(() => {
			void this.flush(file.id).catch(() => {
				// Retry exhaustion was already surfaced through onError.
			});
		}, this.baseDelay);
		this.pending.set(file.id, { snapshot, timer });
	}

	private async saveWithRetry(fileId: string, snapshot: LocalFile, attempt = 0): Promise<void> {
		try {
			await putFile(snapshot);
		} catch (cause) {
			const saveError = cause instanceof Error ? cause : new Error(String(cause));
			if (attempt >= this.maxRetries) {
				this.onError?.(fileId, saveError);
				throw saveError;
			}

			const backoff = Math.min(this.baseDelay * 2 ** (attempt + 1), 2000);
			await new Promise<void>((resolve) => setTimeout(resolve, backoff));
			await this.saveWithRetry(fileId, snapshot, attempt + 1);
		}
	}

	private async flush(fileId: string): Promise<void> {
		const active = this.activeFlushes.get(fileId);
		if (active) {
			await active;
			if (this.pending.has(fileId)) await this.flush(fileId);
			return;
		}

		const entry = this.pending.get(fileId);
		if (!entry) return;
		clearTimeout(entry.timer);
		this.pending.delete(fileId);

		const save = this.saveWithRetry(fileId, entry.snapshot);
		this.activeFlushes.set(fileId, save);
		try {
			await save;
		} finally {
			if (this.activeFlushes.get(fileId) === save) this.activeFlushes.delete(fileId);
		}

		if (this.pending.has(fileId)) await this.flush(fileId);
	}

	async flushAll(): Promise<void> {
		while (this.pending.size > 0 || this.activeFlushes.size > 0) {
			const pendingIds = [...this.pending.keys()];
			await Promise.all([
				...pendingIds.map((id) => this.flush(id)),
				...this.activeFlushes.values(),
			]);
		}
	}

	cancel(fileId: string): void {
		const entry = this.pending.get(fileId);
		if (!entry) return;
		clearTimeout(entry.timer);
		this.pending.delete(fileId);
	}

	cancelAll(): void {
		for (const entry of this.pending.values()) clearTimeout(entry.timer);
		this.pending.clear();
	}

	get pendingCount(): number {
		return this.pending.size;
	}

	destroy(): void {
		this.cancelAll();
	}
}
