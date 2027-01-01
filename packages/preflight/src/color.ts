/**
 * Minimal CSS color parsing and WCAG contrast helpers.
 *
 * getComputedStyle() in Chromium returns colors as `rgb(r, g, b)` or
 * `rgba(r, g, b, a)`, so those are the primary formats. Hex and a few common
 * keywords are also supported for unit tests and hand-authored measurements.
 */

export type Rgb = {
	r: number;
	g: number;
	b: number;
	a: number;
};

const clamp = (v: number, min: number, max: number) =>
	Math.min(max, Math.max(min, v));

function parseRgbTriple(values: string[]): Rgb | null {
	if (values.length < 3) {
		return null;
	}

	const r = Number.parseFloat(values[0]);
	const g = Number.parseFloat(values[1]);
	const b = Number.parseFloat(values[2]);
	if ([r, g, b].some((v) => Number.isNaN(v))) {
		return null;
	}

	// rgb() accepts percentages; normalize to 0..255.
	const normalize = (v: number, isPercent: boolean) =>
		isPercent ? (v / 100) * 255 : v;

	const a = values[3] === undefined ? 1 : Number.parseFloat(values[3]);

	return {
		r: clamp(normalize(r, values[0].trim().endsWith('%')), 0, 255),
		g: clamp(normalize(g, values[1].trim().endsWith('%')), 0, 255),
		b: clamp(normalize(b, values[2].trim().endsWith('%')), 0, 255),
		a: Number.isNaN(a) ? 1 : clamp(a, 0, 1),
	};
}

function parseHex(input: string): Rgb | null {
	let hex = input.replace('#', '');
	if (hex.length === 3 || hex.length === 4) {
		hex = hex
			.split('')
			.map((c) => c + c)
			.join('');
	}

	// #rrggbb or #rrggbbaa
	if (hex.length !== 6 && hex.length !== 8) {
		return null;
	}

	const num = (start: number, len: number) =>
		Number.parseInt(hex.slice(start, start + len), 16);

	const r = num(0, 2);
	const g = num(2, 2);
	const b = num(4, 2);
	const a = hex.length === 8 ? num(6, 2) / 255 : 1;
	if ([r, g, b].some((v) => Number.isNaN(v))) {
		return null;
	}

	return {r, g, b, a};
}

const NAMED_COLORS: Record<string, Rgb> = {
	black: {r: 0, g: 0, b: 0, a: 1},
	white: {r: 255, g: 255, b: 255, a: 1},
	transparent: {r: 0, g: 0, b: 0, a: 0},
};

export function parseCssColor(input: string): Rgb | null {
	if (typeof input !== 'string') {
		return null;
	}

	const s = input.trim().toLowerCase();
	if (s === '') {
		return null;
	}

	if (s === 'transparent') {
		return NAMED_COLORS.transparent;
	}

	if (NAMED_COLORS[s]) {
		return NAMED_COLORS[s];
	}

	if (s.startsWith('#')) {
		return parseHex(s);
	}

	const commaMatch = s.match(/^rgba?\(([^)]+)\)$/);
	if (commaMatch) {
		const body = commaMatch[1];
		if (body.includes(',')) {
			return parseRgbTriple(body.split(',').map((part) => part.trim()));
		}

		// Modern space syntax `rgb(255 0 0 / 0.5)`.
		const [channelPart, alphaPart] = body.split('/').map((part) => part.trim());
		return parseRgbTriple([
			...channelPart.split(/\s+/),
			alphaPart === undefined ? '1' : alphaPart,
		]);
	}

	return null;
}

/**
 * Relative luminance in the sRGB space (WCAG 2.x).
 */
export function relativeLuminance({r, g, b}: Rgb): number {
	const channel = (v: number) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};

	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two opaque colors, always >= 1. */
export function contrastRatio(a: Rgb, b: Rgb): number {
	const l1 = relativeLuminance(a);
	const l2 = relativeLuminance(b);
	const lighter = Math.max(l1, l2);
	const darker = Math.min(l1, l2);
	return (lighter + 0.05) / (darker + 0.05);
}

/** Composite `fg` over `bg` using the fg alpha channel. */
export function compositeOver(fg: Rgb, bg: Rgb): Rgb {
	const a = fg.a;
	const channel = (f: number, b: number) => f * a + b * (1 - a);
	return {
		r: channel(fg.r, bg.r),
		g: channel(fg.g, bg.g),
		b: channel(fg.b, bg.b),
		a: 1,
	};
}

/**
 * Contrast ratio between a foreground and background CSS color. Alpha in the
 * foreground is composited over the background first. Returns `null` when
 * either color cannot be parsed.
 */
export function contrastRatioBetween(
	foreground: string,
	background: string,
): number | null {
	const fg = parseCssColor(foreground);
	const bg = parseCssColor(background);
	if (!fg || !bg) {
		return null;
	}

	const effectiveFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
	return contrastRatio(effectiveFg, bg);
}
