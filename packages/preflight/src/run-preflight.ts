import {checkClipping} from './rules/clipping';
import {checkOverflow} from './rules/overflow';
import {checkDwellTime, checkReadabilityPerFrame} from './rules/readability';
import {
	ALL_RULES,
	type PreflightOptions,
	type PreflightReport,
	type Violation,
} from './types';

const dedupeKey = (violation: Violation) =>
	`${violation.rule}:${violation.elementId}:${violation.code}`;

/**
 * Fold violations that repeat across frames (e.g. a persistent low-contrast
 * text) into a single entry keyed by rule + element + code, keeping the first
 * occurrence's frame/coordinates and counting how many frames were affected.
 */
const dedupeViolations = (violations: Violation[]): Violation[] => {
	const byKey = new Map<string, Violation>();

	for (const violation of violations) {
		const key = dedupeKey(violation);
		const existing = byKey.get(key);
		if (!existing) {
			byKey.set(key, {...violation});
			continue;
		}

		if (violation.frame < existing.frame) {
			const {frame, timeInSeconds, coordinates} = violation;
			existing.frame = frame;
			existing.timeInSeconds = timeInSeconds;
			existing.coordinates = coordinates;
		}

		existing.affectedFrames += violation.affectedFrames;
	}

	return [...byKey.values()].sort((a, b) => {
		if (a.frame !== b.frame) {
			return a.frame - b.frame;
		}

		if (a.rule !== b.rule) {
			return a.rule.localeCompare(b.rule);
		}

		return a.elementId.localeCompare(b.elementId);
	});
};

export const runPreflight = (options: PreflightOptions): PreflightReport => {
	const {composition, frames, rules = ALL_RULES} = options;
	const enabled = new Set(rules);
	const violations: Violation[] = [];

	for (const frame of frames) {
		if (enabled.has('clipping')) {
			violations.push(...checkClipping(frame, composition, options.clipping));
		}

		if (enabled.has('overflow')) {
			violations.push(...checkOverflow(frame, composition, options.overflow));
		}

		if (enabled.has('readability')) {
			violations.push(
				...checkReadabilityPerFrame(frame, composition, options.readability),
			);
		}
	}

	if (enabled.has('readability')) {
		violations.push(
			...checkDwellTime(frames, composition, options.readability),
		);
	}

	const uniqueViolations = dedupeViolations(violations);
	const checkedElements = frames.reduce(
		(sum, frame) => sum + frame.elements.length,
		0,
	);

	return {
		// Only error-severity violations block encoding. Warning-severity
		// violations (font-too-small, low-contrast, dwell-too-short, ...) are
		// advisories for the author/upper layer and never reject a render.
		passed: !uniqueViolations.some((v) => v.severity === 'error'),
		checkedFrames: frames.length,
		checkedElements,
		violations: uniqueViolations,
	};
};
