import type {
	CompositionInfo,
	ElementMeasurement,
	FrameMeasurement,
	Rect,
} from '../types';

export const composition = (
	overrides: Partial<CompositionInfo> = {},
): CompositionInfo => ({
	width: 1920,
	height: 1080,
	fps: 30,
	durationInFrames: 90,
	...overrides,
});

export const rect = (
	left: number,
	top: number,
	width: number,
	height: number,
): Rect => ({left, top, width, height});

export const element = (
	overrides: Partial<ElementMeasurement> = {},
): ElementMeasurement => ({
	id: 'el-1',
	role: 'text',
	rect: rect(0, 0, 100, 40),
	...overrides,
});

export const frame = (
	frameNumber: number,
	elements: ElementMeasurement[],
	fps = 30,
): FrameMeasurement => ({
	frame: frameNumber,
	timeInSeconds: frameNumber / fps,
	elements,
});
