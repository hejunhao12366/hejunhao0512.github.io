# AGENTS.md — 记账 App 跨对话共享上下文

> **用途**：此文件会被 Hermes 自动注入到本项目目录下所有对话的系统提示中。
> 两个对话（GLM / DeepSeek）都能读到这份文件，确保信息互通。
> **每次修改完成后，助手必须更新本文件的「最近变更」和「当前版本」。**

## 项目概述

- **名称**：记账 App（零依赖 PWA）
- **路径**：`D:\桌面\项目\记账软件`
- **线上**：https://hejunhao12366.github.io/hejunhao0512.github.io/
- **仓库**：`hejunhao12366/hejunhao0512.github.io`（main 分支）
- **定位**：总余额快照工具（不是分类记账），支持余额走势图、每日记录、倒计时、绘图模块

## 技术栈

- **纯前端 PWA**，零框架、零构建工具、零 npm 依赖
- 外部 CDN 两个：roughjs@4.6.6（绘图模块手绘风格，`drawing.js` 中加载）；`@supabase/supabase-js@2`（`index.html` 末尾 `<script type="module">` 从 jsdelivr 异步加载，仅账号同步用，V1.14 起）
- **浅色/深色双主题**（v95 苹果风浅色换皮、v96 可切换；`themeMode` 存 `mobile-ledger-theme-v1`，**默认浅色**；暗色为玻璃拟态底子），移动优先，`max-width: 480px`
- 数据存储：localStorage
  - 记账数据：`mobile-ledger-state-v3`
  - 绘图数据：`drawing-data-v2`
- 云同步：**Supabase**（V1.14 起，替换掉 Gist）——邮箱登录 + PostgreSQL 表 `ledger_data`，每用户一行整包 JSON，RLS 只能读写自己那行；`SB_URL` / `SB_ANON_KEY` 常量在 app.js（anon key 是公开钥匙，可嵌前端）。整包打包/应用 `exportCloudState` / `applyCloudState` 与时间戳仲裁（新者胜）沿用旧逻辑，只换了搬运层。`state.sync.gistId` 是 Gist 时代残留字段。**⚠️ Supabase 项目挂在用户账号下，不是仓库资产，无法从仓库重建；不要改 `SB_URL` / 表名。**

## 文件结构

| 文件 | 职责 |
|------|------|
| `index.html` | 主页面结构，5 个底部导航 tab（计算/记录/任务/导航/设置） |
| `styles.css` | 全部样式。**零 @media 断点**（iOS Safari pinch-zoom 会触发布局偏移） |
| `app.js` | 记账核心逻辑：模式切换、余额计算、记录管理、走势图、倒计时、花完预警/存钱目标（v93）、卡片整理模式（V1.15）、Supabase 账号同步（V1.14） |
| `drawing.js` | 绘图模块 v2：Canvas + roughjs，世界坐标、缩放平移、命中检测、撤销重做 |
| `service-worker.js` | PWA 离线缓存。版本号格式 `mobile-ledger-v{N}` |
| `manifest.webmanifest` | PWA 清单 |
| `icon-v102.svg` | 当前 App 图标（v102 定版；`<link rel="icon">` + manifest 引用） |
| `icon-192.png` / `icon-512.png` | PNG 图标（v103：iOS 不显示 SVG 改 PNG；512 兼 maskable） |
| `apple-touch-icon.png` | iOS 添加到主屏幕用 |
| `icon.svg` / `icon-v101.svg` / `icon-fullbleed.svg` | 旧版/中间版图标源，当前未被 manifest 或 index.html 引用 |
| `dev-preview.html` | **开发预览工具（gitignore，勿推送）**：iPhone 14 Pro 393×852 等比手机壳，同源 iframe 注入安全区模拟（顶59/底34px），还原灵动岛/状态栏/Home条，自动清 SW 缓存+服务器自愈 |

## 本地预览（开发调试）

- 启动：`启动iPhone预览.ps1`（或 `python -m http.server 8770`）
- 访问：`http://localhost:8770/dev-preview.html`（手机壳版，1:1 还原 iPhone 14 Pro）
- 或直接 `http://localhost:8770/index.html`（裸页面）
- 真机：iPhone 连同一 Wi-Fi 访问 `http://电脑IP:8770`

## 当前版本

- **PWA 缓存**：`v170`
- **HTML asset 版本**：`?v=170`（styles.css / app.js / drawing.js）
- **最新 commit**：`（见下表）` — 预留残留输入框修复（V1.69）
- **版本号显示规范（2026-11-26 用户指定）**：内部计数仍是整数（105），对用户显示一律写成 `V主.次` —— 主 = 百位、次 = 后两位补零，如 104 → V1.04、105 → V1.05；设置页版本 tag 已按此格式输出，后续 changelog 与对用户汇报也用此格式。

## ⚠️ 修改规则（每次改动必须遵守）

1. **改 CSS/JS 后**：递增 cache 版本（`v89`→`v90`），同步更新 3 处：
   - `service-worker.js` 的 `cacheName`
   - `service-worker.js` 的 assets 列表（`?v=90`）
   - `index.html` 的 `<link>` / `<script>` 标签（`?v=90`）
2. **验证**：用 Node 脚本做静态检查（语法 + 关键内容存在性），确保通过后再推送
3. **推送**：`git push` 被墙（git insteadOf 镜像规则），用 **GitHub REST API** 推送：
   - 脚本模板：写 Python 脚本到 `D:\tmp\hermes-push.py`，用后即删
   - Token：`C:\Users\ZhuanZ\bin\gh.exe auth token`
   - 流程：create blobs → create tree → create commit → update ref
4. **推送后**：更新本文件的「当前版本」和「最近变更」
5. **推送无需等用户确认**（用户明确要求自动推送）
6. **本文件写入无需批准**（2026-08-31 起）：已关闭 Hermes 的 `security.protected_instruction_files` 保护，AGENTS.md 可直接写入，不再弹批准窗。如需恢复：`hermes config set security.protected_instruction_files true`

## 🚨 版本推送 SOP（新会话必读，按此执行勿再摸索）

**📊 GitHub 远程 = 唯一进度真相源（2026-11-24 用户指定）**：本仓库由多台机器上的多个 AI 共同维护，所有进度统一上传 GitHub `main`。本地文件、本地 git log、本地 AGENTS.md 都随时可能落后（例：2026-11-30 本机停在 v91，远程已 V1.20，文件数也从 11 个变成 17 个）。**判断"现在做到哪了"只看远程，不看本地。**

