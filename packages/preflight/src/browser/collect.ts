import type {ElementMeasurement, ElementRole, FrameMeasurement} from '../types';

/**
 * Browser-side measurement collector.
 *
 * This function is serialized with `toString()` and evaluated inside the
 * rendering page (see the renderer gate / CLI), so it MUST stay
 * self-contained: no closure over imported helpers, only DOM globals and its
 * own arguments. Run it after the composition has been seeked to a frame.
 *
 * It walks the DOM and collects the boxes that matter for the three rules:
 *  - any element tagged `data-preflight-id` / `data-preflight`,
 *  - text leaves (elements with a direct, non-empty text node),
 *  - replaced media (`img`, `video`, `canvas`, `svg`).
 */
export const collectFrameMeasurements = (
	frame: number,
	fps: number,
): FrameMeasurement => {
	const SKIP = new Set([
		'html',
		'head',
		'body',
		'script',
		'style',
		'link',
		'meta',
		'title',
		'noscript',
		'template',
	]);

	const hasDirectText = (el: Element): string | null => {
		for (let i = 0; i < el.childNodes.length; i++) {
			const node = el.childNodes[i];
			if (node.nodeType === 3) {
				const text = (node.textContent ?? '').trim();
				if (text.length > 0) {
					return text;
				}
			}
		}

		return null;
	};

	const resolveBackground = (el: Element): string => {
		let current: Element | null = el;
		let depth = 0;
		while (current && depth < 16) {
			const bg = window.getComputedStyle(current).backgroundColor;
			const parsed = bg.match(/rgba?\(([^)]+)\)/);
			if (!parsed) {
				if (bg && bg !== 'transparent') {
					return bg;
				}
			} else {
				const alphaPart = parsed[1].split(',').map((p) => p.trim())[3];
				const alpha =
					alphaPart === undefined ? 1 : Number.parseFloat(alphaPart);
				if (alpha > 0) {
					return bg;
				}
			}

			current = current.parentElement;
			depth += 1;
		}

		return window.getComputedStyle(document.body).backgroundColor;
	};

	const stableId = (el: Element, text: string | null): string => {
		const marked = el.getAttribute('data-preflight-id');
		if (marked) {
			return marked;
		}

		const tag = el.tagName.toLowerCase();
		if (text !== null) {
			return `text:${text.slice(0, 50)}`;
		}

		if (tag === 'img' || tag === 'video') {
			const src = el.getAttribute('src') ?? '';
			return `media:${tag}:${src.slice(0, 80)}`;
		}

		if (tag === 'canvas') {
			return 'media:canvas';
		}

		if (tag === 'svg') {
			return 'shape:svg';
		}

		return `el:${tag}`;
	};

	const role = (el: Element, text: string | null): ElementRole => {
		if (text !== null) {
			return 'text';
		}

		const tag = el.tagName.toLowerCase();
		if (tag === 'img' || tag === 'video' || tag === 'canvas') {
			return 'media';
		}

		if (tag === 'svg') {
			return 'shape';
		}

		return 'other';
	};

	const collectElement = (
		el: Element,
		text: string | null,
	): ElementMeasurement | null => {
		const style = window.getComputedStyle(el);
		if (
			style.display === 'none' ||
			style.visibility === 'hidden' ||
			style.opacity === '0'
		) {
			return null;
		}

		const rect = el.getBoundingClientRect();
		if (rect.width === 0 && rect.height === 0) {
			return null;
		}

		const ignored = el.getAttribute('data-preflight-ignore');
		const measurement: ElementMeasurement = {
			id: stableId(el, text),
			role: role(el, text),
			rect: {
				left: rect.left,
				top: rect.top,
				width: rect.width,
				height: rect.height,
			},
		};

		if (text !== null) {
			measurement.text = text.slice(0, 200);
			const fontSize = Number.parseFloat(style.fontSize);
			if (!Number.isNaN(fontSize)) {
				measurement.fontSize = fontSize;
			}

			const fontWeight = Number.parseFloat(style.fontWeight);
			if (!Number.isNaN(fontWeight)) {
				measurement.fontWeight = fontWeight;
			}

			measurement.color = style.color;
			measurement.backgroundColor = resolveBackground(el);
		}

		const opacity = Number.parseFloat(style.opacity);
		if (!Number.isNaN(opacity)) {
			measurement.opacity = opacity;
		}

		measurement.scrollWidth = el.scrollWidth;
		measurement.scrollHeight = el.scrollHeight;
		measurement.clientWidth = el.clientWidth;
		measurement.clientHeight = el.clientHeight;

		if (ignored) {
			measurement.ignoredRules = ignored
				.split(/\s+/)
				.map((rule) => rule.trim())
				.filter((rule) => rule.length > 0);
		}

		return measurement;
	};

	const elements: ElementMeasurement[] = [];
	const visited = new Set<string>();

	const walk = (el: Element) => {
		const tag = el.tagName.toLowerCase();
		if (SKIP.has(tag)) {
			// Still descend into children (e.g. a custom container).
		}

		const marked =
			el.hasAttribute('data-preflight-id') || el.hasAttribute('data-preflight');
		const text = hasDirectText(el);
		const isMedia = tag === 'img' || tag === 'video' || tag === 'canvas';
		const isSvg = tag === 'svg';

		if (marked || text !== null || isMedia || isSvg) {
			const measurement = collectElement(el, text);
			if (measurement && !visited.has(measurement.id)) {
				visited.add(measurement.id);
				elements.push(measurement);
			}
		}

		for (let i = 0; i < el.children.length; i++) {
			walk(el.children[i]);
		}
	};

	for (let i = 0; i < document.body.children.length; i++) {
		walk(document.body.children[i]);
	}

	return {
		frame,
		timeInSeconds: fps > 0 ? frame / fps : 0,
		elements,
	};
};
