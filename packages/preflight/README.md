# @remotion/preflight

出片前体检：把 OpenDirector `motion inspect` 那套「出片前体检」做成 Remotion 前置 lint，在编码前
拦住三类坏片：

- **裁切（clipping）** — 元素被画框切掉。
- **溢出（overflow）** — 文字出安全区 / 文字在容器内被裁掉。
- **可读性（readability）** — 字号过小、对比度过低、停留过短。

详细判定规则与阈值见 [DESIGN.md](./DESIGN.md)。

## 用法

### 作为前置门（渲染时拒绝编码）

```ts
import {renderMedia} from '@remotion/renderer';

await renderMedia({
  composition,
  serveUrl,
  codec: 'h264',
  outputLocation: 'out.mp4',
  preflight: true, // 或传入 PreflightOptions 自定义阈值
});
```

不通过时抛出 `PreflightError`，其 `report.violations` 含每条问题（规则、帧、坐标、度量）。

**只有 error 级违规（裁切/溢出）会拒绝编码**；warning 级（字号过小/对比度过低/停留过短）只进报告，
不阻断，作为提醒交给人工或上层策略决定。

CLI 出片时用 `--preflight` 开启：`npx remotion render --preflight ...`（CLI 开关仅布尔，自定义
阈值请走 `renderMedia({preflight: {...}})` API）。

### 离线单测判定逻辑（不依赖浏览器）

```ts
import {runPreflight} from '@remotion/preflight';

const report = runPreflight({
  composition: {width: 1920, height: 1080, fps: 30, durationInFrames: 90},
  frames: [/* FrameMeasurement[]，可由采集器或任意来源提供 */],
});

console.log(report.passed, report.violations);
```

### 元素级约定

- `data-preflight-id="标题"`：给元素一个跨帧稳定 id（dwell 检查依赖）。
- `data-preflight-ignore="clipping overflow"`：对单个元素关闭某条规则（空格分隔）。

## 开发

```bash
cd packages/preflight
bun test src        # 单元测试
bun run lint        # eslint
bun run formatting  # oxfmt
```
