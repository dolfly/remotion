# FORKING.md — dolfly/remotion

Upstream: `remotion-dev/remotion`.

## 1. 分支模型

- `main` 是集成分支：同时收上游同步（上游 PR 经 fork sync / merge 进入）与本 fork 自有 PR。
- 功能分支命名 `<issue>-<代号>-<slug>`（例 `DO-899-GO-release-workflow`）。
- 上游同步留痕：每次同步记录 `git merge-base main remotion-dev/main` 得到的对齐 sha
  （逐卡记录，见 L1 R-B5）。最近一次已知上游基线：`6284293f88`（merge PR #15133）。

## 2. 自有发版号规则（L1 R-B3）

- 形态：`v<上游版本>-fix.<N>`（例 `v4.0.553-fix.1`），`N` 每次自有发版递增。
- 禁止四段数字版本；禁止浮动 tag（`latest` / `dev` / 分支名）。
- fork 不持有 `@remotion/*` npm 命名空间，也不对外 npm 发布；自有发版一律是
  GitHub Release 资产（构建产物 tarball + sha256），不做 npm publish。

## 3. 发布流程（四步）

1. **合入**：改动经 PR 合入 `main`（作者不自合，L1 R-C3）。
2. **打 tag**：指向要发布的 commit：
   ```bash
   git fetch origin --prune
   git tag v4.0.553-fix.1 <target-sha>
   git push origin v4.0.553-fix.1
   ```
3. **CI 产出**：`.github/workflows/release.yml` 由 `v*-fix.*` tag 触发（R-G5），
   全量 `bunx turbo run make` 构建后，把各 `packages/*/dist` + `package.json` +
   `MANIFEST.txt` 打成 `remotion-<tag>.tgz`，计算 sha256，并作为 GitHub Release 资产上传。
4. **核验**：确认发布 run 全绿，记录版本三要素（L1 R-A4）：
   - 产物标识：`v4.0.553-fix.1` + `remotion-v4.0.553-fix.1.tgz` 的 sha256
   - 本仓提交：目标 commit（合并 commit）
   - 上游基线：`git merge-base <commit> remotion-dev/main`

## 4. 回滚

- 回滚点 = 上一版 tag + 其 `remotion-<prev-tag>.tgz`（含 sha256）。
- 回滚动作 = 重新消费上一版 tarball，禁止在目标环境从源码重建（L1 R-A2）。

## 5. 手动触发兜底

若 tag 打在一个早于本 workflow 合入的 commit 上导致未被触发，可手动：
`gh workflow run release.yml -f tag=v4.0.553-fix.1`（对当前 `main` HEAD 建 Release）。
