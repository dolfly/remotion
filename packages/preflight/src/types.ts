/**
 * Core, dependency-free types for the Remotion preflight lint.
 *
 * The lint works on "measurements" collected from a rendered page (or from any
 * other source that can describe where elements are). Keeping the core free of
 * runtime dependencies makes it unit-testable without a browser and reusable by
 * the renderer, the CLI and any future collector.
 */

export type Rect = {
	left: number;
	top: number;
	width: number;
	height: number;
};

export type ElementRole = 'text' | 'media' | 'shape' | 'other';

export type ElementMeasurement = {
	/**
	 * Stable identifier of the element across frames. The browser collector
	 * derives it from `data-preflight-id` when present, otherwise from a
	 * best-effort DOM path. Cross-frame checks (dwell time) rely on this id.
	 */
	id: string;
	role: ElementRole;
	/** Bounding box in viewport (composition) coordinates. */
	rect: Rect;
	/** Trimmed visible text, only for `role === 'text'`. */
	text?: string;
	/** Computed font-size in px, only meaningful for text. */
	fontSize?: number;
	/** Computed font-weight (100..900). */
	fontWeight?: number;
	/** Computed `color` (e.g. `rgb(255, 255, 255)`). */
	color?: string;
	/** Computed `background-color` (may be `rgba(0, 0, 0, 0)`). */
	backgroundColor?: string;
	/** Computed opacity (0..1). */
	opacity?: number;
	/** `scrollWidth`, for detecting text clipped inside its own box. */
	scrollWidth?: number;
	/** `scrollHeight`, for detecting text clipped inside its own box. */
	scrollHeight?: number;
	/** `clientWidth`, for detecting text clipped inside its own box. */
	clientWidth?: number;
	/** `clientHeight`, for detecting text clipped inside its own box. */
	clientHeight?: number;
	/**
	 * Rules the author opted this element out of, read from the
	 * `data-preflight-ignore` attribute (space separated, e.g. "clipping").
	 */
	ignoredRules?: string[];
};

export type FrameMeasurement = {
	frame: number;
	timeInSeconds: number;
	elements: ElementMeasurement[];
};

export type CompositionInfo = {
	width: number;
	height: number;
	fps: number;
	durationInFrames: number;
};

export type RuleId = 'clipping' | 'overflow' | 'readability';

export type Severity = 'error' | 'warning';

export type Violation = {
	rule: RuleId;
	/** Stable sub-check identifier, e.g. `clip-right`, `font-too-small`. */
	code: string;
	severity: Severity;
	/** Frame where the violation was first observed. */
	frame: number;
	timeInSeconds: number;
	elementId: string;
	message: string;
	/** Offending box, so the report can be rendered as a screenshot overlay. */
	coordinates: Rect;
	/** Measured values that justify the violation. */
	metrics: Record<string, number | string>;
	/** How many sampled frames exhibited this violation (dwell = frames seen). */
	affectedFrames: number;
};

export type PreflightReport = {
	passed: boolean;
	checkedFrames: number;
	checkedElements: number;
	violations: Violation[];
};

export type ClippingOptions = {
	/** Sub-pixel tolerance in px; boxes overshooting by less are ignored. */
	tolerancePx?: number;
	/**
	 * Fully off-screen elements are ignored by default (common for entrance /
	 * exit animations). Set to `false` to flag them as warnings.
	 */
	allowFullyOutside?: boolean;
};

export type SafeArea = {
	top: number;
	bottom: number;
	left: number;
	right: number;
};

export type OverflowOptions = {
	/**
	 * Explicit safe-area insets in px. When omitted, they are derived from
	 * `safeAreaFraction` (broadcast-style title-safe margin).
	 */
	safeArea?: SafeArea;
	/** Fraction of the composition size used for the safe area. Default 0.05. */
	safeAreaFraction?: number;
	/** px tolerance for text clipped inside its own scroll box. Default 1. */
	boxOverflowTolerancePx?: number;
};

export type ReadabilityOptions = {
	/** Minimum font size in px. Default 16. */
	minFontSizePx?: number;
	/** Minimum WCAG contrast ratio. Default 4.5 (AA normal text). */
	minContrastRatio?: number;
	/**
	 * Minimum number of frames a text element must be visible. Defaults to
	 * half a second worth of frames (`Math.max(2, fps / 2)`).
	 */
	minVisibleFrames?: number;
};

export type PreflightOptions = PreflightSettings & {
	composition: CompositionInfo;
	frames: FrameMeasurement[];
};

export type PreflightSettings = {
	/** Rules to run; defaults to all three. */
	rules?: RuleId[];
	clipping?: ClippingOptions;
	overflow?: OverflowOptions;
	readability?: ReadabilityOptions;
};

export const ALL_RULES: RuleId[] = ['clipping', 'overflow', 'readability'];
