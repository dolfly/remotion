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
			composition({durationInFrames: 2}),
			{minVisibleFrames: 3},
		);

		expect(violations).toHaveLength(1);
		expect(violations[0].code).toBe('dwell-too-short');
		expect(violations[0].metrics.visibleFrames).toBe(1);
	});

	test('accepts text visible long enough', () => {
		const el = element({id: 'title', text: 'Hello'});
		expect(
			checkDwellTime(
				[frame(0, [el]), frame(1, [el]), frame(2, [el])],
				composition({durationInFrames: 3}),
				{minVisibleFrames: 3},
			),
		).toEqual([]);
	});

	test('counts an element once per frame', () => {
		const el = element({id: 'title', text: 'Hello'});
		const violations = checkDwellTime(
			[frame(0, [el, {...el}]), frame(1, [el])],
			composition({durationInFrames: 2}),
			{minVisibleFrames: 3},
		);

		expect(violations[0].metrics.visibleFrames).toBe(2);
	});

	test('does not flag persistent text in a subsampled composition', () => {
		// Regression for the sampling-semantics bug: a text element present in
		// every sampled frame of a long composition must not be reported as
		// "too brief" just because the sample count is below the real-frame
		// threshold (fps/2 = 15).
		const el = element({id: 'title', text: 'Hello'});
		const sampled = [
			frame(0, [el]),
			frame(42, [el]),
			frame(85, [el]),
			frame(128, [el]),
			frame(171, [el]),
			frame(214, [el]),
			frame(257, [el]),
			frame(299, [el]),
		];

		expect(
			checkDwellTime(sampled, composition({durationInFrames: 300}), undefined),
		).toEqual([]);
	});
});