**✋ 并行协作规则（两个 AI 共同维护，2026-11-30 用户指定）**：
- **推送前 guard**：再查一次你要推的每个文件的远程 blob（`gh api repos/hejunhao12366/hejunhao0512.github.io/contents/<文件>?ref=main --jq .sha`），必须等于你拉下来时的版本；变了就重拉合并，**不要用本地旧副本覆盖对方改动**。REST 推送脚本以远程 HEAD 为父节点，只能防"丢对方的 commit"，防不了"用旧内容覆盖同一个文件"——这一步必须手动做。
- **只推自己改的文件**；commit message 第一行写清做了什么（对方靠它和变更日志理解进度）；每次改动在「最近变更日志」加一行。
- **对方可能正在连续推送**：用户说"他在弄"时只读不写；远程 HEAD 几分钟内连续变化时也先等。远程版本号/文件数和本地不一样是常态，先对齐再动手。
- 分工以用户指令为准；对方刚推的功能不要擅自重做或回滚，有异议先问用户。
- 本机路径（`D:\桌面\项目\记账软件`）、`gh.exe` 位置、`D:\tmp\` 都是各自机器的本地环境，对方机器不同。

1. **每次开工第一步（不只是改代码前）**：查远程版本 + 远程 HEAD，远程 > 本地就把远程文件拉下来对齐，再动手：
   ```bash
   # 远程 SW 版本（推荐 gh api：已登录、不受匿名限流；匿名 curl 连查几次就会 403）
   gh api -H "Accept: application/vnd.github.raw" "repos/hejunhao12366/hejunhao0512.github.io/contents/service-worker.js?ref=main" | grep cacheName
   # 远程 HEAD + 最近提交
   gh api repos/hejunhao12366/hejunhao0512.github.io/git/ref/heads/main --jq '.object.sha[:7]'
   gh api "repos/hejunhao12366/hejunhao0512.github.io/commits?sha=main&per_page=5" --jq '.[] | "\(.sha[:7])  \(.commit.message | split("\n")[0])"'
   # 全量对齐：以远程目录清单为准（文件数会变，不要只对齐记忆里的旧列表）→ 逐个下载覆盖本地 → blob SHA 校验
   gh api "repos/hejunhao12366/hejunhao0512.github.io/contents/?ref=main" --jq '.[] | select(.type=="file") | "\(.sha) \(.name)"'
   # 每个文件：gh api -H "Accept: application/vnd.github.raw" "repos/hejunhao12366/hejunhao0512.github.io/contents/<文件>?ref=main" > <文件>
   #           git hash-object --no-filters <文件>   # 必须等于清单里的 sha
   ```
   兜底（没有 gh 时）：
   ```bash
   curl -s "https://api.github.com/repos/hejunhao12366/hejunhao0512.github.io/contents/service-worker.js?ref=main" | python -c "import json,sys,base64;print(base64.b64decode(json.load(sys.stdin)['content']).decode())" | grep cacheName
   ```
2. **bump 版本必须是独立命令，禁止与验证 && 串联**：
   ```bash
   # ✅ 正确：分开执行，各自确认输出
   sed -i 's/mobile-ledger-v82/mobile-ledger-v83/; s/?v=82/?v=83/g' service-worker.js index.html
   grep -o "mobile-ledger-v[0-9]*" service-worker.js   # 确认 bump 成功
   # ❌ 错误：node verify.js && sed ... —— 验证退出码非 0 会断链，sed 静默不执行
   ```
   （历史事故：v71 时 sed 被 && 断链，版本没 bump → URL 不变 → 手机缓存永不失效，用户反复看到旧版，排查了三轮）
3. **只改文件内容不改 ?v=N = 白改**：浏览器和 SW 都按 URL 缓存，URL 不变永远命中旧文件。任何 JS/CSS 改动必须 bump。
4. **推送后必须线上确认**（GitHub Pages CDN 有延迟，sleep 15-20s 再查）：
   ```bash
   curl -s "https://hejunhao12366.github.io/hejunhao0512.github.io/service-worker.js" | grep -o "mobile-ledger-v[0-9]*"
   ```
   显示新版本号才算推送完成。
5. **更新 AGENTS.md「当前版本」+ 变更日志**，并推送（AGENTS.md 写入无需批准，见修改规则第 6 条）。
6. **告知用户刷新方式**：设置页底部「当前版本」是诊断入口；旧缓存需 iOS Safari 清除历史记录与网站数据；SW 更新需完全关闭 App 重开（首开下载、二开激活）。

## iOS Safari 已知坑（务必避免）

| 坑 | 原因 | 解决方案 |
|----|------|----------|
| 设置页缩放偏移 | `@media` 断点在 pinch-zoom 时 innerWidth 变小误触发 | **零 @media 断点**，已全部删除 |
| `:root` 变量丢失 | 绘图模块 `#drawingCanvas` 规则错误放在 `:root` 内 | 确保 `#drawingCanvas` 在 `:root` 闭合之后 |
| grid 变单列 | 删 @media 时引入的 `grid-template-columns:1fr` 覆盖了 `1fr 1fr` | 不要新增任何 grid 列数覆盖 |
| 表单元素 min-width | `fieldset` 默认 min-width:0 不生效 | 用 `div` 替代 `fieldset` |
| 原生 checkbox 渲染黑块 | iOS 暗色主题下原生 checkbox 显示黑色大圆角方块，`accent-color` 在 iOS 不生效 | `appearance:none` + `-webkit-appearance:none` 完全自绘（圆角边框+薄荷绿底+SVG data-URI 白对勾）。⚠️ 自绘后必须同时重置全局 `input,textarea,select` 规则的 `padding:0; min-width:0; min-height:0`，否则 checkbox 会吃 padding 且被 flex `min-width:auto` 撑大到 30×46 |

## 记账功能详情

### 模式
- **在校模式**：生活费、还款、余额计算
- **假期模式**：倒计时（会动态倒数天数），日期从 `holidayStartDate` + `holidayDays` 计算

### 走势图（app.js `renderTrendChart`）
- SVG 折线图，Catmull-Rom 平滑曲线 + 渐变填充 + 发光线条
- **月切换器**：`‹ 2026年7月 ›`，`trendMonthOffset` 控制偏移（0=当月）
- 按选定 YYYY-MM 过滤记录，<2 条则显示空状态
- 趋势感知颜色：涨/平=薄荷绿 `#5eead4`，跌=红色

### 每日记录
- 按月分组折叠（`record-month-group` / `record-month-header`）
- localStorage key `mobile-ledger-state-v3`，结构含 `dailyRecords[]`

## 绘图模块 v2 详情

### 工具列表（`data-tool`）
pen（画笔）、rectangle、circle、line（直线）、arrow、text、select（选择/移动）

### 核心机制
- **世界坐标系**：`screenToWorld()` 转换，支持 `scale` / `offsetX` / `offsetY`
- **全屏画布**：`.drawing-view` 用 `position:fixed; inset:0` 全屏覆盖（v52+），脱离 app-shell padding
- **工具栏**：`flex-wrap:nowrap; overflow-x:auto` 横向滚动，不换行（v52+，解决手机端重叠）
- **缩放**：双指捏合（`onPinch`，v52+ 重写 touchstart/touchmove/touchend 三阶段管理 `_pinchActive`/`_lastPinchDist`）、滚轮、工具栏按钮
- **平移**：select 工具下点击空白 → 拖拽平移画布
- **命中检测**：12px 屏幕空间容差，`_distToSegment` 用于 pen/line/arrow
- **选中框**：虚线边框 + 四角圆形手柄（`drawSelection`），四角可拖拽缩放（`_getHandleAt`/`_resizeElement`，v52+）
- **浮动操作栏**：选中元素时底部弹出删除/复制按钮（`_updateFloatingBar`，v52+，手机端友好）
- **撤销/重做**：50 步栈，Ctrl+Z / Ctrl+Y
- **网格切换**：`toggleGridBtn`，暗色网格 `rgba(255,255,255,0.04)`
- **颜色**：stroke/fill 颜色选择器作用于所有工具（包括 text/arrow）
- **存储**：`drawing-data-v2`（含 elements + viewport 状态）

### CSS 布局
- `.drawing-view`：flex column，`height: calc(100vh - 120px)`
- `.drawing-toolbar`：flex-wrap，36px 工具按钮，group 间分隔线
- `.drawing-canvas-wrap`：`flex: 1`，填满剩余空间

## Git 信息

- **origin**：`https://github.com/hejunhao12366/hejunhao0512.github.io.git`
- **推送方式**：GitHub REST API（api.github.com 直连），非 git push
- **gh CLI**：`C:\Users\ZhuanZ\bin\gh.exe`
- **全局 insteadOf**：`https://ghfast.top/https://github.com/` → 不删除（用户故意设置）

## 最近变更日志（最新在上）

