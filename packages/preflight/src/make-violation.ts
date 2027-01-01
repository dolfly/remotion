import type {
	ElementMeasurement,
	FrameMeasurement,
	Rect,
	Severity,
	Violation,
} from './types';

type MakeViolationArgs = {
	frame: FrameMeasurement;
	element: ElementMeasurement;
	rule: Violation['rule'];
	code: string;
	severity: Severity;
	message: string;
	coordinates?: Rect;
	metrics?: Record<string, number | string>;
	affectedFrames?: number;
};

export const makeViolation = ({
	frame,
	element,
	rule,
	code,
	severity,
	message,
	coordinates,
	metrics,
	affectedFrames = 1,
}: MakeViolationArgs): Violation => ({
	rule,
	code,
	severity,
	frame: frame.frame,
	timeInSeconds: frame.timeInSeconds,
	elementId: element.id,
	message,
	coordinates: coordinates ?? element.rect,
	metrics: metrics ?? {},
	affectedFrames,
});

export const formatPx = (v: number) => `${Math.round(v * 100) / 100}px`;
