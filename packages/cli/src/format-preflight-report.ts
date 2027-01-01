import type {PreflightReport, Violation} from '@remotion/renderer';

const severityLabel = (severity: Violation['severity']): string =>
	severity === 'error' ? 'error' : 'warning';

const formatRect = (violation: Violation): string => {
	const {left, top, width, height} = violation.coordinates;
	return `rect(left=${left}, top=${top}, width=${width}, height=${height})`;
};

const formatMetricValue = (value: number | string): number | string =>
	typeof value === 'number' ? Math.round(value * 100) / 100 : value;

const formatMetrics = (violation: Violation): string => {
	const entries = Object.entries(violation.metrics);
	if (entries.length === 0) {
		return '';
	}

	return ` metrics: ${entries
		.map(([key, value]) => `${key}=${formatMetricValue(value)}`)
		.join(', ')}`;
};

export const formatPreflightViolation = (
	violation: Violation,
	index: number,
): string => {
	return [
		`  ${index + 1}. [${severityLabel(violation.severity)}] ${violation.rule}:${violation.code}`,
		`     element: ${violation.elementId}`,
		`     frame: ${violation.frame} (t=${violation.timeInSeconds.toFixed(2)}s)`,
		`     ${formatRect(violation)}${formatMetrics(violation)}`,
		`     ${violation.message}`,
	].join('\n');
};

export const formatPreflightReport = (report: PreflightReport): string => {
	const count = report.violations.length;
	const header = `Preflight failed: ${count} violation${
		count === 1 ? '' : 's'
	} found. Encoding was rejected.`;

	return [
		header,
		'',
		...report.violations.map((violation, index) =>
			formatPreflightViolation(violation, index),
		),
	].join('\n');
};
