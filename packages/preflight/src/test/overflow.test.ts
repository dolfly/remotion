import {describe, expect, test} from 'bun:test';
import {checkOverflow} from '../rules/overflow';
import {composition, element, frame, rect} from './helpers';

const comp = composition();

describe('checkOverflow', () => {
	test('flags text crossing the derived safe area', () => {
		// Safe area = 5% => 96px inset; rect reaches x=1000 > 1920-96=1824.
		const violations = checkOverflow(
			frame(0, [element({rect: rect(1000, 100, 1000, 40)})]),
			comp,
			undefined,
		);

		const codes = violations.map((v) => v.code);
		expect(codes).toContain('safe-area-right');
		expect(violations.find((v) => v.code === 'safe-area-right')?.severity).toBe(
			'error',
		);
	});

	test('uses an explicit safe area when provided', () => {
		const violations = checkOverflow(
			frame(0, [element({rect: rect(100, 100, 300, 40)})]),
			comp,
			{safeArea: {top: 0, bottom: 0, left: 0, right: 200}},
		);

		// right edge = 400 > 1920 - 200 = 1720? No, so safe-area-right NOT flagged.
		expect(violations).toEqual([]);
	});

	test('flags text clipped inside its own box', () => {
		const violations = checkOverflow(
			frame(0, [
				element({
					rect: rect(100, 100, 200, 40),
					scrollWidth: 320,
					clientWidth: 200,
					scrollHeight: 40,
					clientHeight: 40,
				}),
			]),
			comp,
			undefined,
		);

		expect(violations.map((v) => v.code)).toContain('box-overflow');
		expect(
			violations.find((v) => v.code === 'box-overflow')?.metrics.overflowX,
		).toBe(120);
	});

	test('does not flag box overflow within tolerance', () => {
		const violations = checkOverflow(
			frame(0, [
				element({
					rect: rect(100, 100, 200, 40),
					scrollWidth: 201,
					clientWidth: 200,
					scrollHeight: 40,
					clientHeight: 40,
				}),
			]),
			comp,
			{boxOverflowTolerancePx: 2},
		);

		expect(violations).toEqual([]);
	});

	test('does not apply safe-area check to non-text elements', () => {
		const violations = checkOverflow(
			frame(0, [element({role: 'media', rect: rect(1900, 100, 100, 100)})]),
			comp,
			undefined,
		);

		expect(violations).toEqual([]);
	});

	test('honors the data-preflight-ignore opt-out', () => {
		const violations = checkOverflow(
			frame(0, [
				element({
					rect: rect(1000, 100, 1000, 40),
					ignoredRules: ['overflow'],
				}),
			]),
			comp,
			undefined,
		);

		expect(violations).toEqual([]);
	});
});
