import {describe, expect, test} from 'bun:test';
import {checkClipping} from '../rules/clipping';
import {composition, element, frame, rect} from './helpers';

const comp = composition();

describe('checkClipping', () => {
	test('flags an element partially cut on the right', () => {
		const violations = checkClipping(
			frame(0, [element({rect: rect(1900, 100, 100, 100)})]),
			comp,
			undefined,
		);

		expect(violations).toHaveLength(1);
		expect(violations[0].code).toBe('clip-right');
		expect(violations[0].severity).toBe('error');
		expect(violations[0].metrics.overshootPx).toBe(80);
	});

	test('flags every overflowing edge of one element', () => {
		const violations = checkClipping(
			frame(0, [element({rect: rect(-10, -20, 2000, 1200)})]),
			comp,
			undefined,
		);

		const codes = violations.map((v) => v.code).sort();
		expect(codes).toEqual([
			'clip-bottom',
			'clip-left',
			'clip-right',
			'clip-top',
		]);
	});

	test('ignores an element fully inside the frame', () => {
		expect(
			checkClipping(
				frame(0, [element({rect: rect(100, 100, 400, 300)})]),
				comp,
				undefined,
			),
		).toEqual([]);
	});

	test('ignores a fully off-screen element by default (entrance/exit)', () => {
		expect(
			checkClipping(
				frame(0, [element({rect: rect(-500, 100, 100, 100)})]),
				comp,
				undefined,
			),
		).toEqual([]);
	});

	test('flags fully off-screen elements when allowFullyOutside=false', () => {
		const violations = checkClipping(
			frame(0, [element({rect: rect(-500, 100, 100, 100)})]),
			comp,
			{allowFullyOutside: false},
		);

		expect(violations).toHaveLength(1);
		expect(violations[0].code).toBe('fully-off-screen');
		expect(violations[0].severity).toBe('warning');
	});

	test('respects a sub-pixel tolerance', () => {
		const violations = checkClipping(
			frame(0, [element({rect: rect(1919, 0, 10, 10)})]),
			comp,
			{tolerancePx: 1},
		);

		expect(violations).toEqual([]);
	});

	test('honors the data-preflight-ignore opt-out', () => {
		expect(
			checkClipping(
				frame(0, [
					element({
						rect: rect(1900, 100, 100, 100),
						ignoredRules: ['clipping'],
					}),
				]),
				comp,
				undefined,
			),
		).toEqual([]);
	});
});
