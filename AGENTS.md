# AGENTS.md · 维护说明

这份仓库是 **1zhixiaoxiaoliang 的公开 AI 个人档案**。目标：让下一个 AI 协作者用最短时间了解其创作习惯、做事风格、做过的事和当前重点。

本文件写给接手维护的人或 AI，也写给未来的自己。

## 先读什么

| 场景 | 按顺序阅读 |
|---|---|
| 第一次协作 | [`AI_PROFILE.md`](AI_PROFILE.md) → [`profile.json`](profile.json) |
| 只想知道现在在做什么 | `AI_PROFILE.md` 的「当前重点」；网页首页的「此刻的重心」 |
| 要改档案 | 本文件 → `profile.json` → `update_profile.py --help` → `test_profile.py` |
| 要看自动同步的数据 | `github_snapshot.json`（快照）；网页「实时动态」区块会直接请求 GitHub public events |

**最新用户要求 > 本档案 > 旧交接。** 档案帮助了解背景，但不能覆盖用户当轮的明确指令。发现档案与现状冲突时，先指出，再按确认结果更新。

## 文件地图

| 文件 | 作用 | 手改？ |
|---|---|---|
| `profile.json` | **唯一内容源**：身份、沟通、习惯、风格、红线、项目、重点、时间线 | 可以，推荐用脚本 |
| `profile.schema.json` | JSON Schema（draft 2020-12），描述字段与枚举 | 字段变更时同步 |
| `github_snapshot.json` | 公开 GitHub 用户 / 仓库 / 事件快照，由脚本生成 | 不要手改 |
| `update_profile.py` | 新增时间线、设置 / 删除当前重点、重建 | 不改 |
| `build_profile.py` | 从数据生成 Markdown、网页、llms.txt、sitemap、robots | 不改 |
| `sync_github.py` | 调用 GitHub 公开 API 更新快照；失败保留旧快照 | 不改 |
| `test_profile.py` | 数据约束、生成物一致性、隐私扫描 | 按需扩展断言 |
| `index.template.html` | 网页骨架，含数据占位符 | 改版时改 |
| `style.css` / `app.js` | 网页样式与渲染 / 实时动态 | 改版时改 |
| `AGENTS.md` | 本说明 | 流程变更时改 |
| `README.md`、`AI_PROFILE.md`、`llms.txt`、`index.html`、`sitemap.xml`、`robots.txt` | 构建产物 | **不要手改** |
| `.github/workflows/sync-profile.yml` | 每小时同步 + 构建 + 校验 + 提交 | 流程变更时改 |

## 内容规则

1. **只写已确认或可公开验证的事实。** 用户明确说过的偏好、做过的事可以记；推测必须标「推测」或「待确认」，不能写成事实。
2. **规划 ≠ 已实装。** 每条时间线用状态区分：`done` / `ongoing` / `planned` / `paused` / `archived`。不要把设想、草案、计划写成已完成；也不要为了好看删掉暂时搁置的事实。
3. **最新要求优先。** 用户改口后，更新相关条目，并保留“方向曾变化”的痕迹（可在 summary 里说明），不要把旧方向当现状。
4. **区分长期偏好与项目现状。** 设计原则可能是长期愿景，具体是否实装以项目当前状态为准，并明确写出边界。
5. **不编造动机和私人信息。** 不写真实姓名、住址、学校、单位、联系方式、账号凭证；不把本地路径、本机用户名、浏览器配置、Cookie、Token 写进仓库。
6. **对 AI 友好。** 每条习惯尽量包括：是什么、怎么配合、关键词。短句优先，避免营销词；不要只写抽象形容词。
7. **链接必须公开可访问且用 `https://`。** 没有公开链接的项目把 `links` 留空数组，不要填内网或本地地址。
8. **状态标签。** 项目状态：`live`（已上线）、`active`（进行中）、`maintained`（持续使用）、`paused`（暂缓）、`archived`（已归档）。时间线状态：`done`、`ongoing`、`planned`、`paused`、`archived`。显示文字在 `status_labels`。
9. **稳定 ID。** 项目 `id`、习惯 `id`、时间线 `id` 一旦公开就尽量不改；改名只改 `name` / `title` / `display_name`。时间线 `id` 建议 `YYYY-MM-DD-slug`。

## 更新步骤

先读最新版本并跑一次基线：

```bash
python test_profile.py
```

### 情况 A：只追加 / 修改一条做过的事

