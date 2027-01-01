import {contrastRatioBetween} from '../color';
import {makeViolation} from '../make-violation';
import type {
	CompositionInfo,
	FrameMeasurement,
	ReadabilityOptions,
	Violation,
} from '../types';

/**
 * 可读性 (readability), per-frame part: font size and contrast. The
 * cross-frame dwell-time check lives in {@link checkDwellTime}.
 */
export const checkReadabilityPerFrame = (
	frame: FrameMeasurement,
	composition: CompositionInfo,
	options: ReadabilityOptions | undefined,
): Violation[] => {
	const {minFontSizePx = 16, minContrastRatio = 4.5} = options ?? {};
	const violations: Violation[] = [];

	for (const element of frame.elements) {
		if (element.ignoredRules?.includes('readability')) {
			continue;
		}

		if (element.role !== 'text') {
			continue;
		}

		if (element.fontSize !== undefined && element.fontSize < minFontSizePx) {
			violations.push(
				makeViolation({
					frame,
					element,
					rule: 'readability',
					code: 'font-too-small',
					severity: 'warning',
					message: `字号 ${element.fontSize}px 小于可读下限 ${minFontSizePx}px`,
					metrics: {
						fontSize: element.fontSize,
						minFontSizePx,
						compositionHeight: composition.height,
					},
				}),
			);
		}

		if (element.color && element.backgroundColor) {
			const ratio = contrastRatioBetween(
				element.color,
				element.backgroundColor,
			);
			if (ratio !== null && ratio < minContrastRatio) {
				violations.push(
					makeViolation({
						frame,
						element,
						rule: 'readability',
						code: 'low-contrast',
						severity: 'warning',
						message: `文字与背景对比度 ${ratio.toFixed(2)} 低于 ${minContrastRatio}`,
						metrics: {
							contrastRatio: Number(ratio.toFixed(2)),
							minContrastRatio,
							color: element.color,
							backgroundColor: element.backgroundColor,
						},
					}),
				);
			}
		}
	}

	return violations;
};

/**
 * 可读性 (readability), cross-frame part: dwell time. A text element that is
 * visible for fewer than `minVisibleFrames` frames is flagged as too short to
 * read. Elements are matched across frames by their stable `id`.
 */
export const checkDwellTime = (
	frames: FrameMeasurement[],
	composition: CompositionInfo,
	options: ReadabilityOptions | undefined,
): Violation[] => {
	if (frames.length < 2) {
		// Dwell time cannot be judged from a single sampled frame.
		return [];
	}

	// `minVisibleFrames` is expressed in input frames: an element must appear in
	// at least this many of the provided frames to be considered "long enough".
	// The default is half a second of real frames converted to the sampled
	// space. The renderer inspects at most 8 frames of a possibly much longer
	// composition, so a persistent element's raw sampled count is far below
	// `fps / 2`; scaling the default by the sampling density keeps persistent
	// text from being falsely flagged as "too brief". Explicit thresholds are
	// honored verbatim (the caller already knows the sampling density).
	const coverage = Math.min(
		1,
		frames.length / Math.max(1, composition.durationInFrames),
	);
	const realMin = Math.max(2, Math.round(composition.fps / 2));
	const defaultMin = Math.max(1, Math.round(realMin * coverage));
	const {minVisibleFrames = defaultMin} = options ?? {};
	const violations: Violation[] = [];

	const seen = new Map<string, {first: FrameMeasurement; count: number}>();

	for (const frame of frames) {
		const visitedThisFrame = new Set<string>();
		for (const element of frame.elements) {
			if (
				element.role !== 'text' ||
				element.ignoredRules?.includes('readability')
			) {
				continue;
			}

			if (visitedThisFrame.has(element.id)) {
				continue;
			}

			visitedThisFrame.add(element.id);
			const existing = seen.get(element.id);
			if (existing) {
				existing.count += 1;
			} else {
				seen.set(element.id, {first: frame, count: 1});
			}
		}
	}

	for (const [id, {first, count}] of seen) {
		if (count >= minVisibleFrames) {
			continue;
		}

		// Find the element object in the first frame for coordinates + text.
		const element = first.elements.find((e) => e.id === id);
		if (!element) {
			continue;
		}

		violations.push(
			makeViolation({
				frame: first,
				element,
				rule: 'readability',
				code: 'dwell-too-short',
				severity: 'warning',
				message: `文字仅停留 ${count} 帧（不足 ${minVisibleFrames} 帧），可能来不及阅读`,
				metrics: {
					visibleFrames: count,
					minVisibleFrames,
				},
				affectedFrames: count,
			}),
		);
	}

	return violations;
};
