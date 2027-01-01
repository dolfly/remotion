import {describe, expect, test} from 'bun:test';
import type {PreflightReport, Violation} from '@remotion/renderer';
import {formatPreflightReport} from '../format-preflight-report';

const report: PreflightReport = {
	passed: false,
	checkedFrames: 8,
	checkedElements: 2,
	violations: [
		{
			rule: 'clipping',
			code: 'clip-right',
			severity: 'error',
			frame: 30,
			timeInSeconds: 1,
			elementId: 'hero-img',
			message: '元素超出画框右边界 220px，会被裁切',
			coordinates: {left: 1800, top: 300, width: 340, height: 200},
			metrics: {overshootPx: 220, edge: '右'},
			affectedFrames: 1,
		},
		{
			rule: 'overflow',
			code: 'safe-area-left',
			severity: 'error',
			frame: 30,
			timeInSeconds: 1,
			elementId: 'corner-caption',
			message: '文字超出安全区左边界 92px',
			coordinates: {left: 4, top: 4, width: 100, height: 40},
			metrics: {overshootPx: 92, edge: '左'},
			affectedFrames: 1,
		},
	],
};

describe('formatPreflightReport', () => {
	test('prints one detailed block per violation', () => {
		const out = formatPreflightReport(report);

		expect(out).toContain('2 violations found');
		expect(out).toContain('clipping:clip-right');
		expect(out).toContain('hero-img');
		expect(out).toContain('rect(left=1800, top=300, width=340, height=200)');
		expect(out).toContain('overshootPx=220');
		expect(out).toContain('元素超出画框右边界 220px，会被裁切');
		expect(out).toContain('overflow:safe-area-left');
		expect(out).toContain('corner-caption');
		expect(out).toContain('overshootPx=92');
		expect(out).toContain('文字超出安全区左边界 92px');
	});

	test('rounds numeric metric values', () => {
		const violation: Violation = {
			rule: 'clipping',
			code: 'clip-right',
			severity: 'error',
			frame: 30,
			timeInSeconds: 1,
			elementId: 'hero-img',
			message: '元素超出画框右边界 220px，会被裁切',
			coordinates: {left: 1800, top: 300, width: 340, height: 200},
			metrics: {overshootPx: 220.567, edge: '右'},
			affectedFrames: 1,
		};

		const out = formatPreflightReport({
			...report,
			violations: [violation],
		});

		expect(out).toContain('overshootPx=220.57');
	});
});
