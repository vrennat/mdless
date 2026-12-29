import type { LocalFile, SyncOperation } from './types';

const DB_NAME = 'mdless-workspace';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);

		request.onupgradeneeded = (event) => {
			const db = (event.target as IDBOpenDBRequest).result;

			if (!db.objectStoreNames.contains('files')) {
				const fileStore = db.createObjectStore('files', { keyPath: 'id' });
				fileStore.createIndex('deletedAt', 'deletedAt', { unique: false });
				fileStore.createIndex('updatedAt', 'updatedAt', { unique: false });
			}

			if (!db.objectStoreNames.contains('syncQueue')) {
				const syncStore = db.createObjectStore('syncQueue', { keyPath: 'id' });
				syncStore.createIndex('fileId', 'fileId', { unique: false });
				syncStore.createIndex('createdAt', 'createdAt', { unique: false });
			}
		};

		request.onblocked = () => {
			reject(new Error('IndexedDB open blocked. Close other tabs and try again.'));
		};

		request.onerror = (event) => {
			const error = (event.target as IDBOpenDBRequest).error;
			reject(new Error(`Failed to open database: ${error?.message ?? 'unknown error'}`));
		};

		request.onsuccess = (event) => {
			const db = (event.target as IDBOpenDBRequest).result;

			db.onversionchange = () => {
				db.close();
			};

			resolve(db);
		};
	});
}

async function runRequest<T>(
	storeName: 'files' | 'syncQueue',
	mode: IDBTransactionMode,
	callback: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
	const db = await openDb();

	return new Promise<T>((resolve, reject) => {
		let request: IDBRequest<T>;
		let requestResult: T | undefined;
		let hasRequestResult = false;
		let isSettled = false;

		const close = (): void => db.close();
		const fail = (reason: Error): void => {
			if (isSettled) return;
			isSettled = true;
			close();
			reject(reason);
		};

		let tx: IDBTransaction;
		try {
			tx = db.transaction(storeName, mode);
			request = callback(tx.objectStore(storeName));
		} catch (cause) {
			fail(cause instanceof Error ? cause : new Error(String(cause)));
			return;
		}

		request.onsuccess = () => {
			requestResult = request.result;
			hasRequestResult = true;
		};
		request.onerror = () => {
			// The transaction error/abort handler rejects after IndexedDB rolls back.
		};
		tx.onerror = () => fail(new Error(`Transaction failed: ${tx.error?.message ?? 'unknown error'}`));
		tx.onabort = () => fail(new Error(`Transaction aborted: ${tx.error?.message ?? 'unknown error'}`));
		tx.oncomplete = () => {
			if (isSettled) return;
			if (!hasRequestResult) {
				fail(new Error('Transaction committed without a request result'));
				return;
			}
			isSettled = true;
			close();
			resolve(requestResult as T);
		};
	});
}

export async function canUseIndexedDB(): Promise<boolean> {
	const probeDbName = '__mdless_avail_probe_' + Date.now();
	try {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open(probeDbName, 1);
			request.onupgradeneeded = () => {
				request.result.createObjectStore('probe', { keyPath: 'id' });
			};
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error ?? new Error('open failed'));
			request.onblocked = () => reject(new Error('open blocked'));
		});

		// Write
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('probe', 'readwrite');
			tx.objectStore('probe').put({ id: 1, value: 'test' });
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error ?? new Error('write failed'));
		});

		// Read
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('probe', 'readonly');
			tx.objectStore('probe').get(1);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error ?? new Error('read failed'));
		});

		// Delete
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('probe', 'readwrite');
			tx.objectStore('probe').delete(1);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error ?? new Error('delete failed'));
		});

		db.close();

		await new Promise<void>((resolve) => {
			const req = indexedDB.deleteDatabase(probeDbName);
			req.onsuccess = () => resolve();
			req.onerror = () => resolve();
			req.onblocked = () => resolve();
		});

		return true;
	} catch {
		try {
			indexedDB.deleteDatabase(probeDbName);
		} catch {
			// ignore cleanup errors
		}
		return false;
	}
}

export async function listFiles(): Promise<LocalFile[]> {
	const result = await runRequest<LocalFile[]>('files', 'readonly', (store) => {
		return store.getAll();
	});
	return result ?? [];
}

export async function getFile(id: string): Promise<LocalFile | undefined> {
	return await runRequest<LocalFile | undefined>('files', 'readonly', (store) => {
		return store.get(id);
	});
}

function toPlainFile(file: LocalFile): LocalFile {
	return {
		id: file.id,
		name: file.name,
		content: file.content,
		baseVersion: file.baseVersion,
		dirty: file.dirty,
		createdAt: file.createdAt,
		updatedAt: file.updatedAt,
		deletedAt: file.deletedAt,
	};
}

export async function putFile(file: LocalFile): Promise<void> {
	const record = toPlainFile(file);
	await runRequest<IDBValidKey>('files', 'readwrite', (store) => {
		return store.put(record);
	});
}

export async function softDeleteFile(id: string): Promise<void> {
	const file = await getFile(id);
	if (!file) return;
	await putFile({
		...file,
		deletedAt: Date.now(),
		updatedAt: Date.now(),
		dirty: true,
	});
}

export async function queueSyncOperation(op: SyncOperation): Promise<void> {
	const record: SyncOperation = {
		id: op.id,
		fileId: op.fileId,
		type: op.type,
		payload: op.payload,
		createdAt: op.createdAt,
		retries: op.retries,
	};
	await runRequest<IDBValidKey>('syncQueue', 'readwrite', (store) => {
		return store.put(record);
	});
}

export async function getPendingSyncOperations(): Promise<SyncOperation[]> {
	const result = await runRequest<SyncOperation[]>('syncQueue', 'readonly', (store) => {
		return store.getAll();
	});
	return result ?? [];
}

export async function removeSyncOperation(id: string): Promise<void> {
	await runRequest<undefined>('syncQueue', 'readwrite', (store) => {
		return store.delete(id);
	});
}

export async function clearSyncQueue(): Promise<void> {
	await runRequest<undefined>('syncQueue', 'readwrite', (store) => {
		return store.clear();
	});
}
