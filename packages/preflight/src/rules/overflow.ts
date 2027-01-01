import {formatPx, makeViolation} from '../make-violation';
import type {
	CompositionInfo,
	FrameMeasurement,
	OverflowOptions,
	SafeArea,
	Violation,
} from '../types';

const resolveSafeArea = (
	composition: CompositionInfo,
	options: OverflowOptions | undefined,
): SafeArea => {
	if (options?.safeArea) {
		return options.safeArea;
	}

	const fraction = options?.safeAreaFraction ?? 0.05;
	return {
		top: composition.height * fraction,
		bottom: composition.height * fraction,
		left: composition.width * fraction,
		right: composition.width * fraction,
	};
};

/**
 * 溢出 (overflow): text escaping the safe area (broadcast-style title-safe
 * margin) or text clipped inside its own scroll box.
 */
export const checkOverflow = (
	frame: FrameMeasurement,
	composition: CompositionInfo,
	options: OverflowOptions | undefined,
): Violation[] => {
	const {boxOverflowTolerancePx = 1} = options ?? {};
	const safeArea = resolveSafeArea(composition, options);
	const violations: Violation[] = [];

	for (const element of frame.elements) {
		if (element.ignoredRules?.includes('overflow')) {
			continue;
		}

		const isText = element.role === 'text';
		if (isText) {
			const {left, top} = element.rect;
			const right = left + element.rect.width;
			const bottom = top + element.rect.height;
			const safeRight = composition.width - safeArea.right;
			const safeBottom = composition.height - safeArea.bottom;

			const edges: Array<[string, string, number]> = [];
			if (left < safeArea.left) {
				edges.push(['safe-area-left', '左', safeArea.left - left]);
			}

			if (top < safeArea.top) {
				edges.push(['safe-area-top', '上', safeArea.top - top]);
			}

			if (right > safeRight) {
				edges.push(['safe-area-right', '右', right - safeRight]);
			}

			if (bottom > safeBottom) {
				edges.push(['safe-area-bottom', '下', bottom - safeBottom]);
			}

			for (const [code, edgeName, overshootPx] of edges) {
				violations.push(
					makeViolation({
						frame,
						element,
						rule: 'overflow',
						code,
						severity: 'error',
						message: `文字超出安全区${edgeName}边界 ${formatPx(overshootPx)}`,
						metrics: {overshootPx, edge: edgeName},
					}),
				);
			}
		}

		const hasBox =
			element.scrollWidth !== undefined &&
			element.clientWidth !== undefined &&
			element.scrollHeight !== undefined &&
			element.clientHeight !== undefined;

		if (hasBox) {
			const overflowX =
				element.scrollWidth! - element.clientWidth! > boxOverflowTolerancePx;
			const overflowY =
				element.scrollHeight! - element.clientHeight! > boxOverflowTolerancePx;

			if (overflowX || overflowY) {
				const extraX = Math.max(0, element.scrollWidth! - element.clientWidth!);
				const extraY = Math.max(
					0,
					element.scrollHeight! - element.clientHeight!,
				);
				violations.push(
					makeViolation({
						frame,
						element,
						rule: 'overflow',
						code: 'box-overflow',
						severity: 'error',
						message: `元素内容溢出自身容器（横向 ${formatPx(extraX)}，纵向 ${formatPx(extraY)}），可能被裁掉`,
						metrics: {overflowX: extraX, overflowY: extraY},
					}),
				);
			}
		}
	}

	return violations;
};
