import {describe, expect, test} from 'bun:test';
import {contrastRatio, contrastRatioBetween, parseCssColor} from '../color';

describe('parseCssColor', () => {
	test('parses hex shorthand and full forms', () => {
		expect(parseCssColor('#fff')).toEqual({r: 255, g: 255, b: 255, a: 1});
		expect(parseCssColor('#000000')).toEqual({r: 0, g: 0, b: 0, a: 1});
		expect(parseCssColor('#ff000080')).toEqual({
			r: 255,
			g: 0,
			b: 0,
			a: 128 / 255,
		});
	});

	test('parses rgb/rgba', () => {
		expect(parseCssColor('rgb(255, 0, 0)')).toEqual({
			r: 255,
			g: 0,
			b: 0,
			a: 1,
		});
		expect(parseCssColor('rgba(0, 0, 255, 0.5)')).toEqual({
			r: 0,
			g: 0,
			b: 255,
			a: 0.5,
		});
	});

	test('parses space syntax', () => {
		expect(parseCssColor('rgb(255 0 0 / 0.5)')).toEqual({
			r: 255,
			g: 0,
			b: 0,
			a: 0.5,
		});
	});

	test('parses named colors and transparent', () => {
		expect(parseCssColor('white')).toEqual({r: 255, g: 255, b: 255, a: 1});
		expect(parseCssColor('transparent')).toEqual({r: 0, g: 0, b: 0, a: 0});
	});

	test('returns null for unparseable input', () => {
		expect(parseCssColor('')).toBeNull();
		expect(parseCssColor('hsl(0 0% 0%)')).toBeNull();
	});
});

describe('contrastRatio', () => {
	test('black on white is 21:1', () => {
		const ratio = contrastRatio(
			{r: 0, g: 0, b: 0, a: 1},
			{r: 255, g: 255, b: 255, a: 1},
		);
		expect(ratio).toBeCloseTo(21, 1);
	});

	test('same color is 1:1', () => {
		expect(
			contrastRatio(
				{r: 128, g: 128, b: 128, a: 1},
				{r: 128, g: 128, b: 128, a: 1},
			),
		).toBeCloseTo(1, 10);
	});

	test('is symmetric', () => {
		const a = {r: 20, g: 40, b: 200, a: 1};
		const b = {r: 240, g: 240, b: 240, a: 1};
		expect(contrastRatio(a, b)).toBeCloseTo(contrastRatio(b, a), 10);
	});
});

describe('contrastRatioBetween', () => {
	test('composites foreground alpha over background', () => {
		// A half-transparent black over white is grey (128,128,128), ratio < 21.
		const ratio = contrastRatioBetween(
			'rgba(0, 0, 0, 0.5)',
			'rgb(255, 255, 255)',
		);
		expect(ratio).not.toBeNull();
		expect(ratio!).toBeLessThan(21);
		expect(ratio!).toBeGreaterThan(1);
	});

	test('returns null when a color is unparseable', () => {
		expect(contrastRatioBetween('hsl(0 0% 0%)', 'rgb(255,255,255)')).toBeNull();
	});
});
