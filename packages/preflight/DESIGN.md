# @remotion/preflight — 出片前体检设计文档

> 卡号：DO-899 ｜ 代号：GO（研发） ｜ 版本：v1

## 1. 背景与目标

OpenDirector 的 `motion inspect` 能在出片前报出缺字体、溢出、空帧等问题，坏片不靠人眼挑。
Remotion 产物目前没有等价的前置检查。本包把「出片前体检」落地为 Remotion 前置 lint：

- **裁切（clipping）**：元素被画框切掉。
- **溢出（overflow）**：文字出安全区 / 文字在自身容器内被裁掉。
- **可读性（readability）**：字号过小、对比度过低、停留时长过短。

三类检查都在**编码前**拦住：前置门失败即拒绝编码（throw），不产出坏片。

## 2. 总体架构

```
渲染页面(DOM) ──collectFrameMeasurements()──▶ FrameMeasurement[]
                                                    │
                                                    ▼
                                        runPreflight(纯逻辑，零依赖)
                                                    │
                                                    ▼
                                        PreflightReport{violations[]}
                                                    │
                              passed=false ──▶ PreflightError ──▶ 拒绝编码
                              passed=true  ──▶ 继续出片
```

- `src/browser/collect.ts`：在浏览器内跑的**可序列化函数**（用 `toString()` 注入页面），负责把 DOM
  几何信息收集成测量数据。它不依赖任何闭包，只在页面里读 `getBoundingClientRect()`、
  `getComputedStyle()` 与滚动尺寸。
- `src/rules/*`、`src/run-preflight.ts`、`src/color.ts`：**纯逻辑核心**，零运行时依赖，可离线单测。
- 接入点：`@remotion/renderer` 的 `renderStill` / `renderMedia`，以及 CLI 的 `--preflight` 开关。

分层的目的是让「判定规则」与「浏览器采集」解耦：规则可脱离浏览器单测（本次自测即基于此），
采集器可被渲染器 / CLI / 未来的服务端采集复用。

## 3. 检查规则定义

### 3.1 裁切 clipping（severity: error）

对每个元素，用 `rect`（`getBoundingClientRect`，视口坐标 = 画布坐标）与画布尺寸比较：

- 任意一条边超出画布边界 → 按边报一条（`clip-left / clip-top / clip-right / clip-bottom`），
  携带越界像素 `overshootPx`。
- 元素**完全**在画布外（`allowFullyOutside` 默认 `true` 时忽略）→ 不报，因为入场/出场动画
  天然有完全离屏的元素，报了就是误报。
- `tolerancePx` 默认 `0`，可放宽到 1px 吸收亚像素误差。

### 3.2 溢出 overflow（severity: error）

两个子检查：

1. **文字出安全区**（`safe-area-*`）：只对 `role === 'text'` 生效。安全区默认按
   `safeAreaFraction = 0.05`（广播安全边距 5%）由画布尺寸推导，也可用 `safeArea` 显式给定
   px 内边距。文字 `rect` 越过安全区即报，携带 `overshootPx`。
2. **文字在自身容器内被裁**（`box-overflow`）：`scrollWidth > clientWidth` 或
   `scrollHeight > clientHeight`（超出 `boxOverflowTolerancePx`，默认 1px）即报。这捕获
   `overflow: hidden` / 单行截断导致的文字丢失。

### 3.3 可读性 readability（severity: warning）

1. **字号过小**（`font-too-small`）：`fontSize < minFontSizePx`（默认 16）。
2. **对比度过低**（`low-contrast`）：按 WCAG 2.x 计算文字色与有效背景色的对比度，低于
   `minContrastRatio`（默认 4.5，AA 正文）即报。背景色向上解析到第一个非透明背景的祖先，
   前景带 alpha 时先合成到背景上再算。
