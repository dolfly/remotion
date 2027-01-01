import {describe, expect, test} from 'bun:test';
import {runPreflight} from '../run-preflight';
import {pickSampleFrames} from '../sample-frames';
import {composition, element, frame, rect} from './helpers';

const comp = composition();

describe('runPreflight', () => {
	test('passes a clean composition without false positives', () => {
		const report = runPreflight({
			composition: comp,
			frames: [
				frame(0, [
					element({
						id: 'title',
						rect: rect(100, 100, 400, 60),
						fontSize: 24,
						color: 'rgb(0,0,0)',
						backgroundColor: 'rgb(255,255,255)',
					}),
				]),
			],
		});

		expect(report.passed).toBe(true);
		expect(report.violations).toEqual([]);
	});

	test('reports violations and fails', () => {
		const report = runPreflight({
			composition: comp,
			frames: [
				frame(0, [element({role: 'media', rect: rect(1900, 100, 100, 100)})]),
			],
		});

		expect(report.passed).toBe(false);
		expect(report.violations).toHaveLength(1);
		expect(report.checkedFrames).toBe(1);
		expect(report.checkedElements).toBe(1);
	});

	test('does not fail on warning-only violations', () => {
		// Regression for the "warning also blocks encoding" bug: a small font
		// is an advisory, not a hard stop. Only error-severity violations may
		// reject a render.
		const report = runPreflight({
			composition: comp,
			frames: [
				frame(0, [
					element({
						id: 'small-caption',
						role: 'text',
						rect: rect(100, 100, 200, 30),
						fontSize: 12,
						color: 'rgb(0,0,0)',
						backgroundColor: 'rgb(255,255,255)',
					}),
				]),
			],
		});

		expect(report.passed).toBe(true);
		expect(report.violations).toHaveLength(1);
		expect(report.violations[0].code).toBe('font-too-small');
		expect(report.violations[0].severity).toBe('warning');
	});

	test('deduplicates a persistent violation across frames', () => {
		const bad = element({
			id: 'bad-text',
			role: 'media',
			text: undefined,
			rect: rect(1900, 100, 100, 100),
		});
		const report = runPreflight({
			composition: comp,
			frames: [frame(0, [bad]), frame(1, [bad]), frame(2, [bad])],
		});

		expect(report.violations).toHaveLength(1);
		expect(report.violations[0].affectedFrames).toBe(3);
		expect(report.violations[0].frame).toBe(0);
	});

	test('only runs the requested rules', () => {
		const report = runPreflight({
			composition: comp,
			rules: ['clipping'],
			frames: [
				frame(0, [
					element({
						rect: rect(1900, 100, 100, 100),
						fontSize: 8,
						color: 'rgb(200,200,200)',
						backgroundColor: 'rgb(255,255,255)',
					}),
				]),
			],
		});

		expect(report.violations.every((v) => v.rule === 'clipping')).toBe(true);
	});

	test('handles an empty frame list', () => {
		const report = runPreflight({composition: comp, frames: []});
		expect(report.passed).toBe(true);
		expect(report.checkedFrames).toBe(0);
	});
});

describe('pickSampleFrames', () => {
	test('returns all frames when under the cap', () => {
		expect(pickSampleFrames({framesToRender: [0, 1, 2], maxFrames: 8})).toEqual(
			[0, 1, 2],
		);
	});

	test('spreads samples and always includes first and last', () => {
		const framesToRender = Array.from({length: 100}, (_, i) => i);
		const samples = pickSampleFrames({framesToRender, maxFrames: 5});
		expect(samples).toHaveLength(5);
		expect(samples[0]).toBe(0);
		expect(samples[samples.length - 1]).toBe(99);
	});

	test('returns empty for empty input', () => {
		expect(pickSampleFrames({framesToRender: [], maxFrames: 8})).toEqual([]);
	});
});
