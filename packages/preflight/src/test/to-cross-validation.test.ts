import {describe, expect, test} from 'bun:test';
import {runPreflight} from '../run-preflight';
import {DEFAULT_MAX_SAMPLE_FRAMES, pickSampleFrames} from '../sample-frames';
import type {ElementMeasurement, FrameMeasurement} from '../types';
import {composition, element, frame, rect} from './helpers';

/**
 * TO cross-validation suite (DO-899, rd_test).
 *
 * Independent acceptance tests written by the tester, not the developer.
 * Two tests here are RED on purpose: they reproduce the defects that sent
 * the implementation back to rd_dev (see the DO-899 test report). The rest
 * are GREEN boundary locks guarding behavior that is currently correct.
 */

const comp = composition({fps: 30, durationInFrames: 300});

const cleanText = element({
	id: 'text:persistent-title',
	role: 'text',
	rect: rect(760, 500, 400, 60),
	text: '常驻标题',
	fontSize: 24,
	color: 'rgb(0,0,0)',
	backgroundColor: 'rgb(255,255,255)',
});

const frameWith = (n: number, el: ElementMeasurement): FrameMeasurement =>
	frame(n, [{...el}], comp.fps);

describe('RED: defects reproduced (returned to rd_dev)', () => {
	test('D1: warning-only violations must not fail the gate (DESIGN.md §3.3)', () => {
		// 12px font triggers font-too-small, a WARNING. The design states
		// readability findings are advisory and only errors reject encoding.
		const report = runPreflight({
			composition: comp,
			frames: [frameWith(0, {...cleanText, fontSize: 12})],
		});

		expect(report.violations.every((v) => v.severity === 'warning')).toBe(true);
		expect(report.passed).toBe(true);
	});

	test('D2: dwell check must not flag text persistent across all sampled frames', () => {
		// A 300-frame video sampled at 8 frames; the title is on screen for
		// the whole video. Sampled occurrences (8) must not be compared
		// against a real-frame threshold (fps/2 = 15).
		const framesToRender = Array.from({length: 300}, (_, i) => i);
		const samples = pickSampleFrames({
			framesToRender,
			maxFrames: DEFAULT_MAX_SAMPLE_FRAMES,
		});
		const report = runPreflight({
			composition: comp,
			frames: samples.map((n) => frameWith(n, cleanText)),
		});

		expect(report.violations).toEqual([]);
		expect(report.passed).toBe(true);
	});
});

describe('GREEN: boundary locks', () => {
	test('clipping: box exactly flush with the frame edge is clean', () => {
		const report = runPreflight({
			composition: comp,
			frames: [
				frameWith(
					0,
					element({
						role: 'media',
						text: undefined,
						rect: rect(0, 0, 1920, 1080),
					}),
				),
			],
		});
		expect(report.violations).toEqual([]);
	});

	test('clipping: 0.5px overshoot passes with tolerancePx=1, fails with 0', () => {
		const overshooting = element({
			role: 'media',
			text: undefined,
			rect: rect(0, 0, 1920.5, 1080),
		});
		const tolerant = runPreflight({
			composition: comp,
			clipping: {tolerancePx: 1},
			frames: [frameWith(0, overshooting)],
		});
		expect(tolerant.violations).toEqual([]);

		const strict = runPreflight({
			composition: comp,
			rules: ['clipping'],
			clipping: {tolerancePx: 0},
			frames: [frameWith(0, overshooting)],
		});
		expect(strict.violations.map((v) => v.code)).toEqual(['clip-right']);
	});

	test('overflow: explicit safe area keeps edge-placed text clean', () => {
		const report = runPreflight({
			composition: comp,
			overflow: {safeArea: {top: 0, bottom: 0, left: 0, right: 0}},
			frames: [
				frameWith(0, element({...cleanText, rect: rect(10, 10, 400, 60)})),
			],
		});
		expect(report.violations.filter((v) => v.rule === 'overflow')).toEqual([]);
	});

	test('overflow: box overflow within 1px tolerance is clean', () => {
		const report = runPreflight({
			composition: comp,
			frames: [
				frameWith(0, {
					...cleanText,
					scrollWidth: 401,
					clientWidth: 400,
					scrollHeight: 60,
					clientHeight: 60,
				}),
			],
		});
		expect(report.violations.filter((v) => v.code === 'box-overflow')).toEqual(
			[],
		);
	});

	test('readability: font exactly at the 16px floor is clean', () => {
		const report = runPreflight({
			composition: comp,
			frames: [frameWith(0, {...cleanText, fontSize: 16})],
		});
		expect(report.violations).toEqual([]);
	});

	test('readability: WCAG contrast boundary 4.5 passes, 4.4 warns', () => {
		// #767676 on white is the canonical 4.5:1 boundary color.
		const atBoundary = runPreflight({
			composition: comp,
			frames: [frameWith(0, {...cleanText, color: 'rgb(118,118,118)'})],
		});
		expect(
			atBoundary.violations.filter((v) => v.code === 'low-contrast'),
		).toEqual([]);

		const below = runPreflight({
			composition: comp,
			frames: [frameWith(0, {...cleanText, color: 'rgb(120,120,120)'})],
		});
		expect(
			below.violations.some(
				(v) => v.code === 'low-contrast' && v.severity === 'warning',
			),
		).toBe(true);
	});

	test('dwell: explicit threshold on a full (unsampled) frame list', () => {
		const frames = [0, 1, 2, 3, 4].map((n) => frameWith(n, cleanText));
		const flagged = runPreflight({
			composition: comp,
			readability: {minVisibleFrames: 6},
			frames,
		});
		expect(flagged.violations.map((v) => v.code)).toEqual(['dwell-too-short']);

		const ok = runPreflight({
			composition: comp,
			readability: {minVisibleFrames: 5},
			frames,
		});
		expect(ok.violations).toEqual([]);
	});

	test('opt-out: data-preflight-ignore suppresses only the listed rules', () => {
		const el = element({
			...cleanText,
			rect: rect(2000, 500, 400, 60), // clipped right AND outside safe area
			fontSize: 8,
			ignoredRules: ['clipping'],
		});
		const report = runPreflight({
			composition: comp,
			frames: [frameWith(0, el)],
		});
		expect(report.violations.some((v) => v.rule === 'clipping')).toBe(false);
		expect(report.violations.some((v) => v.rule === 'overflow')).toBe(true);
		expect(report.violations.some((v) => v.rule === 'readability')).toBe(true);
	});

	test('dedupe keeps distinct codes on the same element', () => {
		const el = element({
			...cleanText,
			rect: rect(1800, 500, 400, 60),
		});
		const report = runPreflight({
			composition: comp,
			readability: {minVisibleFrames: 2},
			frames: [frameWith(0, el), frameWith(1, el)],
		});
		const codes = report.violations.map((v) => `${v.rule}:${v.code}`).sort();
		expect(codes).toEqual(['clipping:clip-right', 'overflow:safe-area-right']);
	});
});
