import type {PreflightReport} from './types';

/**
 * Thrown by the pre-render gate when the composition fails the preflight.
 * Carries the full report so callers (CLI / renderer) can print or dump it.
 */
export class PreflightError extends Error {
	public readonly report: PreflightReport;

	public constructor(report: PreflightReport) {
		const count = report.violations.length;
		super(
			`Preflight failed: ${count} violation${count === 1 ? '' : 's'} found. Encoding was rejected.`,
		);
		this.name = 'PreflightError';
		this.report = report;
	}
}
