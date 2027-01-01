/**
 * TO acceptance fixtures for DO-899 (rd_test).
 *
 * Three minimal compositions used to acceptance-test the preflight gate
 * end to end through the CLI. Authored by the tester, independent of the
 * developer's own test data.
 *
 * - ToPreflightClean: a well-formed video; the gate must stay silent.
 * - ToPreflightDirty: known clipping + safe-area overflow + tiny font;
 *   the gate must reject and report coordinates.
 * - ToPreflightWarningOnly: only a readability WARNING; per DESIGN.md §3.3
 *   warnings are advisory and must not reject encoding.
 */
import React from 'react';
import {AbsoluteFill, Composition, registerRoot} from 'remotion';

const Clean: React.FC = () => (
	<AbsoluteFill
		style={{
			backgroundColor: 'white',
			justifyContent: 'center',
			alignItems: 'center',
		}}
	>
		<div style={{fontSize: 32, color: '#111111'}}>干净样片：标题在安全区内</div>
	</AbsoluteFill>
);

const Dirty: React.FC = () => (
	<AbsoluteFill style={{backgroundColor: 'white'}}>
		{/* 1. Partially clipped by the right frame edge (overshoot 220px) */}
		<div
			data-preflight-id="hero-img"
			style={{
				position: 'absolute',
				left: 1800,
				top: 300,
				width: 340,
				height: 200,
				background: '#4a90d9',
			}}
		/>
		{/* 2. Text outside the 5% title-safe area (top-left corner) */}
		<div
			data-preflight-id="corner-caption"
			style={{
				position: 'absolute',
				left: 4,
				top: 4,
				fontSize: 24,
				color: '#222222',
			}}
		>
			贴边字幕
		</div>
		{/* 3. Tiny font (readability warning) */}
		<div
			data-preflight-id="fine-print"
			style={{
				position: 'absolute',
				left: 960,
				top: 980,
				fontSize: 10,
				color: '#333333',
			}}
		>
			极小字 10px
		</div>
	</AbsoluteFill>
);

const WarningOnly: React.FC = () => (
	<AbsoluteFill
		style={{
			backgroundColor: 'white',
			justifyContent: 'center',
			alignItems: 'center',
		}}
	>
		<div style={{fontSize: 12, color: '#222222'}}>
			12px 辅助说明文字（warning 级）
		</div>
	</AbsoluteFill>
);

// No text at all: passes every rule; used to isolate the marginal cost of
// the preflight gate on the video path (acceptance criterion 3).
const NoText: React.FC = () => (
	<AbsoluteFill
		style={{
			backgroundColor: 'white',
			justifyContent: 'center',
			alignItems: 'center',
		}}
	>
		<div style={{width: 400, height: 300, background: '#4a90d9'}} />
	</AbsoluteFill>
);

const ToPreflightRoot: React.FC = () => (
	<>
		<Composition
			id="ToPreflightClean"
			component={Clean}
			durationInFrames={90}
			fps={30}
			width={1920}
			height={1080}
		/>
		<Composition
			id="ToPreflightDirty"
			component={Dirty}
			durationInFrames={90}
			fps={30}
			width={1920}
			height={1080}
		/>
		<Composition
			id="ToPreflightWarningOnly"
			component={WarningOnly}
			durationInFrames={90}
			fps={30}
			width={1920}
			height={1080}
		/>
		<Composition
			id="ToPreflightNoText"
			component={NoText}
			durationInFrames={90}
			fps={30}
			width={1920}
			height={1080}
		/>
		<Composition
			id="ToPreflightNoText300"
			component={NoText}
			durationInFrames={300}
			fps={30}
			width={1920}
			height={1080}
		/>
	</>
);

registerRoot(ToPreflightRoot);