3. **停留过短**（`dwell-too-short`）：跨帧聚合，文字元素可见帧数 < `minVisibleFrames`
   （默认 `max(2, fps/2)`，即半秒）即报。单帧采样时无法判断，自动跳过。
   `minVisibleFrames` 以**真实帧**计；当入参 `frames` 只是成片的一个抽样（渲染器为控耗时至多采 8 帧）时，
   按抽样密度 `frames.length / durationInFrames` 把采样命中数换算回估算真实帧再比对，避免常驻文字
   被误报为「停留过短」（采样帧数远低于真实帧阈值）。

判定为 warning 而非 error 的原因是字号/对比/停留都带有设计取舍，作为提醒交给人工或上层
策略决定是否阻断；裁切/溢出是明确的坏片，直接 error 阻断。**前置门的 `passed` 只取决于是否
存在 error 级违规：warning 级（font-too-small / low-contrast / dwell-too-short 等）只会
进报告，不会拒绝编码。**

## 4. 元素采集与稳定 id

采集器只收集「有意义」的盒子，避免装饰性包裹层造成误报：

- 带 `data-preflight-id` 或 `data-preflight` 的元素（作者显式标记）。
- 有直接非空文本节点的叶子（`role = text`）。
- 替换型媒体 `img / video / canvas`（`media`）与 `svg`（`shape`）。

稳定 id 策略（跨帧匹配，供 dwell 检查使用）：

- `data-preflight-id` 优先；
- 文本元素回退到 `text:<内容前 50 字符>`；
- 媒体回退到 `media:<tag>:<src 前 80 字符>`。

opt-out 约定：`data-preflight-ignore="clipping overflow"`（空格分隔）可对单个元素关闭某条规则，
用于作者明确知道自己在做什么（例如故意出血的底图）。

## 5. 抽样与耗时控制

验收要求「检查耗时 < 出片耗时的 5%」。策略：

- 单帧（still）：只测这一帧。
- 视频：`pickSampleFrames` 在 `framesToRender` 上均匀取至多 `DEFAULT_MAX_SAMPLE_FRAMES = 8`
  帧（含首尾），采样帧数固定有上界，检查成本与片长解耦；对常见短剧（数十秒）远小于 5%。
  每个采样帧只多一次 `evaluate`，不再走 ffmpeg 编码。

  已知边界：固定开销（起页 + 8 次 seek/evaluate）在极短片（如 3s/90f）上占比约 20%，超过 5%
  预算；长片（如 10s/300f）实测约 +1.4%~+2.0%。建议对 <5s 的成片接受较高的相对开销，或按
  片长比例降低采样帧数（留待 v2 按需求方口径收敛）。

## 6. 前置门接入点

| 入口 | 行为 |
| --- | --- |
| `renderStill({preflight})` | 在 `seekToFrame` 之后、截图之前采集并判定；不通过抛 `PreflightError`。 |
| `renderMedia({preflight})` | 在帧池分配后、进入编码循环前，用专用页面对采样帧采集并判定；不通过抛 `PreflightError`，尚未编码任何帧。 |
| CLI `remotion render --preflight` / `remotion still --preflight` | 透传 `preflight`，失败时打印报告并退出非零。 |

`preflight` 取值：`true`（全规则默认阈值）、`PreflightOptions`（自定义规则/阈值）。

## 7. 误报控制与自测

- 纯逻辑核心全部表驱动单测（本次 41 条通过）：三类规则的命中 / 边界 / opt-out / 容差、
  对比度算法、跨帧去重、抽样。测试直接 import 规则模块，不依赖浏览器，`bun test src` 离线可跑。
- 完整 browser 链路（真实渲染页面采集 → 判定 → 拒绝编码）由 `rd_test`（TO）对 3 条成片实测。

## 8. 已知局限

- dwell 检查依赖跨帧稳定 id，无 `data-preflight-id` 时回退到文本内容近似匹配，复杂同文案
  场景可能合并计数。
- 对比度只支持 hex / rgb(a) / 少量关键字；`hsl` 等未解析时跳过该条（不误报）。
- 画布外故意的装饰性出血若未加 `data-preflight-ignore`，会被裁切规则命中——这是预期行为，
  作者用 opt-out 标注即可。
