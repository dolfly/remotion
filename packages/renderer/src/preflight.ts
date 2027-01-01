import {
	collectFrameMeasurements,
	PreflightError,
	runPreflight,
} from '@remotion/preflight';
import type {FrameMeasurement, PreflightSettings} from '@remotion/preflight';
import type {Page} from './browser/BrowserPage';
import type {LogLevel} from './log-level';
import {puppeteerEvaluateWithCatch} from './puppeteer-evaluate';
import {seekToFrame} from './seek-to-frame';

type PreflightComposition = {
	width: number;
	height: number;
	fps: number;
	durationInFrames: number;
};

type RunPreflightOnPageOptions = {
	page: Page;
	composition: PreflightComposition;
	frames: number[];
	preflight: PreflightSettings;
	timeoutInMilliseconds: number;
	indent: boolean;
	logLevel: LogLevel;
};

/**
 * Collect DOM measurements for the given frames and run the preflight rules.
 * Throws {@link PreflightError} when the composition fails the check, so the
 * render is rejected before a single frame is encoded.
 */
export const runPreflightOnPage = async ({
	page,
	composition,
	frames,
	preflight,
	timeoutInMilliseconds,
	indent,
	logLevel,
}: RunPreflightOnPageOptions): Promise<void> => {
	const measurements: FrameMeasurement[] = [];

	for (const frame of frames) {
		await seekToFrame({
			frame,
			videoEnabled: true,
			audioEnabled: false,
			page,
			timeoutInMilliseconds,
			indent,
			logLevel,
			attempt: 0,
		});

		const {value} = await puppeteerEvaluateWithCatch<FrameMeasurement>({
			pageFunction: collectFrameMeasurements,
			args: [frame, composition.fps],
			frame,
			page,
			timeoutInMilliseconds,
		});
		measurements.push(value);
	}

	const report = runPreflight({
		composition: {
			width: composition.width,
			height: composition.height,
			fps: composition.fps,
			durationInFrames: composition.durationInFrames,
		},
		frames: measurements,
		...preflight,
	});

	if (!report.passed) {
		throw new PreflightError(report);
	}
};
