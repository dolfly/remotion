import {formatPx, makeViolation} from '../make-violation';
import type {
	ClippingOptions,
	CompositionInfo,
	FrameMeasurement,
	Violation,
} from '../types';

/**
 * 裁切 (clipping): an element whose box is partially cut off by the
 * composition frame. Fully off-screen elements (entrance / exit animations)
 * are ignored by default so clean compositions do not get false positives.
 */
export const checkClipping = (
	frame: FrameMeasurement,
	composition: CompositionInfo,
	options: ClippingOptions | undefined,
): Violation[] => {
	const {tolerancePx = 0, allowFullyOutside = true} = options ?? {};
	const {width, height} = composition;
	const violations: Violation[] = [];

	for (const element of frame.elements) {
		if (element.ignoredRules?.includes('clipping')) {
			continue;
		}

		const {left, top} = element.rect;
		const right = left + element.rect.width;
		const bottom = top + element.rect.height;

		const fullyOutside =
			right <= tolerancePx ||
			left >= width - tolerancePx ||
			bottom <= tolerancePx ||
			top >= height - tolerancePx;

		if (fullyOutside) {
			if (!allowFullyOutside) {
				violations.push(
					makeViolation({
						frame,
						element,
						rule: 'clipping',
						code: 'fully-off-screen',
						severity: 'warning',
						message: `元素完全在画框之外，可能未按预期入画（left=${formatPx(left)}, top=${formatPx(top)}）`,
						metrics: {left, top, width, height},
					}),
				);
			}

			continue;
		}

		const edges: Array<[string, string, number]> = [];
		if (left < -tolerancePx) {
			edges.push(['clip-left', '左', -left]);
		}

		if (top < -tolerancePx) {
			edges.push(['clip-top', '上', -top]);
		}

		if (right > width + tolerancePx) {
			edges.push(['clip-right', '右', right - width]);
		}

		if (bottom > height + tolerancePx) {
			edges.push(['clip-bottom', '下', bottom - height]);
		}

		for (const [code, edgeName, overshootPx] of edges) {
			violations.push(
				makeViolation({
					frame,
					element,
					rule: 'clipping',
					code,
					severity: 'error',
					message: `元素超出画框${edgeName}边界 ${formatPx(overshootPx)}，会被裁切`,
					metrics: {overshootPx, edge: edgeName},
				}),
			);
		}
	}

	return violations;
};
