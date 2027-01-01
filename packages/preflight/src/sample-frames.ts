export type SampleFramesOptions = {
	/** Frames actually scheduled for rendering. */
	framesToRender: number[];
	/** Maximum number of frames to inspect. */
	maxFrames: number;
};

/**
 * Pick a bounded, evenly-spread set of frames to inspect so the preflight
 * stays a small fraction of the render cost (acceptance: < 5% of render time).
 */
export const pickSampleFrames = ({
	framesToRender,
	maxFrames,
}: SampleFramesOptions): number[] => {
	if (framesToRender.length === 0) {
		return [];
	}

	if (framesToRender.length <= maxFrames) {
		return [...framesToRender];
	}

	const result: number[] = [];
	const lastIndex = framesToRender.length - 1;
	for (let i = 0; i < maxFrames; i++) {
		const index = Math.round((lastIndex * i) / (maxFrames - 1));
		const frame = framesToRender[index];
		if (!result.includes(frame)) {
			result.push(frame);
		}
	}

	return result;
};

export const DEFAULT_MAX_SAMPLE_FRAMES = 8;
