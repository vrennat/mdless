import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { get } from 'svelte/store';
import { toasts, type Toast } from '../../src/lib/stores/toast';

describe('toast store', () => {
	beforeEach(() => {
		// Clear all toasts before each test
		toasts.clear();
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe('add', () => {
		it('adds a toast with default values', () => {
			toasts.add('Test message');

			const current = get(toasts);
			expect(current).toHaveLength(1);
			expect(current[0].message).toBe('Test message');
			expect(current[0].type).toBe('info');
			expect(current[0].duration).toBe(3000);
		});

		it('adds a toast with custom type', () => {
			toasts.add('Error message', 'error');

			const current = get(toasts);
			expect(current[0].type).toBe('error');
		});

		it('adds a toast with custom duration', () => {
			toasts.add('Custom duration', 'info', 5000);

			const current = get(toasts);
			expect(current[0].duration).toBe(5000);
		});

		it('returns the toast id', () => {
			const id = toasts.add('Test');

			expect(id).toBeDefined();
			expect(typeof id).toBe('string');
		});

		it('auto-removes toast after duration', () => {
			toasts.add('Auto remove', 'info', 1000);

			expect(get(toasts)).toHaveLength(1);

			vi.advanceTimersByTime(1000);

			expect(get(toasts)).toHaveLength(0);
		});

		it('does not auto-remove toast with duration 0', () => {
			toasts.add('Persistent', 'info', 0);

			expect(get(toasts)).toHaveLength(1);

			vi.advanceTimersByTime(10000);

			expect(get(toasts)).toHaveLength(1);
		});
	});

	describe('remove', () => {
		it('removes a specific toast by id', () => {
			const id1 = toasts.add('First', 'info', 0);
			const id2 = toasts.add('Second', 'info', 0);

			expect(get(toasts)).toHaveLength(2);

			toasts.remove(id1);

			const current = get(toasts);
			expect(current).toHaveLength(1);
			expect(current[0].id).toBe(id2);
		});

		it('does nothing when removing non-existent id', () => {
			toasts.add('Test', 'info', 0);

			toasts.remove('non-existent-id');

			expect(get(toasts)).toHaveLength(1);
		});
	});

	describe('clear', () => {
		it('removes all toasts', () => {
			toasts.add('First', 'info', 0);
			toasts.add('Second', 'info', 0);
			toasts.add('Third', 'info', 0);

			expect(get(toasts)).toHaveLength(3);

			toasts.clear();

			expect(get(toasts)).toHaveLength(0);
		});
	});

	describe('convenience methods', () => {
		it('success() creates a success toast', () => {
			toasts.success('Success!');

			const current = get(toasts);
			expect(current[0].type).toBe('success');
			expect(current[0].message).toBe('Success!');
		});

		it('error() creates an error toast with longer duration', () => {
			toasts.error('Error!');

			const current = get(toasts);
			expect(current[0].type).toBe('error');
			expect(current[0].duration).toBe(5000);
		});

		it('error() respects custom duration', () => {
			toasts.error('Error!', 10000);

			const current = get(toasts);
			expect(current[0].duration).toBe(10000);
		});

		it('info() creates an info toast', () => {
			toasts.info('Info');

			const current = get(toasts);
			expect(current[0].type).toBe('info');
		});

		it('warning() creates a warning toast', () => {
			toasts.warning('Warning!');

			const current = get(toasts);
			expect(current[0].type).toBe('warning');
		});
	});

	describe('multiple toasts', () => {
		it('maintains order of toasts', () => {
			toasts.add('First', 'info', 0);
			toasts.add('Second', 'success', 0);
			toasts.add('Third', 'error', 0);

			const current = get(toasts);
			expect(current[0].message).toBe('First');
			expect(current[1].message).toBe('Second');
			expect(current[2].message).toBe('Third');
		});

		it('removes only expired toasts', () => {
			toasts.add('Short', 'info', 1000);
			toasts.add('Long', 'info', 5000);

			vi.advanceTimersByTime(1000);

			const current = get(toasts);
			expect(current).toHaveLength(1);
			expect(current[0].message).toBe('Long');
		});
	});
});
