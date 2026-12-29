// Vitest setup file
import { vi } from 'vitest';

// Mock crypto.randomUUID for tests
if (typeof crypto === 'undefined') {
	global.crypto = {
		randomUUID: () => 'test-uuid-1234-5678-9abc-def012345678'
	} as Crypto;
}

// Mock navigator.clipboard
Object.assign(navigator, {
	clipboard: {
		writeText: vi.fn().mockResolvedValue(undefined),
		write: vi.fn().mockResolvedValue(undefined),
		readText: vi.fn().mockResolvedValue('')
	}
});

// Mock localStorage
const localStorageMock = {
	getItem: vi.fn(),
	setItem: vi.fn(),
	removeItem: vi.fn(),
	clear: vi.fn()
};
Object.defineProperty(window, 'localStorage', { value: localStorageMock });
