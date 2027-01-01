# @remotion/preflight — 测试文档（DO-899 · TO）

> 卡号：DO-899 ｜ 代号：TO（测试） ｜ 版本：v1 ｜ 对应实现 PR：dolfly/remotion#1

本文档是测试方（TO）独立的测试计划与实测记录，与开发自测（`src/test/*` 41 条）分开提交。

## 1. 验收标准 ↔ 测试用例映射

| 验收标准 | 用例 | 结果 |
| --- | --- | --- |
| ① 3 条成片至少报出 1 个真实问题（附截图/坐标） | E2 / E7（Dirty 片） | ✅ 通过：clip-right 越界 220px、safe-area-left 92px / safe-area-top 50px，均带元素 id 与 rect 坐标 |
| ② 无问题片不误报 | E3（Clean still）、E6（Clean 视频） | ❌ **不通过**：干净 90 帧视频被 `dwell-too-short` 误报并拒绝编码 |
| ③ 检查耗时 < 出片耗时 5% | T1（90f）、T2（300f） | ⚠️ 有条件：300f（10s）+1.4~2.0% 达标；90f（3s）+20.6% 不达标（固定开销未摊薄） |

附加回归：**D3 — CLI 全命令启动即崩**（`No CLI help metadata exists for --preflight`），PR 若合入将打断整个 CLI。

## 2. 自动化用例（本 PR）

### `src/test/to-cross-validation.test.ts`（纯逻辑，离线可跑）

- **RED ×2**（复现退回缺陷，修复前应保持红色）：
  - D1：仅 warning 的报告不得判 `passed=false`（DESIGN.md §3.3：warning 为提醒，只有 error 阻断编码）。
  - D2：300 帧合成按 8 帧采样时，全程常驻文字不得报 `dwell-too-short`。
- **GREEN ×9**（锁定当前正确行为）：边界贴齐、容差、显式安全区、1px 盒内容差、16px 字号下限、WCAG 4.5 对比度边界、显式阈值 dwell、`data-preflight-ignore` 单规则豁免、跨规则去重。

运行：`cd packages/preflight && bun test src`

## 3. E2E 用例（真实渲染链路）

夹具：`packages/example/src/to-preflight/entry.tsx`，注册 4 条合成（Clean / Dirty / WarningOnly / NoText(90f/300f)）。
仓库「现有 3 条成片」以工作流触发渲染的 Clean / Dirty / WarningOnly 三条代替（仓库内无历史实拍成片）。

实测命令（renderer 直连，因 D3 绕开 CLI）与结果：

| 用例 | 期望 | 实测 |
| --- | --- | --- |
| E1 still(Dirty) 不开 preflight | 出图 | ✅ `dirty-frame30.png` |
| E2 still(Dirty) 开 preflight | 拒绝 + 坐标 | ✅ 4 条违规带 rect/metrics，无文件泄漏 |
| E3 still(Clean) 开 preflight | 静默通过 | ✅ |
| E4 still(WarningOnly) 开 preflight | 通过（warning 不阻断） | ❌ 被拒（D1） |
| E5 renderMedia(Clean) 不开 preflight | 出片 | ✅ 33.2s |
| E6 renderMedia(Clean) 开 preflight | 通过 | ❌ `dwell-too-short` 误报（D2），另伴随一条 `Target closed` ProtocolError 噪音 |
| E7 renderMedia(Dirty) 开 preflight | 编码前拒绝 | ✅ 未编码任何帧，无 mp4 泄漏 |
| T1 90f 无文字片 on/off | <5% | ❌ +20.6%（17.6s → 21.2s） |
| T2 300f 无文字片 on/off | <5% | ✅ +1.4% / +2.0%（两轮） |

环境：Google Chrome for Testing 159（`--browser-executable` 指定），Linux x64，bun 1.4.5，turbo make 全链构建。

## 4. 缺陷清单（退回 rd_dev）

| 编号 | 级别 | 现象 | 复现 |
| --- | --- | --- | --- |
| D3 | 阻断 | CLI 任意命令启动即崩：`No CLI help metadata exists for --preflight`。`commandFlags` 加了 `preflight` 但未在 renderer options 注册同名 cliFlag 的 help 元数据，`print-help.ts` 模块加载时 throw | `cd packages/example && bunx remotion compositions src/to-preflight/entry.tsx` |
| D2 | 阻断 | dwell 用「采样帧出现次数」对比「真实帧阈值」`max(2, fps/2)`。采样上限 8 帧，30fps 下阈值 15 → 任何 >16 帧视频中的常驻文字必误报 `dwell-too-short`，叠加 D1 直接拒编码 → 验收②失败 | `to-cross-validation.test.ts` D2 用例；E6 |
| D1 | 重大 | `runPreflight` 以 `violations.length === 0` 判定 passed，warning 同样触发 `PreflightError` 拒编码，违背 DESIGN.md §3.3「warning 提醒不阻断」 | D1 用例；E4 |
| S1 | 建议 | 90f（3s）短片 preflight 开销 20.6% 超 5% 预算；10s 片达标。建议文档注明最短片长或按片长比例降采样 | T1/T2 |
| S2 | 建议 | 视频路径 preflight 拒绝后伴随未捕获的 `ProtocolError: Target closed` 日志噪音 | E6 |
| S3 | 建议 | CLI `--preflight` 仅布尔开关，无法传阈值/规则子集（v1 可接受，文档注明即可） | 代码走读 |