```bash
python update_profile.py timeline add \
  --date 2027-01-02 \
  --title "这次做了什么" \
  --summary "一两句可公开的事实；未验证的部分写清楚。" \
  --status done \
  --project wuming-xingzhe \
  --tags "3D,角色" \
  --source "用户确认 / 公开链接"
```

- `--status` 必填，取上列五种之一；`--date` 是 `YYYY-MM-DD`。
- `--project` 可省略或重复；填了就必须存在于 `projects`。
- 命令会自动更新 `updated_at` 并重建所有生成物。若同时改 `profile.json` 其他字段，最后再运行一次 `python build_profile.py`。
- 时间线的「做过的事」与「规划中」在页面可筛选，不要把规划塞进 `done`。

### 情况 B：调整当前重点

```bash
python update_profile.py focus set \
  --project wuming-xingzhe \
  --title "当前重点：一句话" \
  --summary "现在实际进行到哪；哪些还没做。" \
  --next-step "下一步最小可验证动作。" \
  --updated 2027-01-02

python update_profile.py focus list
python update_profile.py focus remove --project some-id
```

当前重点数量建议 1–3 条；过期的要移除或更新，不要长期堆着旧口径。已结束的内容改成时间线归档，而不是永远留在 `current_focus`。

### 情况 C：改偏好、习惯、项目、红线

直接编辑 `profile.json`（保持 UTF-8、两空格缩进、中文不转义）。如果没有把握，先读 `profile.schema.json` 的必填字段和枚举。改完后：

```bash
python build_profile.py
python test_profile.py
```

`build_profile.py` 会生成：

- `AI_PROFILE.md`：给 AI 的中文长文速读版
- `README.md`：GitHub 仓库首页
- `llms.txt`：给 AI / 搜索工具的入口索引
- `index.html`：网页（嵌入 `profile.json` 与当前快照）
- `sitemap.xml`、`robots.txt`

**生成物与构建器输出必须完全一致**，否则测试失败；不要用生成物反推数据源。

### 情况 D：改网页、样式或交互

改 `index.template.html` / `style.css` / `app.js` 后，必须运行 `python build_profile.py`，因为 `index.html` 内嵌了数据。然后至少检查：

- 页面加载无脚本报错；
- 桌面与窄屏都能读、导航能跳转；
- GitHub 实时区块在 API 正常时显示实时，异常时回退快照并明确标出来源；
- 复制给 AI 的提示词使用 `profile.links` 中的最新地址；
- 尊重 `prefers-reduced-motion`。

## GitHub 自动更新怎么工作

`.github/workflows/sync-profile.yml` 在以下时机运行：

- 每小时第 17 分钟（cron `17 * * * *`）；
- 手动 `workflow_dispatch`；
- 推送到 `main` 且改动了数据、生成器、模板、样式、脚本或工作流文件。

流程：

1. `sync_github.py` 用 `GITHUB_TOKEN` 读取公开用户、仓库、公开事件，写入 `github_snapshot.json`。**只有去掉 `fetched_at` 后内容变化才重写**；失败时保留旧快照并正常退出。
2. `build_profile.py` 重新生成页面与文本。
3. `test_profile.py` 校验数据、生成物一致性和隐私标记。
4. 若有变化，用 `github-actions[bot]` 提交 `chore: refresh AI profile [skip ci]` 并推送。

只自动更新公开 GitHub 元数据与事件；`profile.json` 中关于习惯、重点、做过的事的内容**不会自动从事件推断**，必须由用户或可信的 AI 助手确认后写入。GitHub 的 public events 有延迟，且不包含私有贡献；页面实时区直接请求 API，遇到限流或网络错误会退回仓库内的小时快照。

## 发布后怎么验收

- 仓库 `main` 上的生成物与本地构建结果一致；
- GitHub Actions 的 `Sync public GitHub activity` 运行成功；
- Pages 的 `https://1zhixiaoxiaoliang.github.io/ai-profile/` 返回 200，页面数据是当前版本；
- 网页底部 / `AI_PROFILE.md` 的“更新于”时间合理；
- 用无头浏览器或无痕窗口实际打开，检查控制台、实时动态来源标记与移动端布局；
- 不要把“我能打开本地文件”当作线上验收。

## 给协作者的一句话

接手时先读 [`AI_PROFILE.md`](AI_PROFILE.md)；有小改动就小步做、做后校验，并把新确认的长期偏好写回 `profile.json`，而不是只留在对话里。