| 日期 | Commit | 内容 |
|------|--------|------|
| 2026-12-19 | `styles.css` | **去掉预留金额虚线下划线（V1.70）**：V1.67 加的 dotted 下划线用户反馈难看，移除（含 warning 变体 border-bottom-color）；整行可点不变 |
| 2026-12-19 | `app.js` | **预留残留输入框修复（V1.69）**：实测复现「填了不生效」——预留金额是第一个容器不被 render 重建的 editable-value，提交后旧 input 残留在 DOM 里，renderDaily 的防打扰守卫又不让它被金额文本替换，后续编辑全被挡住（刷新才恢复）。修：renderDaily 仅在输入框有焦点时保留、失焦即换回金额；委托与预留行监听对失焦残留 input 不再视为编辑中 |
| 2026-12-19 | `d19d811` | **行内编辑提交加固（V1.68）**：用户反馈预留填了不生效——安卓 WebView 点空白/键盘「完成」不一定触发 blur，行内编辑的提交只挂在 blur 上。document 点击委托增加「点到输入框外先 blur 提交」，visibilitychange 切后台也提交；预留行打开编辑时 stopPropagation 防刚开就被提交关掉。余额/欠款/存钱金额的行内编辑同受益 |
| 2026-12-19 | `bf854a2` | **预留行整行可点（V1.67）**：用户反馈预留点了没反应——原设计只有右侧金额小字是点击区。改为整行点击转发到金额行内编辑（#reservedRow 监听，与 document 委托防重复），金额加虚线下划线提示，hero 内输入框加半透明白底保证可见 |
| 2026-12-19 | `69771a7` | **预留金额（V1.66，用户明确要求改公式）**：有些钱要留作他用、不算生活费。新增 `state.reservedAmount`（默认 0），每日可用 = max(0, 总余额 − 预留) ÷ 天数；首页 hero 倒计时卡下加「预留（不算生活费）」行，金额点按行内编辑（data-path 机制），预留 >0 时公式文案显示 (总 − 预留) / 天数；保存今日记录的 dailyCanUse 同步按净额算并记录 reservedAmount；只读分享快照带上 reservedAmount。注：此为用户本人要求对每日可用公式的变更，非助手擅自修改 |
| 2026-12-18 | `0c2acd8` | **存钱目标快速存入（V1.65）**：删掉每个目标下「点金额就能改」的常驻提示（用户：多余）；每个未达成目标加 +10/+100/+200 快速存入按钮（quickSaveSavings，带撤销快照，进度条动画沿用现有 transition）；多目标时卡顶加一行汇总（共 N 个 · 已攒 · 总目标）；达成时的 🎉 提示保留 |
| 2026-12-14 | `163082d` | **存钱目标支持多个（V1.64）**：用户指出只能定一个目标，选定方案 A 竖排卡片。`state.savingsGoals` 数组 + 旧单目标 `savingsGoal` 自动迁移（normalizeSavingsGoals），导出时镜像首个目标回 `savingsGoal` 兼容旧版；渲染为多卡竖排 + 常驻「＋ 定个存钱目标」按钮，改名/删除/金额行内编辑按下标走；只读分享快照同步带上 savingsGoals。注：V1.63（只读分享）由主聊天上线，本表未逐条记录 |
| 2026-12-13 | `—` | **只读分享（V1.63）**：用户选定方案——给 Muse 一条凭随机令牌只读看账的通道（Gist 备份停在 11-28、Supabase 数据只有本人登录能读）。实现：「我的」设置组新增「只读分享」行（开启/复制令牌/重置/关闭）；新表 `ledger_share`（用户需在 Supabase SQL Editor 跑一次建表 SQL，指引在 Muse 侧 `只读分享开通指引.md`）每用户一行，只存令牌 SHA-256 哈希 + 最小快照（余额/欠款/发薪日/存钱目标/近 90 条每日记录，不含任务/网址/笔记）；anon 对表零权限、不可列表枚举，唯一入口 `get_shared_ledger()` RPC 读请求头 `x-share-token` 哈希精确匹配才返回快照；令牌 32 字节随机 base64url（43 字符），只在生成时显示一次，不存本机不进同步；开启后快照随每次 push/pull 成功自动刷新（`updateShareSnapshot`），零额外操作；关闭=删行、重置=换哈希，旧令牌立即失效。红线未动：localStorage 键、云端 bundle、每日可用公式、`ledger_data` 表与 RLS 全不变。Muse 侧读取走连接器 `custom.ledger-share`（令牌存 Secure Vault，x-share-token 头）+ helper `read_share.py` |
| 2026-12-06 | `fe39f15` | **全面体检修复（V1.62）**：用户反馈「整体有很多 bug」后做全量审计（JS 引用的 105 个 id 逐个核对 + 线上逐项点击实测）。真 bug 两处：① 网址编辑弹窗 markup 在改版重构时丢失（`linkModalOverlay` 等 12 个 id 只剩 JS 没界面，添加/编辑网址点了没反应）——从改版前版本恢复 markup，放在 navView 之后、脚本之前（`initLinksView` 是解析时 IIFE，必须前置否则监听又静默失效）；② CSS 变量 `--border` 被 6 处引用却从未定义，边框一直不显示——在 :root 补 `--border: var(--line)`。实测排除的非 bug：统计月份箭头在数据边界置灰是设计行为；添加欠款/存钱目标走原生 prompt，云端浏览器测不了、真机（iPhone/安卓壳 v1.4）可用 |
| 2026-12-04 | `0993bb9` | **「上传本机」加二次确认（V1.61）**：当晚发生数据事故——用户重登后误点上传，本机旧数据覆盖云端，平板本地随即被同步覆盖，用户最终选择手动重录。手动上传按钮加原生 confirm 二次确认（自动同步路径不加、不受影响），防再次误点 |
| 2026-12-04 | `c80edd3` | **紧急修复：账号按钮监听注册时机（V1.60）**：V1.59 后实测登录仍无反应，深挖到真根因——账号弹窗在 index.html 里位于 app.js 脚本标签**之后**，脚本解析执行时弹窗元素尚不存在，8 个账号按钮（登录/注册/忘记密码/退出/设新密码/取消/拉取/上传）的 `?.addEventListener` 全被静默跳过，自 v138 改版起一直无监听（v139 用可选链修冻结时埋下）。修法：整段注册包进 DOMContentLoaded。叠加教训：元素在脚本之后时 `?.` 不是修复、是把崩溃换成静默失效；凡脚本后元素，监听必须延后注册，且修完必须实测点击有反馈，不能只验不冻结 |
| 2026-12-04 | `921a905` | **紧急修复：账号弹窗状态行恢复（V1.59）**：用户删 iPhone 主屏书签重加后登录无反应。根因：改版重构「我的」时 `#syncStatus` 元素被漏掉（index.html 里 0 处），setSyncStatus 一直静默空转——登录失败/云加载失败/登录中全部无提示，看起来像按钮没反应。已在账号弹窗 body 顶部恢复该元素并补 .sync-status 样式。教训：删/移含 id 的区块后，必须 grep 全仓确认每个被 JS 引用的 id 在 HTML 里有且仅有一个 |
| 2026-12-04 | `b813aa5` | **图标换薄荷实色（V1.58，SVG 部分）**：用户在三档候选（渐变/实色/深绿）中选 B 纯薄荷实色 #36B98A（原造型不变）。icon-v102.svg（favicon+manifest+SW 预缓存）与 icon-fullbleed.svg（PNG 源图）已换色上线。三个 PNG（icon-512/192/apple-touch）随后由 Muse 经 GitHub 网页上传替换完成（commit `cc028fe`，blob 与本地成品逐一核对一致、线上像素采样 #36B98A 确认）。注意：Muse 的连接器推送通道只支持 UTF-8 文本（push-files 拒绝二进制、create_or_update_file 实测把 base64 当文本存入），**今后本仓二进制文件一律走浏览器网页上传** |
| 2026-12-04 | `68acaf9` | **欠款总览卡改薄荷绿（V1.57）**：用户反馈深绿 #1B7A55 太深，三档候选（A 首页同色 / B 中间绿 / C 浅绿卡）选 A——`.debt-hero` 背景改 `var(--mint)`（浅色 #36B98A、深色 #34C98B，与首页主卡一致）；各项彩色金额的亮色版保留 |
| 2026-12-04 | `9524789` | **Mint Finance 2.0 大改版上线（V1.56）**：redesign 分支（内部 v121→v156，用户逐版真机/桌面验收）整体合并 main。五页签 IA（首页/欠款/统计/目标/我的）+ 薄荷绿主题（深色为近中性深灰、绿只留主卡与点缀）；首页实色薄荷主卡（每日可用+发薪倒计时内嵌）、快捷入口、最近记录，删「还款后生活费」卡与「花完预警」卡；欠款页深绿总览（总欠款独立区、本月待还并入、各项彩色金额+点圆点自定义颜色）、还款计划弹窗分组折叠、「每月待还」堆叠柱形图卡；目标页整页滚动+攒钱计划新排版；「我的」改设置风（顶部账号卡开登录弹窗、设置组、数据备份导出/导入）；网址导航独立成页（首页右上九宫格按钮进出带动画）。红线守住：localStorage 键、云端 bundle 格式、每日可用公式、Supabase 配置全未动，数据无损。改版前回滚点：`backup-v1.20-pre-redesign` 分支 |
| 2026-11-30 | `—` | **AGENTS.md：确立「GitHub 远程 = 唯一进度真相源」**（用户指定，纯文档变更无代码）：多机多 AI 并行维护后本地严重落后（本机停在 v91，远程已 V1.20，文件数 11→17）。SOP 开头改为「GitHub 远程 = 唯一进度真相源」，第 1 步改为「每次开工先对齐远程」并给出 gh api 命令（匿名 curl 连查会 403）、全量下载 + `git hash-object --no-filters` 校验、按远程目录清单对齐。本机已同步到 V1.20（17/17 blob 一致）。顺手修正两处过时描述：「HTML asset 版本 ?v=114」实为 120；SOP 第 5 步「AGENTS.md 写入需批准弹窗」与修改规则第 6 条矛盾，改为无需批准。同日追加（用户指定"两个 AI 共同维护"）：①新增「并行协作规则」（推送前逐文件 blob guard、只推自己改的文件、对方在动时只读、分工以用户为准）②技术栈/文件结构对齐到 V1.20 实际——云同步 Gist→Supabase（V1.14，邮箱登录 + `ledger_data` 表 + RLS，项目在用户账号下不可重建）、浅色/深色双主题默认浅色（v95/v96）、CDN 变两个（+supabase-js）、文件表补 6 个图标文件（4 个被引用，3 个为旧版源） |
| 2026-12-01 | `e70b1da` | **改版准备（无代码变更）**：建备份分支 `backup-v1.20-pre-redesign`（与改版前 main 逐文件一致，出事以它回滚）；新增 `REDESIGN-CODEX.md` 大改版交接说明——五栏设计映射、全量功能保留清单（补上 ChatGPT 漏掉的画板与隐私模式）、三条红线（数据结构/公式/云端不动）、只在 redesign 分支分阶段提交的工作流。Codex 开工先读 AGENTS.md + REDESIGN-CODEX.md |
| 2026-11-29 | `79c3ac6` | **编辑网址弹窗清理 + 图标获取增强（V1.20）**：用户反馈编辑弹窗丑、平板上输入文字黑色看不清。根因：弹窗借用 repay 的玻璃拟态（--glass 半透明+模糊），浅色下透出深色遮罩成脏灰，输入框字色随主题变黑压在脏灰上。修法（.link-modal 专属覆盖，还款弹窗不动）：实色 var(--card) 面、去模糊、四角圆角 22px 浮起卡、补内边距、标签左对齐加粗、输入框中性灰底+双主题边框。图标获取：候选链 3→6（加 precomposed/favicon.png/favicon.svg，favicon.ico 的 min 16→1），probeIcon 加 referrerPolicy=no-referrer 绕防盗链。注意：良心云控制台域名（xn--9kqz23b19z.com）根目录图标经实测全 404，该站大概率仍抓不到（站方未放根图标+备用 Google 源平板直连不通），属站点问题。线上确认 SW v120 |
| 2026-11-29 | `8c1853c` | **布局全部回滚（V1.19）**：用户明确否掉整个质感包的视觉改动（「布局也全部改回原来那样子」）。index/styles/app 三文件直接取 V1.15 提交（668ba15）原样恢复：卡片顺序、--gap 14px、卡片 padding 20px、原数字字号、原动效（V1.11 套）全部回归；V1.16 的重排/留白/大数字/层叠/六项新动效与 V1.17/V1.18 的倒计时折腾一并撤销。唯一保留的新东西是布局版本门（LAYOUT_KEY 升 v3 + LAYOUT_VER=3 门控），防止今晚保存过的 v2 顺序把旧布局又顶回来；整理模式（V1.15 功能）保留。线上确认 SW v119、--gap 14px、原卡片顺序 |
| 2026-11-29 | `89084dd` | **倒计时恢复原布局（V1.18）**：用户否掉层叠片（V1.16 压字、V1.17 留白口袋也不满意），明确要求改回原来那样子。倒计时卡移回高亮块下方恢复整条卡（原 CSS 规则未动、自动生效），删除 V1.16/V1.17 的层叠相关覆盖（highlight 定位/留白、chip absolute/字号）；大数字主导（50–68px）保留——那是质感包里他点头的部分。线上确认 SW v118、倒计时位置与 chip 规则清零 |
| 2026-11-29 | `0d82293` | **修倒计时层叠片压字（V1.17）**：用户实拍反馈倒计时片压住大数字的「/天」单位（数字 215.73 较宽时片身侵入数值行）。高亮块 padding-bottom 42→62px 给片身留出专属口袋，片 padding 10/16→9/15 略收；层叠位置与其它样式不变。线上确认 SW v117 |
| 2026-11-29 | `9b8d941` | **全套质感包（V1.16）**：按用户指定的两个抖音视频（SpicyTater 10 种高级交互动画 / 西瓜同学 5 种高级布局）改造，功能与数据不动。布局：卡片新默认顺序（计算：存钱目标↑到还款后生活费前；记录：每天记录↑到月报表前；导航：图标墙↑到说明卡前；设置：周期设置↑第二、账号同步沉底）——改 index.html section 顺序实现，并把布局存储键升到 `mobile-ledger-layout-v2` + extras 加 `layoutVer=2` 门，旧版保存顺序不再压过新默认（用户之后拖动的新顺序照常生效）；`--gap` 14→18、卡片 padding 20→22 留白加大；`.links-hero/.settings-hero` 瘦身（padding 16、h1 21px）。每天可用卡：数字 50–68px 主导，倒计时卡移进高亮块内 absolute 定位半挂在下边缘（层叠），字号收至 27px 退为辅助。动效六项：①主题切换圆形扩散（`applyThemeWithReveal`，View Transitions + clip-path circle 从点击处扩散，不支持的浏览器直切兜底）②进度条回弹（还款/任务 fill 过渡改超调贝塞尔 0.25,1.35,0.35,1）③任务勾选回弹（change 记 `lastCheckedFx` 条目对象，重渲染后给新框加 `.pop`，checkPop 动画含 background-size 3→13px 的「画出」感）④记录月份展开高度动画（`animateMonthBody` + 箭头改 CSS 旋转、group.collapsed 类，替代 display 硬切与字符切换）⑤删记录先收缩淡出 270ms 再删数据（减动效/无卡片元素时直删）⑥按压回弹升级（共享过渡 transform 改弹簧贝塞尔 0.3,1.9,0.4,1，:active 加 transition-duration 0.08s 实现按下快、松手弹）。砍掉：滑杆吸附、卡片堆叠（无场景/遮数据）。验证：node --check、布局段桩测 11/11（v2 键）、线上确认 SW v116 + 线上卡片顺序与倒计时位置。 |
| 2026-11-29 | `96b7faa` | **全页卡片整理模式（V1.15）**：用户反馈功能卡片凌乱散布各角落、想自己排。17 张卡片（计算 5/记录 4/导航 2/任务 2/设置 4）加 `data-card-key` 稳定键；长按卡片 600ms 进入整理模式（弹窗打开时、导航图标上不触发，长按后 400ms 内 click 被吞防误触），卡片右上角出现拖动手柄，整理中卡片内容 `pointer-events:none` 防误改；拖动用占位符实时指示落点（卡片 fixed 跟手），点底栏「完成」保存。顺序存本机 `mobile-ledger-layout-v1`，并随 extras 以 `layoutData` 进云同步（export 附带、apply 时清洗后 applyAllCardOrders），手机/平板布局一致；`mergeCardOrder` 纯函数合并保存序与当前卡片（失效键丢弃、新卡片补末尾），applyCardOrder 用注释锚点防卡片脱离后插回丢位。顺带两修：①安卓 WebView 导航长按失效——touchmove 无容忍把长按计时误杀，给 10px 抖动容忍 + `.link-item` 补 `-webkit-touch-callout:none`（壳侧另发 v1.2 关系统长按拦截）；②删除 V1.11 网页启动屏 `#bootSplash`——与安卓壳原生启动屏叠加，打开连弹两次图标+名称，网页侧只留卡片入场动画。验证：node --check、布局段桩 DOM 实测 13/13（合并/重排/幂等/回收/整理开关）、bootSplash 残留 0、styles @media 仍 0。线上确认 SW v115 |
| 2026-11-29 | `4c037cb` | **账号同步换 Supabase（V1.14）**：CloudBase 免费版无法添加安全域名（HTTP 网关→跨域设置需个人版 ¥19.9/月），浏览器请求被网关 403，用户拍板换 Supabase 免费版。后端项目 licai（ref `nkzutzmwmshtfxmhdqxc`），表 `public.ledger_data`（user_id uuid 主键 + RLS 四策略，用户已在控制台建好；anon 实测 permission denied、authenticated 才可读写自己行）。只换搬运层：cb\* 整层换 sb\*（`@supabase/supabase-js@2` +esm，createClient 经 `window.__sbCreateClient` 注入），整包打包/应用、bundleUpdatedAt 仲裁、300ms 防抖、visibilitychange/focus/60s 轮询、extras 防覆盖闸全部不变。注册为邮箱+密码，但项目侧 `mailer_autoconfirm=false`（新版控制台无 Confirm email 开关）：signUp 后需点邮箱确认链接，Site URL / Redirect URLs 已由用户设为 App 地址，点链接跳回 App 自动建会话；sbSignUp 对无 session 情况有兜底提示。忘记密码：`resetPasswordForEmail` 发链接（redirectTo = App 地址）→ 回 App 触发 PASSWORD_RECOVERY → 新增 `authResetBlock` 设新密码（updateUser），取代 V1.13 的验证码块（authVerifyBlock 已删）。Publishable key（`sb_publishable_…`，公开钥匙）嵌 app.js；Secret key 与本项目无关、勿用勿外传。CloudBase 环境就此闲置，Gist 备份不动。上线前服务端实测：/auth/v1/health 200、signIn 不存在用户回 invalid_credentials、anon 查表 42501。验证：node --check、cb\*/cloudbase 残留 0、sb 层桩环境冒烟 10/10（错误映射/注册直登/确认兜底/登录对错/恢复区/设新密码）；顺带修正 SW 预缓存 `?v=` 自 V1.12 起停在 111 的漂移，统一 bump 到 114。线上确认 SW v114 |
| 2026-11-29 | `599bfd1` | **修复邮箱注册（V1.13）**：V1.12 上线后用户报注册失败（iPhone 显示 Load failed）。三路排查定根因：①用户首发的 Publishable Key 在聊天粘贴时混入 1 个多余字符（1155 vs 正确 1154 字符），服务器验签失败——新钥匙经官方 SDK 在 Node 直连实测通过后才填入；②CloudBase 邮箱注册官方流程是**验证码制**，没有纯密码注册：`signUp({email,password})` 只负责发码，必须用返回值 `data.verifyOtp({token})` 输码才完成注册+登录（腾讯官方 auth-web skill 明文）。据此重写：注册发码后同步卡展开验证码区，验证完成才走 cbAfterAuth；忘记密码改走 `resetPasswordForEmail` 发码 + `data.updateUser({nonce, password})` 设新密码（原 redirectTo 链接式在本栈不适用）；密码规则提示改 8-32 位含字母数字，注册时前端先拦 <8 位；cbErrorText 补 `provider email not found`（=控制台没配 SMTP 发件人）与 `load failed` 的中文映射。③SDK 维持 3.11.2（官方 skill 的定版；v4 beta 的 auth 行为与本环境不合，勿再试）。前置条件：控制台须在「身份认证→邮箱登录」配好 SMTP 发件人并开启邮箱登录，否则 signUp 报 provider email not found（用户待办）。密码登录/会话恢复已实测可用（signInWithPassword 对不存在用户秒回「用户名或密码不正确」）。验证 22/22；线上确认 SW v113 |
| 2026-11-29 | `ebe5923` | **账号同步改邮箱登录（V1.12）**：用户要求把「GitHub Token + 云存档 ID」手填同步换成邮箱登录。后端原定 LeanCloud，查实其已冻结新注册并将于 2027-01-12 停服，改用腾讯云 CloudBase（环境 `licai-d7ghi1b4s48df5ca3`，上海，免费体验版 6 个月）。只换搬运层：整包 exportCloudState/applyCloudState、bundleUpdatedAt 时间戳仲裁、300ms 防抖、visibilitychange/focus/60s 轮询、extras 防覆盖闸全部保留；数据存 PG 表 `public.ledger_data`（user_id 主键 + bundle 整包 JSON，RLS 只许读写自己行，用户已在控制台跑通建表 SQL），每用户一行 upsert。前端：设置页同步卡改为邮箱/密码 + 登录/注册/忘记密码，已登录显示邮箱 + 覆盖/恢复/退出；SDK 用 `@cloudbase/js-sdk@3.11.2` 的 jsdelivr `+esm` 入口以 module 脚本异步加载（裸 dist 带裸模块说明符不可直引），app.js 侧 `cbInit()` 懒初始化 + `getSession()` 恢复登录态，SDK 没加载完/没网时同步静默不可用、本体不受影响；`canUseCloud()` 改为「有登录用户」。旧 Gist 数据原样留在用户 GitHub 当备份，新版不再读写（Gist 只读规则不变）。邮箱确认在控制台保持关闭，注册即登录。验证 45/45（语法、旧 Gist 标识清零、新标识齐全、声明顺序、抽取真实 push/pull 函数做仲裁六场景实测）；线上确认 SW v112、app.js 含环境 ID、首页含登录表单 |
| 2026-11-29 | `5cc8cda` | **全套动效精致包（V1.11）**：用户装安卓壳后反馈「功能和动画太简陋，没有主流 App 那种感觉」，选 B 全套包。①页面切换淡入（`.app-view.active:not(.drawing-view)` viewFadeIn，绘图全屏页排除防画布坐标偏移）②卡片入场：`switchView` 与启动时 `staggerCards()` 给当前页 `.app-card` 依次加 `.card-enter`（45ms 递增、上限 270ms，`void offsetWidth` 重启动画）③数字滚动：`animateMoney/animateInt`（rAF + easeOutCubic 550ms）接管 `#dailyCanUseText`/`#totalBalanceText`/`#daysText`——首屏无基准值直接定格不乱滚；隐私模式直接显示圆点且不更新基准（关隐私后从旧值滚到新值）；基准存 `el.dataset.animVal`、句柄存 `el._animRaf`，不新增顶层状态④按压反馈：导航/主按钮/分段开关/月份头等统一 `:active scale(0.96)` + transform 过渡（链接图标排除，防与 v92 长按拖动冲突）⑤弹窗弹簧：`.repay-plan-modal` 动画改 `sheetIn`（上滑+微缩放，cubic-bezier(0.32,1.35,0.45,1) 过冲曲线）⑥启动屏：index 加 `#bootSplash`（icon-v102.svg 已在 SW 预缓存、离线可用 + 「理财」字样 + 呼吸动画），app.js 末尾 bootMotion 在首屏渲染后 380ms 淡出移除；系统减弱动态时 JS 给 html 加 `.reduced-motion` 全关动画（不用 @media，守零断点）。验证 31/31（语法+结构断言+动效逻辑实测：首屏定格/滚动落点/整数滚动/隐私掩码）；线上确认 SW v111 |
| 2026-11-27 | `20e9362` | **记录卡片间距（V1.10）**：用户要求每天记录的卡片之间留空隙——月份组内 `.record-month-body` 此前没有任何间距规则，同月卡片上下紧贴（外层 .records-list 的 12px gap 只作用于月份组之间）。给 `.record-month-body` 加 `display:grid; gap:12px`，与全站卡片节奏一致。线上确认 SW v110 |
| 2026-11-27 | `a766d30` | **金额框键盘修复（V1.09）**：V1.08 给金额框设了 `inputmode=decimal`，iOS 据此强制弹出只有数字+点的系统小键盘，用户自己的输入法（带 + − × ÷ 符号列）被顶掉，加号反而更输不了——用户报障。改法：金额框不设 inputmode（整数框仍保留 numeric），键盘回到用户输入法，配合 type=text 与 evalMoneyExpr 才能真正输入并计算算式。教训：给输入框设 inputmode 前先想清楚它会把用户的输入法键盘换成什么。验证 8/8；线上确认 SW v109 |
| 2026-11-27 | `081bf86` | **金额框算式计算（V1.08）**：用户报障余额框里打不了加号做加法（如银行卡两笔要先在外面加好）。根因：内联编辑器用 `<input type=number>`，iOS 上加号既难输入、`Number("51.49+30")` 又得 NaN。改法：编辑器换 `type=text` + `inputmode`（decimal/numeric）；新增纯函数 `evalMoneyExpr()` 逐词解析（不用 eval），支持 + − × ÷（含全角符号/数字）、先乘除后加减、开头负号、末尾多余运算符忽略、千分位逗号剔除，结果四舍五入到分；语法非法返回 null → commit 按「没改」处理保住旧值（不清空余额），空输入仍为 0。覆盖全部 `.editable-value`（四余额、白条/花呗、存钱目标、发薪日等整数框走取整）。验证 22/22；线上确认 SW v108 |
| 2026-11-26 | `929397f` | **图标抓取准确性修复（V1.07）**：用户报障小草AI（shop.xiaocaoai.vip）显示「已获取」但图标是个灰色圆圈假图。实测确诊：该站官网 favicon 本身是空 SVG（data URI 空画布）、根目录 favicon.ico 与 apple-touch-icon 都是 SPA 的 HTML 兜底页——它根本没有真图标；假图来自 DDG ip3：无图标时它返回 404 却带一张 48×48 灰色占位 PNG，`<img>` 照常 onload，且 DDG 不发 CORS 头、前端读不到状态码，占位图无法与真图区分。修法：候选链改为准确性优先——站点自有 apple-touch-icon.png（min 16）→ 站点自有 favicon.ico（min 16，HTML 兜底解码失败自然 error）→ Google s2（min 17 挡 16px 地球图），**移除 DDG 源**。此后无图标站点会如实报「获取失败」。实测对照：小草三路全败→失败（正确），GitHub apple-touch-icon 200 image/png 一击命中。验证 13/13；线上确认 SW v107 |
| 2026-11-26 | `771d232` | **网址导航获取网站图标（V1.06）**：用户要求导航图标能抓取所链接网站的真实图标、抓不到要提示失败。实现：link 新增可选 `icon` 字段（随 v104 的 linksData 整表克隆自动进云同步，无需改同步代码）；编辑弹窗加「网站图标」行（预览 + 获取按钮 + 清除按钮 + 状态提示行）。获取走 `fetchSiteIcon()` 按候选顺序用 Image 探测：DDG ip3 → 站点根 /favicon.ico → Google s2 sz=128（s2 对无图标站点返回 16px 通用地球图，故 min 尺寸 17 才算抓到；前两者加载失败即 error），单个 6s 超时，全败返回 null 并在弹窗提示「获取失败…已保留原来的表情/首字」。渲染时有 icon 用 `<img class=link-icon-img>`，加载 error 自动回退表情/首字。验证 18/18（候选生成含中文域名 punycode、非法 URL 等）；线上确认 SW v106 |
| 2026-11-26 | `abb48f7` | **阶段状态修复 + 版本号显示新格式（V1.05）**：用户报障任务阶段状态恒显「未开始」（其实况：英语2 阶段2「大三上中期」日期 2026-11-14、已过 12 天、0/2 勾选）。根因：状态文案只按勾选数算（全勾=已完成、有勾=进行中、零勾=未开始），完全不看阶段日期与当前阶段。修法：抽纯函数 `getStageStatus(stage, isCurrent)` —— 全勾 → ✓已完成；有勾 → 进行中；当前阶段且（无日期或日期 ≤ 今天）→ 进行中；其余 → 未开始。另按用户要求版本号显示改 `V主.次` 格式（`showVersion` 把 ?v=105 输出为 V1.05；内部 SW 缓存名与 ?v= 仍用整数）。验证 18/18（决策表 10 场景含用户实况 + 格式 3 例）；线上确认 SW v105 |
| 2026-11-26 | `dd8a335` | **任务/导航纳入云同步（v104）**：用户为换图标删主屏快捷方式重加后，任务阶段与网址导航被重置成默认——根因是这两块只存本机 localStorage（links-v1 / tasks-v2 两个独立 key），从不进 Gist 同步；iOS 重加 = 新存储容器，本机清零、只有 state 从云端回来。已核 Gist 原始数据确认从无这两块字段，本次丢失的数据无云端副本可恢复。修法：`exportCloudState` 打包时附 `linksData`/`tasksData`，`applyCloudState(cloudState, rawCloud)` 从原始 JSON 应用附加数据（normalizeState 是白名单会丢弃未知字段，故必须走 raw）；新旧比较改整包时间戳 `bundleUpdatedAt()` = max(state 时间， extras 时间），extras 时间存 `mobile-ledger-extras-meta-v1`，`saveNavLinks`/`saveTaskBoard` 保存时 `touchExtras()` 记时并排队上传（参数 `{sync:false}` 供云端应用与 v86 迁移内部调用，防回声上传）；防覆盖闸 `extrasHydrated`：未与云端对账前上传不带附加数据，避免重装后的默认值抢先覆盖云端真数据。验证 19/19（含全新设备恢复、旧包不清空、防回声三场景）；线上确认 SW v104 |
| 2026-11-25 | `e764b47` | **图标改 PNG 修复 iOS 不显示（v103，进行中）**：用户删快捷方式重加后图标变成灰色「理」字占位——iOS 的 apple-touch-icon 不认 SVG（且早年的深色图标能显示疑为 manifest/旧 PNG 时期残留）。改法：index 的 apple-touch-icon 换 `apple-touch-icon.png`（180）、manifest 加 icon-192/512.png（SVG 保留兜底）；PNG 必须全出血无透明（源图 `icon-fullbleed.svg` = 定版图 rx 改 0）。**两道工具墙**：①连接器 push-files 只收 UTF-8 文本，二进制 PNG 推不了；②改用 GitHub Actions 云端生成（`tools/make_icons.py` + workflow），但连接器的 GitHub App 没有 workflows 权限，任何含 `.github/workflows/*` 的推送都 403（push-files 与 create_or_update_file 均实测）。workflow 文件已备在本地 `.github/workflows/icons.yml`；**后续（2026-11-25 晚）已解决**：用户当时没电脑，改由 Muse 云浏览器登其 GitHub 网页版（密码走保险库卡片、设备验证走 QQ 邮箱验证码）由用户本人提交该文件（commit d2dbbaa），Actions 随即生成并提交三张 PNG，2026-11-26 用户确认主屏图标已正常显示。SW 预缓存不含 PNG（避免 addAll 因 404 整包安装失败） |
| 2026-11-25 | `23afacd` | **定版图标（v102）**：v101 的曲线切线图标用户评价「好丑」，要求用他原来的图标（深色底+内卡片：箭头条/蓝紫条/青条/黄点/角落色块）改色选版。流程：先出 A–E 五张全新设计被否 → 按原图标 1:1 复刻造型出 4 版改色（原味深蓝/苹果蓝/浅色极简/纯黑深色），他选「苹果蓝」方向 → 沿该方向再出 6 张变体 → 最终选定 **1 号原版2**：iOS 蓝渐变底（#5ac8fa→#007aff）+ 白色卡片 + 蓝箭头 + 蓝紫渐变条 + 青绿条 + 黄点。新文件 `icon-v102.svg`（再次换名绕 iOS 缓存），三处引用同步；v101 的 icon-v101.svg 留仓库不用。线上确认 SW v102、图标 200 |
| 2026-11-25 | `b3c5560` | **新 App 图标（v101）**：用户要求图标与现主题匹配（旧图标是深色旧款，与苹果风脱节；且 v95 只改了 icon.svg 内容，iOS 主屏图标不刷新）。新图标 `icon-v101.svg`：iOS 蓝渐变（#5ac8fa→#007aff，与导航圆钮同款）+ 白色平滑曲线→圆环「今天」点→虚线切线，和 v100 预警图同一套视觉语言。**换新文件名**接入（index 的 apple-touch-icon、manifest icons、SW 预缓存三处同步改指 icon-v101.svg，旧 icon.svg 留仓库不用）——iOS 对同名图标缓存极顽固，换名才有机会刷新；若主屏仍不变，需删掉主屏快捷方式重新添加（数据在 Safari 网站数据+云同步里，不受影响）。推送后 Pages 部署延迟约 1 分钟（期间 SW 仍 v100、图标 404），复查确认 v101 与图标 200 |
| 2026-11-25 | `d44fb58` | **花完预警图重画（v100）**：用户嫌图丑「没有数学美感」（截图实证：实际线被 38 天推算跨度挤成左上角一小团、Y 轴刻度是 311.44/207.63 这类小数、预计花完标签与轴尾日期相撞）。`renderForecastChart` 整体重画：①实际余额改 Catmull-Rom 平滑曲线（与走势图同算法）；②Y 轴整数刻度——步长表 [10,20,25,50,100,150,200,250,500,1000] 选 ≤5 格的最细步长、最大值向上取整（如 311→400/300/200/100/0）；③推算虚线定位为「切线」：沿线中点顺角度旋转标注 `k = −7.17 元/天`（推算段宽 >90px 才标）；④实际+推算轮廓下加同色淡渐变面积、见底点加实心终点；⑤标签避让：预计花完靠右缘时标签改 end 锚点放 0 线上方内侧，并省略 X 轴结束日标签。数据口径不变（8 天窗口/45 天封顶照旧）。验证 19/19（含其真实场景 311/7.17/38 天与危险场景双测）；线上确认 SW 已切 v100 |
| 2026-11-25 | `3220528` | **任务计划可改名（v99）**：用户反馈「任务修改不了名字」——排查确认任务条目（点文字编辑）和阶段（改阶段名按钮）本来就能改，唯独**计划名（顶部 英语2/数学 标签）没有任何改名入口**，只有新建/删除。新增「✎ 改计划名」按钮（`#tasksRenamePlanBtn`，放在删此计划前）+ 与改阶段名同款 prompt 处理（预填现名、trim、空名不保存、saveTaskBoard+renderTasksView）。静态验证 6/6；线上确认 SW 已切 v99、线上 app.js 含新处理 |
| 2026-11-25 | `d29f670` | **底部导航中间圆钮居中对齐（v98）**：用户要求圆钮居中。对其截图实测：横向圆心与导航条中心同为 500/1000（本来就正中），偏差在竖向——圆钮原设计 `margin-top:-26px` 凸出导航条上方。改：圆钮 54px→50px、`margin-top` 归 0、`.nav-item-fab` 改 `justify-content/align-self: center`，圆心与导航条横竖双向对齐，不再凸出。静态验证 5/5；线上确认 SW 已切 v98 |
| 2026-11-25 | `3e9511e` | **外观开关与在校/假期开关互换位置（v97）**：用户在深色截图上圈出顶栏的在校/假期开关，要求与外观按钮换位。外观开关（`#themeSwitch`）移入顶栏原模式开关位置（天天切的东西放手边）；在校/假期开关（`#modeSwitch`，id/class/data 属性原样）移入设置页原「外观」卡位置、卡改名「模式」并加说明（放假/开学才切一次）。⚠️ 配套删除旧 CSS 规则 `body:not([data-view="calculatorView"]) .mode-switch{display:none}`——它本是顶栏时代「只在计算页显示模式开关」的逻辑，开关进设置页后会把设置页里的它自己隐藏。JS 零改动（绑定与高亮同步都按 class 查）。静态验证 9/9（两开关各一份、位置前后关系、旧规则已删）；线上确认 SW 已切 v97 |
| 2026-11-25 | `82e3246` | **外观可切换浅色/深色 + 修脏灰框（v96）**：用户反馈浅色太亮、每天可用大数字框发灰，遂做主题切换（其本人提议）。①修 bug：`.daily-highlight` 背景第二层残留深色版 `rgba(0,0,0,0.15)` 打底（v95 分层简写未被映射覆盖），浅色改 `#f5f8ff`、warning 改 `#fff6f5`。②主题系统：浅色 = `:root` 默认；深色 = `[data-theme="dark"]` 变量覆盖（iOS 深色规范：底 `#000`、卡 `#1c1c1e`、主色 `#0a84ff`、语义色深色变体）+ 组件覆盖层（输入框/凹槽/导航/画图工具栏/模式轨道/复选框等 v95 写死的黑白叠层逐项反转）。设置页新增「外观」卡（浅色/深色分段按钮 `.theme-switch`）；主题只存本机 localStorage `mobile-ledger-theme-v1`（与隐私模式同模式，**不进 state、不随云同步**，按设备记）；index.html 头部内联脚本在 CSS 前套用主题防闪白，applyTheme 同步 `theme-color` meta 并重渲染；两张 SVG 图的网格线/数据点底色经 `chartGridColors()` 随主题切换。静态+功能验证 18/18（深/浅两套图表配色实测）；线上确认 SW 已切 v96、线上 CSS 含深色覆盖层 |
| 2026-11-25 | `16d3c9f` | **苹果风浅色换皮（v95）**：用户选定 C 方案（iOS 风）后整体换皮，**只改样式与颜色常量，不动任何功能/数据**。styles.css 变量全量映射：`color-scheme: light`、页面底 `#f2f2f7`、卡片纯白、文字 `#1c1c1e/#3a3a3c`、次要文字 iOS 灰、主色 `#007aff`、语义色换 iOS 系统色（绿 `#34c759`/红 `#ff3b30`/橙 `#ff9500`/紫 `#af52de`）、阴影大幅减淡、去掉 body 深色径向光晕。硬编码颜色分层映射：白色叠层（65 处）按透明度档位翻为黑色叠层、黑色凹槽改浅灰填充、旧薄荷绿/蓝/紫/红/黄 rgba 家族统一换 iOS 色值；底部导航改白色半透明 + 激活项浅蓝胶囊（不再实心填充），花完预警安全徽标改显式 iOS 绿（主色变蓝后不能再跟 var(--mint)）。⚠️ 映射教训：先插入的白色半透明面（导航/画图工具栏）会被后续正则二次翻转成黑色，交付前必须专项扫描 `rgba(0,0,0,0.88/0.92/0.94)` 这类高透明黑面并逐个核对语义。app.js 图表配色同步：走势线涨绿跌红、预警图实线蓝/推算虚线按档位绿橙红、发钱日紫线、网格改黑色低透明、数据点白底；画图默认笔色与导航图标色板换 iOS 蓝系；drawing.js 默认色 `#0d9488`→`#007aff`。index.html `theme-color`、manifest 背景/主题色、icon.svg 均同步浅色。静态验证 18/18 + 预警图逻辑测试全过；线上确认 SW 已切 v95、线上 CSS 为浅色变量 |
| 2026-11-25 | `d47d160` | **花完预警图（v94）**：预警卡下方新增纯 SVG 图 `#forecastChart`（复用 `.trend-chart-container` 与 `.trend-axis-label` 样式）：实线 = 最近 8 天窗口内实际余额（与预警同一口径，按日历日定位 x 而非记录序号）；虚线 = 从今天余额按日均花销直线推算到 0，颜色随预警档位（安全薄荷绿/刚好黄/危险红）；紫色竖虚线标发钱日（假期模式标假期结束），推算见底日在图范围内时另标「预计花完 M/D」竖线与日期；时间轴终点 = max(发钱日, 预计花完日)，runway 封顶 45 天防图拉爆；图下图例注明实线/虚线含义（日均金额走 `fmtMoney` 与隐私模式一致）。预警数据不足时图容器清空。静态验证 11/11 + 图表逻辑测试 10/10（危险/安全/刚好三档颜色、发钱与花完标记、稀疏记录空图、假期标签、45 天封顶）；线上确认 SW 已切 v94、线上 app.js 含 `renderForecastChart` |
| 2026-11-25 | `4ddafd6` | **花完预警 + 存钱目标卡（v93）**：用户明确拒绝逐笔「记一笔」（工作流是晚上回宿舍看各账户余额直接填总数），两个新功能都只吃现有每日记录快照、零新增输入。①花完预警（计算页新卡 `#forecastBody`）：`getSpendForecast()` 只统计完整落在最近 8 天内、且余额下降的记录区间（发钱/收入日余额上升不算花销；跨界长区间整段剔除，否则十几天落差会污染日均——逻辑测试 case5 踩过此坑），日均花销 = 下降总额 ÷ 下降天数；还能撑天数 = 总余额 ÷ 日均。与 `getDivisorDays()` 目标日比较三档：≥目标+2 安全（薄荷绿）/ ≥目标 刚好（黄）/ <目标 危险（红，给出预计花完日期、早几天、每天最多花多少、日均要降多少）。记录 <3 条或下降天数 <2 时显示攒记录提示。②存钱目标卡（计算页新卡 `#savingsBody`）：`state.savingsGoal` 单目标 `{name,target,saved}`，`normalizeSavingsGoal()` 归一化（对象才保留，target=0 不丢目标防误编辑丢数据；旧存档/云端无此字段自动为 null 不影响迁移）；已存/目标金额复用全局 `.editable-value` 行内编辑（path=`savingsGoal.saved/target`），名称/新建/删除走 prompt/confirm（同欠款项模式，名称 `escapeHtml`）；进度条复用 `.repay-progress` 类。静态验证 20/20 + 预警算法逻辑测试 5/5（稳态花销/收入日/记录不足/隔日记录/窗口外旧记录）；线上确认 SW 已切 v93、线上 app.js 含新函数、首页含两新卡容器。顺手修正本文件文件结构表过时的「4 个底部导航」描述 |
| 2026-11-25 | `2b21ba4` | **导航图标长按拖动排序（v92）**：①触摸长按 500ms 进入拖动（图标放大浮起 `.dragging`），移动时 `elementFromPoint` 实时重排 DOM，松手按 DOM 顺序重建 `navLinks` 并 `saveNavLinks()` 持久化；长按不移动直接松手仍打开编辑弹窗（原长按行为改到松手时触发）②桌面鼠标按住拖动（>6px）同样排序，拖后紧随的 click 由 `longFired`/`openedAt` 守卫吞掉③「+」添加按钮不参与排序，悬停其上 = 移到末尾；`touchcancel` 取消拖动并重渲染恢复④每项挂 `_linkRef` 回收链接对象，提交后 `renderLinksGrid()` 重绑下标。静态验证 16/16（语法+关键断言+零 @media）；线上确认 SW 已切 v92 |
| 2026-10-27 | `9f5653b` | **每天记录保存精确时间（v91）**：①「保存今日记录」新增 `time` 字段（本地 HH:MM:SS），记录卡片日期行显示 `10月27日 23:49:18 在校`（`.record-time` 小号灰字 tabular-nums），旧记录无 time 不显示②顺手修同类根因 bug：`toISOString()` 是 UTC——中国时区凌晨 0~8 点保存会记成前一天、月底保存可能归错月。统一改 `getLocalDateStr()` 本地日期，涉及 4 处：记录保存日期、记录月份分组默认展开判断、切假期模式的 `holidayStartDate`、`holidayEndDate`（+holidayDays 天，此前会偏早一天）。无头实测 11/11：时间格式/同日去重更新时间/刷新持久化/旧记录兼容/走势图正常；v90 欠款回归 12/12 |
| 2026-10-26 | `858cf30` | **总欠支持自定义欠款项（v90）**：数据模型改 `debtItems[]`（id/name/color/total/monthlyDue/plan），不再固定白条+花呗。①总欠卡片公式行带名称标签（`白条 2382.52 + 花呗 590.76 = ...`），金额仍可点选行内编辑（path=`debtItems.N.total`）②公式下方管理条：每项一个胶囊（点名称改名、✕删除带确认），末尾「＋添加欠款」（prompt 输入名称+金额），配色盘 red/blue/mint/purple/yellow 循环③还款计划弹窗动态渲染每项的 12 个月视图④旧 `debts`/`monthlyRepay`/`repayPlan` 自动迁移到 debtItems（id 固定 baitiao/huabei 保计划数据），且每次 saveState 刷新旧字段镜像——未升级的旧设备拉云存档不会清零白条/花呗⑤公式行 `formula-main` 改 `flex-wrap:wrap`（名称+金额 `.formula-group` 成组不拆散），多项时自动换行不再横向截断总和⑥修复：全新安装走 `clone(sampleState)` 不过 normalizeState 导致镜像缺失。无头实测 23/23：添加/改名/删除/撤销/刷新持久化/行内改数/弹窗3分区/进度累计/v89旧格式迁移全过；4项长名称 DOM 实测 0 重叠 0 溢出 |
| 2026-08-31 | `b8b03b3` | **修复导航点不了 + 阶段日期选择器失效（v89）**：①导航图标短按不跳转——v87 为拦截 iOS 长按选字加的 `touchstart preventDefault` 同时吞掉了合成 click；改为三通道互斥：touchend 派发跳转（600ms 防重复）+ 桌面 mouse click + 500ms 长按编辑 ②点「设目标日期」无反应——旧实现用隐藏 input，`showPicker()` 展开日历的瞬间 blur 处理器就把 input 移除导致选择器立即关闭；改为行内可见日期行（input + 确定/清除按钮），无 blur 竞态。无头实测：短按正确打开 17wanxiao URL、日期成功保存为 2026-10-15 且显示「剩 8 天」 |
| 2026-08-31 | `fc196af` | **任务行 label→div（v88）**：修复「点文字编辑时误触完成任务」——根因是任务行用 `<label>` 包裹 checkbox，行内任意点击都会转发给 checkbox。改 `<div>` 后：点文字=仅编辑、点方框=仅切换完成。无头实测：点文字后完成数不变+改名生效；点方框不弹 prompt |
| 2026-08-31 | `f921709` | **备忘录 5 项修复（v87）**：①任务可编辑（点文字改名称/提示）+ 可移动（↑↓按钮，边界禁用）②删除无用的静态 ⏱/💰 标签 ③阶段新增「📅 目标日期」（自定义日期选择器，显示剩余天数：剩N天/就是今天/已过N天）④导航长按改用 `passive:false` + `preventDefault`，iOS 不再选中文字（编辑弹窗 500ms 仍正常）⑤topbar 改 `align-items:flex-start` + `.top-actions flex-shrink:0`，撤销/恢复按钮在全部 5 页顶部 16px 完全平齐（此前 center 对齐+mode-switch 隐藏时漂移）。无头实测：移动生效、日期按钮渲染、UR top 计算页=设置页=16px |
| 2026-08-31 | `58426de` | **撤销微信/支付宝跳转（v86）**：用户决定不搞跳转 → 删除微信一键流、支付宝通道、帮助面板、copyText/showToast、wechat/alipay 标记、角标与开关样式，恢复「点击直接打开网站」。两个学校链接保留为普通链接。反向迁移 `mobile-ledger-links-migrate-v86` 清理手机上的「支付宝充值」残留 |
| 2026-08-31 | `c6f8a6e` | ~~支付宝充值通道（v85）~~ 已撤销 |
| 2026-08-31 | `3726651` | **微信链接一键流**（v84）：用户嫌 4 步面板麻烦 → 点击微信专属链接直接「自动复制 + 拉起微信 + 顶部 toast 提示」，用户只需在微信粘贴。复制失败才弹手动面板兜底。`copyText()`（clipboard+execCommand）/`showToast()`/`handleWechatLink()` |
| 2026-08-31 | `8597948` | **导航页微信专属学校网站**（v83）：新增「校园卡充值 💳」「智能水电 ⚡」默认链接（带绿色「微」角标）。原理：17wanxiao 系网站依赖微信公众号 OAuth，一次性 code 离开微信即失效（「用户不存在」）。链接编辑弹窗加「微信内打开」开关 |
| 2026-08-31 | `179c2a9` | **任务页「计划」层**（v80）：数据 v2 `{currentPlan, plans:[{name,currentStage,stages}]}`，旧数据自动迁移；计划横滑条 + ＋新计划 + 🗑删此计划；删除 FAB 下方「任务」文字 |
| 2026-08-31 | `f328236` | FAB 图标居中根治（v81）：`<span class="nav-fab-circle">` 真实圆容器 + svg 为 flex 子元素（align/justify center），CDP 实测 dx=0.00 dy=0.00 |
| 2026-08-31 | `d45d3e9` | 导航高亮修复（v79）：switchView 改防御式遍历（`Array.from(navBtns).find(b => b.dataset.view === viewId)`）；「每月发生活费日」改回数字输入 |
| 2026-08-31 | `c128cd3b` | **任务列表复选框 iOS 渲染 bug 已修复**：`.tasks-check-item input[type="checkbox"]` 加 `appearance:none` 完全自绘（圆角边框/未勾选半透明底/勾选薄荷绿 `#14b8a6`+SVG 白对勾）。关键坑：全局 `input` 规则 padding 11px 14px + flex `min-width:auto` 会把自绘 checkbox 撑到 30×46 → 必须 `padding:0; min-width:0; min-height:0`。已验证（Playwright 393×852 视口计算样式+点击切换+截图）。SW v82 |
| 2026-08-31 | 已确认 | 底部导航悬浮图标居中：代码层四边 16px 绝对居中；用户照片"偏移"为拍摄透视，非 bug |
| 2026-08-27 | `c302e1d` | 绘图：工具栏改单行横向滚动(修复按键重叠) + 画布改白色面板(网格/选中框/默认笔色适配白底) |
| 2026-08-10 | `1f72c44` | 假期模式：隐藏「还款后生活费」模块（school-only），总欠/还款计划保留 |
| 2026-08-10 | `645749d` | 绘图手机端修复：全屏画布、pinch缩放bug、四角resize手柄+浮动删除/复制栏、工具栏横向滚动 |
| 2026-07-30 | `64b1ace` | 还款计划：12个月视图 + 每月未还/✓已还切换按钮（进度=已还月份累计） |
| 2026-07-30 | `80e2ab3` | 还款计划弹窗：删手动按钮，改自动计算(逐月计划累计)，红蓝两路每月可自定义金额 |
| 2026-07-29 | `6cb7965` | 修复4问题：假期颜色(红+琥珀)、已还进度条逻辑(本月已还/待还)、自定义分期行、云同步覆盖保护 |
| 2026-07-29 | `715d42e` | Drawing v2：画笔/直线工具、世界坐标缩放平移、命中检测、撤销重做、网格切换 |
| 2026-07-28 | `b737bb3` | 走势图月切换器 |
| 2026-07-28 | `36417ba` | 走势图升级：平滑曲线、渐变填充、发光线条 |
| 2026-07-28 | `f182b9a` | 恢复 record-grid/report-grid 两列布局 |
| 2026-07-28 | `c227bf7` | 修复布局偏移：删除 @media(max-width:360px) + 修复 :root CSS 结构 |