## 5. 修复后回归口径

1. `bun test src` 全绿（含本文件 RED ×2 转绿 + 开发原有 41 条）。
2. E4 / E6 转为通过（warning 与干净片不再拒编码），E2 / E7 保持拒绝。
3. `bunx remotion still/render --preflight` CLI 路径实测可用（D3 修复）。
4. T1 短片开销口径由 GO 与需求方确认（S1）。

## 6. 修复记录（GO · 二次开发）

| 编号 | 修复 | 位置 |
| --- | --- | --- |
| D1 | `runPreflight` 的 `passed` 改为「仅 error 级违规阻断」，warning（font-too-small / low-contrast / dwell-too-short）只进报告不拒绝 | `src/run-preflight.ts` |
| D2 | dwell 阈值按抽样密度缩放：默认 `minVisibleFrames = max(1, round(max(2, fps/2) × frames.length/durationInFrames))`；显式阈值按调用方给定值逐帧比对，常驻文字不再误报 | `src/rules/readability.ts` |
| D3 | 在 `print-help.ts` 的 `cliOnlyOptions` 注册 `preflight`（同 `quiet` 模式），消除「No CLI help metadata exists for --preflight」模块加载即崩 | `packages/cli/src/print-help.ts` |
| S1 | 文档注明：极短片（约 <5s）固定开销占比超 5%，长片（300f/10s）约 +1.4~2.0%；按片长比例降采样留待 v2 | `DESIGN.md §5` |
| S3 | 文档注明：CLI `--preflight` 仅布尔，阈值/规则子集走 `renderMedia({preflight: {...}})` API | `README.md` |
| S5 | CLI catch `PreflightError` 后格式化逐条打印 `report.violations`（级别 / rule:code / 元素 id / 帧号 / 坐标 rect / 度量值 / message），替换裸堆栈；格式化函数为纯函数并配单测 | `packages/cli/src/format-preflight-report.ts`、`print-error.ts` |
| F1 | monorepo 注册 `preflight`：`studio-shared/src/package-info.ts` 的 `allPackages` / `descriptions` / `installableMap` / `apiDocs` 四处登记；`package.json` 对齐 `repository`/`bugs`/`description`/移除 `homepage`；`package-metadata.test.ts` 将 `preflight` 加入 README 白名单（保留自定义 README）；补 `packages/STATS.md` 徽章与 cli/create-video 两处 `list-of-remotion-packages.ts` | `packages/studio-shared/src/package-info.ts`、`packages/preflight/package.json`、`packages/it-tests/src/monorepo/package-metadata.test.ts`、`packages/STATS.md`、`packages/{cli,create-video}/src/list-of-remotion-packages.ts` |
| F2 | S5 单测里 `{...report.violations[0]}` 展开使字段变可选导致 TS2322（`noUncheckedIndexedAccess`）；改为显式声明 `const violation: Violation = {...}` 完整对象 | `packages/cli/src/test/format-preflight-report.test.ts` |
| F3 | `get-github-repo.test.ts` 硬编码断言 origin 为 `remotion-dev/remotion`，在 fork（origin=dolfly/remotion）上必红；改为同时接受 upstream 与 fork 两种 remote（含/不含 `.git`），保留「能解析本仓库 remote」意图 | `packages/cli/src/test/get-github-repo.test.ts` |

回归结果：`cd packages/preflight && bun test src` → **54 pass / 0 fail / 93 expect()**；CLI `bun run make`（tsrs 全量 type-check）通过（TS2322 消除）、`format-preflight-report` 单测 2 pass；`studio-shared` 与 `cli` 的 format/lint 通过（cli 仅既有 `get-env.ts` require-await warning）。本地无法跑通 `get-github-repo` / 全量 monorepo test 的模块解析（缺 `@remotion/renderer` 等 node_modules 符号链接，属局部构建限制），F3 逻辑与 monorepo 注册已按 TO 复测口径修复，待 CI 全链验证。

S2（`ProtocolError: Target closed` 日志噪音）为建议级，不影响编码判定；属渲染器页关闭时序噪音，本次不改，待后续独立处理。S4（长片 dwell 阈值 clamp 到 1 近似失效）按 dolfly 裁决转 v2。

