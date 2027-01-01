import {describe, expect, test} from 'bun:test';
import {checkDwellTime, checkReadabilityPerFrame} from '../rules/readability';
import {composition, element, frame} from './helpers';

const comp = composition();

describe('checkReadabilityPerFrame', () => {
	test('flags a font size below the minimum', () => {
		const violations = checkReadabilityPerFrame(
			frame(0, [element({fontSize: 12})]),
			comp,
			{minFontSizePx: 16},
		);

		expect(violations).toHaveLength(1);
		expect(violations[0].code).toBe('font-too-small');
		expect(violations[0].severity).toBe('warning');
	});

	test('accepts a font size at or above the minimum', () => {
		expect(
			checkReadabilityPerFrame(frame(0, [element({fontSize: 16})]), comp, {
				minFontSizePx: 16,
			}),
		).toEqual([]);
	});

	test('flags low contrast between text and background', () => {
		const violations = checkReadabilityPerFrame(
			frame(0, [
				element({
					color: 'rgb(200, 200, 200)',
					backgroundColor: 'rgb(255, 255, 255)',
					fontSize: 20,
				}),
			]),
			comp,
			{minContrastRatio: 4.5},
		);

		expect(violations).toHaveLength(1);
		expect(violations[0].code).toBe('low-contrast');
		expect(violations[0].metrics.contrastRatio).toBeLessThan(4.5);
	});

	test('accepts sufficient contrast', () => {
		expect(
			checkReadabilityPerFrame(
				frame(0, [
					element({
						color: 'rgb(0, 0, 0)',
						backgroundColor: 'rgb(255, 255, 255)',
						fontSize: 20,
					}),
				]),
				comp,
				{minContrastRatio: 4.5},
			),
		).toEqual([]);
	});

	test('skips contrast when either color is missing', () => {
		expect(
			checkReadabilityPerFrame(
				frame(0, [element({fontSize: 20})]),
				comp,
				undefined,
			),
		).toEqual([]);
	});

	test('skips non-text elements', () => {
		expect(
			checkReadabilityPerFrame(
				frame(0, [element({role: 'media', fontSize: 2})]),
				comp,
				undefined,
			),
		).toEqual([]);
	});
});

describe('checkDwellTime', () => {
	test('does not judge dwell from a single frame', () => {
		expect(checkDwellTime([frame(0, [element()])], comp, undefined)).toEqual(
			[],
		);
	});

	test('flags text visible for fewer than the minimum frames', () => {
		const el = element({id: 'title', text: 'Hello'});
		const violations = checkDwellTime(
			[frame(0, [el]), frame(1, [element({id: 'other', role: 'media'})])],
			comp,
			{minVisibleFrames: 3},
		);

		expect(violations).toHaveLength(1);
		expect(violations[0].code).toBe('dwell-too-short');
		expect(violations[0].metrics.visibleFrames).toBe(1);
	});

	test('accepts text visible long enough', () => {
		const el = element({id: 'title', text: 'Hello'});
		expect(
			checkDwellTime([frame(0, [el]), frame(1, [el]), frame(2, [el])], comp, {
				minVisibleFrames: 3,
			}),
		).toEqual([]);
	});

	test('counts an element once per frame', () => {
		const el = element({id: 'title', text: 'Hello'});
		const violations = checkDwellTime(
			[frame(0, [el, {...el}]), frame(1, [el])],
			comp,
			{minVisibleFrames: 3},
		);

		expect(violations[0].metrics.visibleFrames).toBe(2);
	});
});
