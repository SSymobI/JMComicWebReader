# JMComic Web Reader 项目规格说明书（PROJECT_SPEC）

> 状态：**v1.0 — 当前产品与交互规格**
> 定稿日期：2026-12-23
> 需求来源：
> - 用户需求：输入 JM 号检索漫画详情、在线阅读、生成分享卡片、本地历史记录；使用 Nuxt 构建，部署到免费额度的 Cloudflare Pages，预期规模约 10 人/日。
> - 需求可行性分析：会话 `ses_d5ed904c1ffdT3Ok7yHyBt2jAX`（2026-12-23）。
> - 接口基线：[`docs/JMComic-API.md`](./JMComic-API.md)（上游基线提交 `47daf94d99d72342b33267940b43395861767d24`，2026-12-15）。
> - 生产部署配置参考：`https://github.com/SSymobI/PicaComicStatistics`。
> - 决策记录：Q1–Q28 全部确认，见第 10.2 节。

---

## 1. 文档目的与效力

本文档是后续实现、测试、部署配置与验收的唯一产品需求依据。实现者仅凭本文档与 `docs/JMComic-API.md` 即可完成开发，不需要再向需求方追问产品决策。

- 文中“必须”“不得”为硬性要求；“应该”为默认实现方式，偏离时必须在代码或文档中说明理由。
- 所有界面文案以本文档给出的字符串为准；未明确的装饰性细节可按视觉基线自行处理，但不得改变页面结构、字段、路由与交互语义。
- 文末决策记录仅用于追溯，正文与决策记录冲突时以正文为准。

---

## 2. 产品概述

### 2.1 产品定位与成功标准

**JM Reader** 是面向小范围用户的只读 JMComic 漫画浏览站。用户输入 JM 号或本子/章节链接，直接进入对应本子的封面与详情页，选择章节后在同一布局中纵向阅读；可生成漫画分享卡片，并在浏览器本地保留最近浏览记录。

首期成功标准：

1. 输入有效 JM 号（含链接、章节 ID）可到达正确本子的详情页；非法输入有就地提示。
2. 多话系列可浏览章节列表、切换上一话/下一话；单本隐藏章节切换控件。
3. 章节图片可正确还原并纵向连续阅读；单页失败不影响其他页；空章节/接口异常有明确界面。
4. 分享卡片可生成、预览并导出为 1080×1800 PNG；支持的浏览器可使用 Web Share。
5. 历史记录在刷新后保留，按最近访问倒序展示，可单条删除与清空，最多 50 条。
6. 全部自动化门槛通过，且本地可完成生产构建与 Cloudflare Pages 产物检查。

### 2.2 用户与核心场景

| 场景 | 流程 |
| --- | --- |
| 搜本子阅读 | 首页输入 `404884` / `JM404884` / 本子链接 → `/album/:id` → 点击章节或“开始阅读” → `/read/:photoId` 纵向阅读 |
| 章节链接归一 | 输入 `https://.../photo/413446` 或章节 ID → `/album/413446` 归一为所属本子 `/album/400222?chapter=413446`，定位并高亮该章节，不自动进入阅读器 |
| 生成分享卡片 | 漫画页信息栏点击“生成分享卡片” → 弹窗预览 → 下载 PNG 或系统分享 |
| 回访历史 | 回到首页查看历史区 → 点击记录回到对应漫画 → 再次访问刷新时间与排序 |
| 异常访问 | 不存在的 JM 号显示“未找到”；上游故障显示可重试提示；单页图片失败仅该页可重试 |

### 2.3 首期范围

- 单站点 SPA：首页、漫画详情/阅读合并页、分享卡片弹窗、404 兜底。
- 站点名称 `JM Reader`；公开只读；`noindex`；页脚含 18+ 与非官方免责声明。
- 仅使用移动端 App API 的只读接口 `/setting`、`/album`、`/chapter`、`/chapter_view_template` 与图片 CDN；不调用任何写接口。
- 服务端仅提供两个极薄 Pages Functions 接口：`/api/scramble/:id` 与 `/api/cover/:id`。
- 本地历史仅使用 `localStorage`；无账号、数据库、云同步。
- 本地开发环境验收 + 可交付的 Cloudflare Pages 配置；生产发布由需求方后续通过 Cloudflare MCP 或 GitHub 仓库接入 Cloudflare Pages 验证。

### 2.4 明确不在首期范围（反目标）

账号登录/注册/JM 凭据、点赞/收藏/评论/追更/签到等写操作、关键词/分类/排行/搜索发现、云端同步、阅读进度/续读、离线下载或图片缓存、PWA/Service Worker、服务端数据库、后台管理、原生 App、多语言、服务端生成分享图或动态 OG 预览、独立历史页、横向翻页/双页/手势缩放、E2E/Playwright 测试、实网冒烟测试、GitHub Actions 自动部署。

---

## 3. 路由与全局界面

### 3.1 页面范围

全部页面仅限 3.2 节所列路由，不再新增页面；移动端与中间尺寸由本文档的响应式规则推导。页面结构、信息项与视觉方向以本文档为准。

### 3.2 路由

| 路径 | 页面/职责 |
| --- | --- |
| `/` | 首页：品牌区、搜索框、历史区、背景走马灯、页脚 |
| `/album/:albumId` | 漫画页封面状态。参数可为本子 ID 或章节 ID；成功后按 4.4 归一 |
| `/read/:photoId` | 漫画页阅读状态，使用与 `/album/:albumId` 相同的顶栏 + 主区 + 信息栏布局；直接访问也能加载所属本子与章节列表 |
| 其他未匹配路径 | 404 兜底：显示“页面不存在”“返回首页” |

规则：

- `/album/:id` 需要高亮章节时使用查询参数 `?chapter=:photoId`；其他查询参数忽略。
- 从首页/顶栏搜索章节 ID 或章节链接时一律先进入 `/album/:id`，不得直接进入 `/read/:photoId`。
- 章节选择、上一话/下一话、阅读器“返回封面”等导航使用上述路由；浏览器前进/后退必须正常工作，同一组件内路由参数变化时需重新加载并中止过期请求。
- 路径参数只接受规范数字 ID（见 4.1）；不合法时页面直接显示对应“未找到”状态，不请求上游。

### 3.3 全局布局与视觉基线

**基础参数**

- `<html lang="zh-CN">`；默认标题 `JM Reader`；页面加载后标题可更新为 `JM{id} · JM Reader` 或 `{章节名} · JM Reader`，卸载/404 恢复。
- `app.head` 设置 `<meta name="robots" content="noindex, nofollow">`；`public/robots.txt` 为 `User-agent: *` / `Disallow: /`。
- 系统字体栈：`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`；不加载外部字体。
- 颜色 token（Tailwind 4 `@theme` 或 CSS 变量）：页面 `#F5F6F8`、表面 `#FFFFFF`、主文本 `#111827`、次文本 `#6B7280`、边框 `#E5E7EB`、品牌/主操作 `#E5484D`（hover `#C93A40`）、阅读器背景 `#0B0D10`、阅读器工具栏 `#15181D`、阅读占位 `#2B3038`、阅读器文本 `#F3F4F6`。
- 圆角 8–16px；不引入外部图片、图标 CDN 或字体 CDN；图标可用内联 SVG。
- 每页提供跳转链接“跳到主要内容”，指向 `<main id="main-content">`，聚焦时可见。

**主题与暗色模式**

- 默认跟随用户设备的 `prefers-color-scheme`：设备偏好深色时启用黑暗模式，否则使用浅色；用户未手动切换前，系统主题变化实时生效。
- 手动切换使用 `ThemeToggle` 开关：40px 圆形按钮，`role="switch"`，`aria-label="黑暗模式"`，`aria-checked` 反映当前是否深色；浅色显示太阳图标，深色显示月亮图标。切换后写入 `localStorage` 键 `jm-theme:v1`（值 `light` 或 `dark`），刷新后保持明确选择；存储不可用时不阻断切换。
- 首页右上角与站内顶栏的 GitHub 入口左侧均显示该开关（首页不设顶栏）。
- 深色主题覆盖页面背景、表面、主/次文本、边框、骨架屏与阴影等 token，并将 `color-scheme` 设为 `dark`；浅色主题保持上述浅色基线。
- 阅读区（`/read/:photoId`）始终使用深色阅读背景与工具栏，不随浅色主题变浅；分享卡片 Canvas 画布保持白底。
- 所有页面底部均渲染 `footer`（`role="contentinfo"`），文案固定为：
  > 本站为非官方第三方工具，与 JMComic 官方无关。内容可能包含成人向信息，仅限 18 岁及以上用户访问。
- 所有异步区域必须有加载、成功、空（适用时）、失败与重试界面；任何失败不得白屏。

**站点顶栏（AppHeader）**

- 仅 `/album/:albumId` 与 `/read/:photoId` 渲染；各宽度均为单行布局，`<1024px` 高度 56px、`≥1024px` 高度 64px；背景白色，底边框 `#E5E7EB`，`position: sticky; top: 0; z-index: 40`。
- 左侧：站点 Logo 图标（`/favicon.ico`，圆形裁切）+ 站名 `JM Reader`，整体为指向 `/` 的 NuxtLink，`aria-label="JM Reader 首页"`；`<480px` 只显示 Logo 图标，`≥480px` 显示站名，仍保留完整可访问名称。
- 中部：全局搜索框（SearchBox）在品牌与右侧操作区之间的剩余空间内水平居中（左右间距一致），宽度随可用空间收缩；紧凑模式最大宽度 `<1024px` 为 400px、`≥1024px` 为 520px。任何宽度均不得横向溢出。
- 最右侧：`ThemeToggle` 主题开关（见 3.3 暗色模式）位于 GitHub 图标链接左侧。
- 最右侧：GitHub 图标链接，点击在新标签页打开 `https://github.com/SSymobI/JMComicWebReader`，`rel="noopener noreferrer"`，`aria-label="在 GitHub 查看项目源码（在新标签页打开）"`，保留 40px 触控区域。
- 不设其他导航项（不提供独立历史页、菜单、登录入口）。
- 移动端阅读状态（`<1024px`、`/read/:photoId` 的 ready 状态）：第一页完全离开可视阅读区（以 sticky 阅读工具栏底部为界）后顶栏平滑收起隐藏，滑回第一页可视区域时重新展开；切换章节回到顶部时显示。隐藏与显示使用约 200ms 的高度/透明度过渡并遵守 `prefers-reduced-motion`；隐藏期间通过 `inert`/`aria-hidden` 避免键盘焦点落入；加载/错误状态、`/album` 页面与 `≥1024px` 桌面端不隐藏顶栏。

**响应式断点**

| 区间 | 规则 |
| --- | --- |
| `<768px` 移动 | 页面左右内边距 16px；主内容单列全宽；信息栏改为右侧抽屉（见 4.5）；阅读区全宽 |
| `768–1023px` 平板 | 主内容最大宽度 760px 居中；信息栏仍为抽屉 |
| `1024–1279px` 桌面窄 | 顶栏 64px；主内容 + 右侧 360px 信息栏两列，列间距 24px，容器最大宽度 1200px；不显示左侧留白列 |
| `≥1280px` 桌面宽 | 容器最大宽度 1600px，左右内边距 24px；三列网格 `minmax(0,1fr) minmax(0,760px) 360px`，列间距 32px；第一列为无功能留白，第二列为主内容（最大 760px），第三列为信息栏 |

- 任何宽度（重点验收 360–430px 与 ≥1280px）不得出现横向滚动条；长标题、作者、标签、章节名必须换行、截断或省略。
- 触控目标建议不小于 44×44px；焦点环始终可见；主要操作可键盘访问。

### 3.4 全局错误与状态文案

| 场景 | 标题/主文案 | 辅助文案/操作 |
| --- | --- | --- |
| 搜索输入非法 | `请输入有效的 JM 号、链接或抽象文本` | 就地显示在搜索框下方，`role="alert"`，保留用户输入 |
| 本子未找到 | `未找到该 JM 号` | `请检查输入后重试`；链接 `返回首页` |
| 本子接口不可用 | `接口暂不可用，请稍后重试` | 按钮 `重试` |
| 本子数据异常 | `接口数据异常，请稍后重试` | 按钮 `重试` |
| 章节未找到 | `未找到该章节` | `请检查链接或返回首页重试`；链接 `返回首页` |
| 章节接口不可用 | `章节加载失败，接口暂不可用` | `请稍后重试`；按钮 `重试`、`返回详情`（未知所属本子时用 `返回首页`） |
| 章节数据异常 | `章节数据异常，请稍后重试` | 按钮 `重试`、`返回详情`/`返回首页` |
| 章节无图片 | `本章节暂无可用图片` | `可尝试重试或返回详情`；按钮 `重试`、`返回详情`/`返回首页` |
| 信息栏失败 | `漫画信息加载失败` | 按钮 `重试`；未找到时 `未找到所属漫画信息` |
| 分享卡片失败 | `卡片生成失败` | 按钮 `重试` |
| 404 | `页面不存在` | `你访问的页面不存在或已被移除`；链接 `返回首页` |

通用占位文案：封面缺失 `暂无封面`；作者缺失 `未知作者`；简介缺失 `暂无简介`；标签为空 `暂无标签`；历史为空 `暂无浏览记录`。

---

## 4. 功能规格

### 4.1 JM 号输入解析

搜索框（首页大搜索框与顶栏搜索框共用解析函数与提示）接受：

1. 纯数字：`404884`；
2. `JM` 前缀，不区分大小写，`JM` 与数字之间允许空白：`JM404884`、`jm404884`、`JM 404884`；
3. 本子/章节链接（`http://` 或 `https://`）：路径匹配 `/album/<数字>`、`/albums/<数字>`、`/photo/<数字>`、`/photos/<数字>`（允许末尾 `/` 与任意查询串），或查询参数 `id=<数字>`；
4. 抽象文本：文本中包含至少一个 Unicode 字母且至少包含两个数字段，例如 `双刀侠在35分钟内搓了0次背，掉下来234次`、`加里奥10分钟5级打20拳打出了63伤害`。

解析规则：

- 先 `trim` 首尾空白；匹配到的数字串去除前导零，得到规范数字 ID；若结果为空、为 `0`、超过 `Number.MAX_SAFE_INTEGER` 或不是纯数字，则判定非法。
- 文本中若出现显式 `JM` 号（`JM`/`jm` 后接数字串，且前后不紧邻 ASCII 字母或数字），优先提取该数字串，忽略文本中的其他数字。
- 否则按抽象文本规则提取：文本须含至少一个 Unicode 字母（`\p{L}`）且至少有两个数字段（`\d+`）；按出现顺序拼接全部数字段，再按上述规则规范化与校验。没有字母或少于两个数字段的普通文本不作为抽象文本解析；带 `scheme:` 前缀的字符串仅按链接规则解析，不误走抽象文本提取。
- 解析成功仅返回 `{ id: string }`，不判断该 ID 是本子还是章节；随后导航到 `/album/${id}` 由页面请求与归一。
- 解析失败：不发起请求、不导航，在搜索框就地显示 `请输入有效的 JM 号、链接或抽象文本`（`role="alert"`），用户修改输入后清除错误。
- 顶栏搜索框错误提示以浮层或紧凑区块显示在输入框下方，不能引起页面横向溢出。
- 示例：`000404884` → `404884`；`https://18comic.vip/album/404884/?x=1` → `404884`；`https://example.com/photo/413446` → `413446`；`https://example.com/album/?id=400222` → `400222`；`双刀侠在35分钟内搓了0次背，掉下来234次` → `350234`；`加里奥10分钟5级打20拳打出了63伤害` → `1052063`；`0`、`abc`、`jm`、`版本 12`、`https://example.com/search/photos?search_query=404884`、`https://example.com/2024/123` 均非法。
- 路径参数 `/album/:albumId`、`/read/:photoId` 以及服务端接口 ID 复用同一规范 ID 校验（只接受无前导零的规范数字串）。

### 4.2 首页

结构与布局（桌面居中单列，最大宽度 720px；移动端占满宽度）：

1. **背景走马灯**：全视口固定/绝对定位在内容后方，`overflow: hidden`、`aria-hidden="true"`、`pointer-events: none`。使用提交到 `public/carousel/` 的 5 张本地静态背景图（`bg_1.webp`–`bg_5.webp`，竖版漫画风插画），双份轨道横向无缝循环滚动（如 60s 线性无限循环），低对比度（不透明度约 0.12–0.20），上覆浅色渐变遮罩保证文字可读。不得调用 JM 接口或使用外部图源。`prefers-reduced-motion: reduce` 时停止滚动，仅静态展示。
2. **品牌区**：站点 Logo 图标（`/favicon.ico`，直径桌面约 72px、移动约 56px，圆形裁切）+ 站名 `JM Reader`（桌面 36px、移动 28px 粗体）；整体可点击回 `/`。
3. **搜索框**：品牌区下方，大尺寸输入框（高度 ≥56px，圆角 12px，白底、边框/阴影），左侧搜索图标，输入框 `aria-label="搜索 JM 号或链接"`，placeholder `输入 JM 号、链接或抽象文本`，右侧主按钮 `检索`（窄屏可仅图标但保留可访问名称）。Enter 或点击按钮提交，按 4.1 解析；成功后 `router.push('/album/' + id)`，失败就地提示。
4. **历史记录区**：搜索框下方，白底圆角卡片，宽度与搜索框一致。标题行左侧 `浏览记录`，右侧 `清空全部` 按钮（无记录时隐藏）。内容规则见 4.3。
5. **GitHub 与主题入口**：视口右上角固定显示主题开关与 GitHub 图标链接（主题开关在左），GitHub 链接点击在新标签页打开仓库，`rel="noopener noreferrer"`，保留 40px 触控区域；主题开关见 3.3 暗色模式。
6. **页脚**：位于首页最底部，仍在正常文档流中。

首页不设顶栏，不展示搜索结果列表。

### 4.3 本地历史

**存储模型**

- 仅使用 `localStorage`，键名固定 `jm-history:v1`；值为 JSON 数组，元素：
  ```ts
  interface HistoryEntry {
    jmId: string;      // 规范数字字符串，所属本子 ID
    name: string;      // 最近一次成功加载的本子名称
    visitedAt: number; // 毫秒时间戳
  }
  ```
- 不存封面、章节、页码；不写 IndexedDB；不做云同步。

**写入规则（upsert）**

- 触发时机：
  1. `/album/:albumId` 成功加载并归一所属本子后；
  2. `/read/:photoId` 成功加载所属本子元数据后（首次进入及同本子内切换章节均刷新）。
- 写入时使用当前 `visitedAt = Date.now()`；同一 `jmId` 先去重，再插入新记录，按 `visitedAt` 降序排序，截断为最多 **50 条**（淘汰最旧）。加载失败、未找到、仅有章节数据但无本子元数据时不写入。
- 每次变更立即写回 `localStorage`；写入异常（配额、隐私模式、安全异常）必须被捕获，内存状态仍可更新，不得导致页面崩溃。

**读取与清洗**

- 读取时解析失败（非 JSON、非数组）视为空历史。
- 丢弃非法条目：`jmId` 不是合法规范 ID、`name` 去空白后为空、`visitedAt` 非有限正数。同 `jmId` 重复时保留 `visitedAt` 较大者；按时间降序排序并截断至 50 条。
- `localStorage` 不可访问时返回空历史。

**展示与操作**

- 历史区直接展示全部已存记录（最多 50 条），列表容器最大高度约 360px，超出内部纵向滚动。
- 每条记录展示：`JM{jmId}`、名称、本地时间 `YYYY-MM-DD HH:mm`（本地时区、补零）；顺序为最近访问在前。
- 点击记录主体进入 `/album/{jmId}`；点击右侧删除按钮仅删除该条（无确认），按钮可访问名称为 `删除 ${name}（JM${jmId}）的浏览记录`。
- `清空全部` 打开确认弹窗：标题 `清空浏览记录`，正文 `确定清空全部本地历史记录吗？此操作不可撤销。`，按钮 `清空` 与 `取消`；确认后清空存储与界面，取消不做变更。
- 空态：卡片内居中显示 `暂无浏览记录`。

### 4.4 漫画页：封面状态 `/album/:albumId`

**数据加载与归一路由**

1. 校验 `:albumId`；不合法则直接显示“未找到该 JM 号”，不请求上游。
2. 页面立即进入加载态：主内容区显示加载占位，信息栏显示骨架屏（见 4.5）；并行触发 `/setting` 配置获取（非阻塞）与本子加载。
3. 适配器请求 `/album?id=:albumId`，按 5.2 归一：
   - 若识别出输入为章节 ID（返回 `series_id` 非 `0`/空/自身，或返回的本子 ID 与输入不同且章节列表包含输入 ID），继续请求所属本子详情，并记录高亮目标章节 ID；
   - 成功后将地址规范化为 `/album/{所属本子ID}`；存在高亮目标时附加 `?chapter={目标章节ID}`（使用 `router.replace`，不新增历史记录）；若目标 ID 不在章节列表中，移除 `chapter` 查询参数且不高亮。
4. 成功后写入 Pinia 会话缓存与历史记录；若请求期间路由已变化或用户离开，丢弃过期响应。

**主内容区（未选择章节时）**

- 居中展示本子封面：容器宽度 `min(100%, 420px)`、宽高比 2:3、圆角 12px、浅灰背景、细边框/阴影；使用原始封面 URL（经当前图片域名拼出，见 5.3）直接 `<img>` 展示，`object-fit: cover`，`alt="{name} 封面"`；加载失败切换为灰底占位并显示 `暂无封面`。
- 封面下方居中主按钮 `开始阅读`：进入排序后的第一章（单本即唯一章节）对应的 `/read/{chapterId}`。
- 本区域不重复展示完整简介、标签等侧栏信息；不展示评论、相关推荐、点赞/收藏操作。

**错误状态**

- 未找到：主内容区显示 3.4 的“未找到该 JM 号”状态，信息栏停止骨架屏并隐藏/显示空状态，顶栏搜索仍可用。
- 不可用/数据异常：主内容区显示对应错误状态与 `重试` 按钮；重试重新执行完整加载流程（忽略缓存）。
- 错误状态页面仍渲染顶栏、页脚，不白屏。

### 4.5 信息栏（ComicSidebar）

**加载方式**：信息栏组件使用异步组件懒加载；本子数据加载中或组件代码加载中均显示骨架屏（`aria-busy="true"`，`aria-label="正在加载漫画信息"`），骨架块布局对应封面缩略图、标题、统计、标签、简介、章节列表，避免布局跳动。加载完成后替换为真实内容。

**桌面端布局与折叠**

- `≥1024px`：显示在右侧栏，宽度 360px，`position: sticky; top: 88px`，最大高度 `calc(100vh - 112px)`；内部可滚动（章节列表在栏内滚动）。默认展开。
- 侧栏左边缘垂直居中位置有折叠把手按钮：展开与收起状态统一为贴边半胶囊按钮（`h-12 w-7`、`rounded-l-full`、无右边框、白底/深色表面底、边框 `#E5E7EB`、阴影与 hover 样式一致），使用内联 SVG 箭头；展开状态按钮贴在侧栏左缘，点击后侧栏向右收起，箭头指向右；收起状态按钮贴在浏览器右缘，点击后侧栏向左展开，箭头指向左。可访问名称为 `收起漫画信息`/`展开漫画信息`，维护 `aria-expanded` 并提供一致的 `title` 提示；按钮位置与侧栏宽度共用 300ms 过渡，折叠后侧栏内容收起，右边缘保留重新展开把手。折叠状态只保存在当前页面会话（Pinia/组件状态），不写 `localStorage`。折叠动画遵守 `prefers-reduced-motion`。
- 侧栏内边距约 20px；白底、圆角 12px、边框/阴影。

**移动/平板端（`<1024px`）**

- 信息栏改为从右侧滑出的抽屉，默认关闭；顶栏下方或阅读器工具栏内提供 `漫画信息` 按钮（`aria-controls`/`aria-expanded`）；主内容区封面状态也提供 `漫画信息` 入口。
- 抽屉宽度 `min(90vw, 360px)`，遮罩点击关闭，Esc 关闭，带关闭按钮 `关闭漫画信息`（可访问名称）；打开时焦点进入抽屉并限制在抽屉内，关闭后焦点归还触发按钮；打开时禁用背景滚动。

**内容与字段映射**

| 区块 | 展示内容 | 来源/规则 |
| --- | --- | --- |
| 封面缩略图 | 宽高比 2:3，约 112–128px 宽，圆角，直接展示封面；失败显示 `暂无封面` | `https://{imgHost}/media/albums/{albumId}.jpg`；不经过 `/api/cover` |
| 标题与身份 | 漫画名称（最多自然换行/必要时截断，完整内容可通过 title 或展开查看）；`JM{albumId}`；作者 | `name`；`id`；`authors.join(' / ')`，为空显示 `未知作者` |
| 统计项 | 四项，均带图标与可访问文本：`喜欢`=`likes`；`浏览`=`total_views`；`页数`=`total_photos`；`评论`=`comment_total` | 数字解析失败按 0 显示；**不显示收藏总数与评分**；数值可用千分位格式 |
| 标签 | 标签 chips，自动换行；为空显示 `暂无标签` | `tags` 去重 |
| 简介 | 保留换行；为空显示 `暂无简介`；长文可限高展开或完整展示 | `description` |
| 分享操作 | 按钮 `生成分享卡片`（图标 + 文案） | 本子数据加载完成后可用；点击打开 4.8 弹窗 |
| 章节区 | 标题 `章节` + 可滚动列表，每项显示章节名；当前阅读章节高亮（`aria-current="true"`）；点击项进入 `/read/{chapterId}`；高亮目标在侧栏可见时滚入视野中部 | 章节列表来自归一化 `chapters`；单本也显示唯一章节项；列表内部滚动，不撑破页面 |

侧栏加载失败时，在侧栏位置显示 `漫画信息加载失败` + `重试`（未找到时 `未找到所属漫画信息`）；在阅读状态中，侧栏失败不得阻断正文阅读。

### 4.6 阅读器状态 `/read/:photoId`

**加载与路由**

1. 校验 `:photoId`；不合法显示全页“未找到该章节”。
2. 主内容区立即显示加载态（深色阅读背景加载占位，文本 `正在加载章节…`）；同时并行加载：
   - 章节数据 `/chapter?id=:photoId`（含图片文件名列表）；
   - 所属本子数据（以 `photoId` 请求 `/album` 并按 5.2 归一；若章节返回的 `series_id` 对应其他本子 ID，则确保最终使用该本子）。
3. 章节有效后：获取 `scrambleId`（`/api/scramble/:photoId`，失败/超时回退 `220980`；若本章全部为 `.gif` 可跳过请求直接取 0）；初始化阅读器：`enabledCount = min(10, totalPages)`，从文件 `1` 开始。
4. 本子元数据有效后：`router.replace` 规范化当前高亮/路由无需改写 `/read/:photoId`；写入历史；更新侧栏并在章节列表中高亮 `photoId`；若本子章节列表缺少当前章节，则追加当前章节项，保证切换器可用。
5. 章节或本子加载失败时按 3.4/4.5 显示错误；切换章节时重置滚动位置到页面顶部（或主内容顶部），清空上一章阅读状态并中止未完成请求。
6. 所属本子缓存复用：从本子详情页进入阅读器，或在同一本子的章节间切换时，若当前会话缓存中已有包含该章节的本子，则直接复用缓存，信息栏保持 ready，不重新请求专辑接口、不显示骨架屏；仅首次无缓存进入时加载一次。章节整章重试（强制重载）或信息栏主动重试会绕过缓存重新请求并显示加载态。

**阅读器工具栏**

- 位于阅读主列顶部，`position: sticky`（移动端 `top: 56px`、桌面 `top: 64px`），深色背景 `#15181D`，白字，`z-index: 30`，内容可换行但不得横向溢出。
- 始终包含：`返回封面`（NuxtLink 到 `/album/{albumId}?chapter={photoId}`）、当前章节名（过长省略）。
- 页码标识：显示 `第 {当前页} / {总页数} 页`，总页数取当前章节 `images.length`；当前页按阅读区可视高度（扣除 sticky 工具栏）35% 处的参考线所在页计算，滚动与尺寸变化时更新；切换章节时重置为第 1 页；不设置 `aria-live`，元素提供 `aria-label="第 N 页，共 M 页"`，页数为 0/未知时不显示。页码标识为纯文本状态展示，不设边框、底色与圆角；移动端末行上下保留约 4px 外边距。
- 多话系列（章节数 > 1）额外包含：`上一话` 按钮、章节选择器（可访问名称 `选择章节`，当前章节选中）、`下一话` 按钮；处在首/末话时对应按钮 `disabled`。切换章节导航到 `/read/{目标章节ID}`。
- 单本/仅一个章节：隐藏 `上一话`、`下一话` 与章节选择器（不渲染或不可见），只保留 `返回封面` 与章节名。
- `<1024px` 额外包含 `漫画信息` 按钮打开侧栏抽屉。
- 移动端布局（`<1024px`）：第一行依次为 `返回封面`、章节名与右对齐的 `漫画信息` 按钮；多话章节导航独占下一行；页码指示器位于最末一行水平居中。`≥1024px` 保持页码指示器在前、章节导航在后的单行顺序。

**页面流与懒加载**

- 页面在深色背景（`#0B0D10`）纵向连续排列，一次一章，无横向翻页、双页、手势缩放。
- 每页一个块（block），宽度 100%，页面间无明显白边（间距 0–4px）。
- 初始只启用前 10 页（`enabledCount = min(10, total)`）。在章节末尾放置哨兵元素；哨兵接近视口（`rootMargin` 约 600px）且 `enabledCount < total` 时，每次再启用 10 页，直到全部启用。
- 已启用页只有在接近视口时才开始加载（每页独立 `IntersectionObserver`，`rootMargin` 约 800px，或等价逻辑），实现懒加载；尚未加载/未启用的页面显示深灰占位（`#2B3038`，初始宽高比约 3:4 或最小高度约 60vh），居中显示 `第 N 页`（N 从 1 开始）。
- 页面加载完成后替换占位：`num=0` 或 `.gif` 显示原始图片；`num>0` 显示还原后的 `<canvas>`。图片/画布等比适配列宽（`width:100%; height:auto; display:block`），保持原始宽高比，不得拉伸变形。
- 已加载页面若无障碍要求：`<img>` 的 `alt` 为 `第 N 页`；`<canvas>` 设置 `role="img"` 与 `aria-label="第 N 页"`。
- 全部页启用且滚动到章末时：多话系列显示底部导航 `上一话` / `下一话`（首末禁用；切换同上）；单本可不显示额外底部导航。

**单页失败与重试**

- 图片请求/解码失败时仅该页进入错误态：在页面块内显示 `第 N 页加载失败` 与按钮 `重试`（键盘可达），其他页面不受影响。
- 点击该页 `重试` 只重新加载该页（按 4.7 的图床轮换策略重试），不重新加载整章、不清空其他页面。重试期间该页显示占位态 `第 N 页` 或 `正在重试…`。
- 某页失败时后续批次与后续页仍正常加载。

**整章级错误**

- 适用：章节请求未找到、接口不可用、数据异常、重试后仍无图片/图片列表为空（`CHAPTER_EMPTY`）。
- 整章级错误替换阅读主区内容，仍保留顶栏、页脚；侧栏若可用仍展示；按 3.4 显示标题、说明、`重试` 及 `返回详情`（或 `返回首页`）按钮。整章重试重新执行章节加载、`scrambleId` 获取与首批页面初始化。

### 4.7 单页图片加载、图床回退与还原

**图片地址与图床顺序**

- 正文 URL：`https://{host}/media/photos/{photoId}/{filename}`；`filename` 取自章节 `images` 数组原样字符串（含后缀，不需要附加 `?v=`）。
- 图床候选列表：`/setting` 的 `img_host` 规范化后的主机名放在首位，其后按内置 `IMG_DOMAINS` 顺序补齐并去重；`/setting` 未完成或失败时直接使用内置列表。
- 每个页面块维护自己的尝试计数；每次尝试最多尝试 3 个不同图床（单请求超时 10 秒），首次从候选列表下标 0 开始，点击重试时将起始下标后移 3（按列表长度取模）。全部失败才进入页面错误态。
- 图片一律通过浏览器 `fetch(url, { mode: 'cors', credentials: 'omit', signal })` 读取（正文 CDN 返回 `Access-Control-Allow-Origin: *`），校验 HTTP 2xx 与 `Content-Type` 为 `image/*`；不得设置 `User-Agent`、`Referer`、`Cookie` 等受限请求头。

**解码与渲染**

- `num === 0` 或文件名以 `.gif` 结尾（不区分大小写）：将 blob 转为 object URL 或直接解码展示原图，不重排；使用后及时 revoke object URL。
- `num > 0`：优先 `createImageBitmap(blob)`，不支持时回退用 object URL 加载 `HTMLImageElement`（`crossOrigin = 'anonymous'`）；获取原始尺寸 `w × h`，创建同尺寸 `<canvas>`，按 5.8 的条带方案绘制；绘制后关闭/释放 bitmap 与 object URL。
- 若图片解码失败、Canvas 不可用或绘制异常，按单页失败处理。
- `.gif` 与 `num=0` 的图片必须保持原样，不参与条带重排；即使章节 `scrambleId` 有效也如此。

### 4.8 分享卡片

**入口与弹窗**

- 入口为信息栏按钮 `生成分享卡片`；弹窗可异步加载。弹窗标题 `生成分享卡片`，右上角关闭按钮可访问名称 `关闭`，支持 Esc、遮罩关闭；焦点限制在弹窗内，关闭后归还触发按钮；内容过高时弹窗内部滚动。
- 打开后生成卡片：并行等待 `document.fonts?.ready` 与封面获取（`fetch('/api/cover/{albumId}')`，校验 2xx 且响应为图片；失败/非图片/超时即视为无封面）。封面获取有 10 秒客户端超时。
- 生成中显示 `正在生成卡片…`；生成成功显示预览（等比缩放，最大宽度约 360px 且不超过弹窗可视高度）；生成失败显示 `卡片生成失败` + `重试`。
- 预览下方操作区：`下载 PNG`（生成成功后始终可用）；`分享`（仅当 `typeof navigator.share === 'function'`、`typeof navigator.canShare === 'function'` 且 `navigator.canShare({ files: [file] })` 为真时渲染）。
- `下载 PNG`：使用 `canvas.toBlob('image/png')` → blob → object URL → `<a download="JM{albumId}-share.png">` 触发下载；完成后释放 object URL；失败显示 `导出失败，请重试`（`role="alert"`）。
- `分享`：构造 `new File([blob], 'JM{albumId}-share.png', { type: 'image/png' })`，调用 `navigator.share({ files: [file], title: 'JM{albumId} 分享卡片' })`；用户取消（`AbortError`）静默忽略；其他失败显示 `分享失败，可尝试下载 PNG`。
- 关闭弹窗时释放预览 object URL/临时资源；重新打开重新生成。

**导出图像规格（固定 1080×1800，3:5，PNG）**

- 画布：`1080 × 1800`，背景纯白 `#FFFFFF`；无二维码、无站点品牌、无页脚、无其他文字或水印。
- 封面容器：`x=240, y=140, width=600, height=900`（2:3，圆角 12px 裁剪）。有封面时按 `cover` 方式居中裁切填充（`scale = max(600/imgW, 900/imgH)`，居中绘制，不变形）；无封面/加载失败时填充 `#F3F4F6`，居中显示 `暂无封面`（系统字体 40px，颜色 `#9CA3AF`，水平垂直居中）。
- 文本区在封面下方，水平居中于 `x=540`，使用系统字体栈，`textBaseline='top'`：
  1. 漫画名：顶部 `y=1120`，字重 700，字号 56px，行高 76px，最大宽度 840px，最多 2 行；超出 2 行时第二行末尾以 `…` 截断；颜色 `#111827`；空值用 `未命名作品`。
  2. 作者：位于标题实际行数下方 36px（即 `1120 + 行数×76 + 36`），字重 500，字号 40px，行高 56px，单行最大宽度 840px，超出以 `…` 截断；颜色 `#374151`；空值用 `未知作者`。
  3. JM 号：位于作者下方 24px（作者顶部 + 56 + 24），字重 600，字号 40px，颜色 `#4B5563`，文本固定 `JM{albumId}`。
- 文本换行/省略按实际 `measureText` 宽度计算，确保任何字幕均不超出 840px；生成前必须等待字体就绪。
- 卡片布局计算（换行、坐标、裁剪）与 Canvas 绘制分离为可测试纯函数/绘制函数。

---

## 5. 数据模型与接口契约

### 5.1 内部规范化数据模型

所有 ID 在状态、存储、路由与服务端契约中均使用规范数字字符串。

```ts
interface Chapter {
  id: string;      // photoId
  name: string;
  sort: number;
  index: number;   // 排序后的 0 基序号
}

interface AlbumDetail {
  id: string;
  name: string;
  authors: string[];
  tags: string[];
  description: string;
  likes: number;
  views: number;
  pageCount: number;    // total_photos
  commentCount: number; // comment_total
  chapters: Chapter[];  // 已按规则排序去重；单本至少 1 项
  isSingleChapter: boolean;
}

interface ChapterContent {
  photoId: string;
  albumId: string;      // series_id 非 0/空/自身时为 series_id，否则 photoId
  name: string;
  images: string[];     // 非空文件名数组
}

interface JmConfig {
  apiDomains: string[]; // 规范化主机名
  imgHosts: string[];   // 规范化主机名，首项优先
  appVersion: string;
  fetchedAt: number;
  fallback: boolean;    // 是否来自内置回退
}

type ApiErrorCode =
  | 'INVALID_INPUT' | 'INVALID_ID'
  | 'NOT_FOUND' | 'UNAVAILABLE' | 'STRUCTURE_ERROR' | 'CHAPTER_EMPTY';

interface ApiError {
  code: ApiErrorCode;
  message: string;
  cause?: unknown;
}
```

### 5.2 归一化规则

**通用**

- 数字字段（`likes`、`total_views`、`total_photos`、`comment_total`）接受 number 或带逗号/空白字符串，解析为非负整数；无法解析或缺失时回退 0。
- ID 字段接受 number 或 string，转为规范数字字符串；非法视为数据异常。
- 字符串清理首尾空白；`null`/`undefined` 视为空。

**本子 `/album`**

- 原始对象必须包含合法 `id`（或可由请求 ID 确认）与非空 `name`，否则为 `STRUCTURE_ERROR`；`series` 存在但不是数组时为 `STRUCTURE_ERROR`；`author`、`tags` 非数组时可按空数组处理（字符串可拆分或包成单元素，见下）。
- 字段映射：
  - `id`←`id`；`name`←`name`；`authors`←`author`（数组逐项转字符串、去空去重；字符串按空白/逗号拆分为数组）；
  - `tags`←`tags`（数组或空格/逗号分隔字符串，去空去重）；`description`←`description`（字符串或空串）；
  - `likes`←`likes`；`views`←`total_views`；`pageCount`←`total_photos`；`commentCount`←`comment_total`。
- 章节：
  - 原始 `series` 每项提取 `id`（规范字符串）、`name`（去空白，空时回退 `第${sort || 1}话`）、`sort`（整数，解析失败回退 0）；
  - 按 `sort` 升序，`sort` 相同按数字 `id` 升序；同一 `id` 只保留排序后的第一项；写入 `index` 0..n-1。
  - 若清洗后章节列表为空：合成唯一章节 `{ id: album.id, name: album.name, sort: 1, index: 0 }`。
  - `isSingleChapter = chapters.length <= 1`。
- 章节 ID 输入检测（`loadAlbumByInputId`）：
  1. 请求 `/album?id={requestedId}` 得到对象；若 `series_id` 存在且不为 `0`、不为空、且不等于返回对象 `id`，则目标本子 ID 为 `series_id`，再次请求 `/album?id={seriesId}` 并归一，高亮候选为 `requestedId`；
  2. 否则按返回对象 `id` 归一为本子；若返回对象 `id !== requestedId` 且归一后章节列表包含 `requestedId`，高亮候选为 `requestedId`；
  3. 最终高亮 ID 只有在章节列表中存在时才保留。
  - 示例：`/album?id=413446` 若返回 `{id:413446, series_id:"400222", ...}` → 请求 `400222` 并高亮 `413446`；若直接返回本子 `{id:400222, series:[{id:"413446",...}]}` → 本子 `400222` 并高亮 `413446`。

**章节 `/chapter`**

- 原始对象必须是对象且 `images` 为数组；`images` 过滤空字符串并保持原顺序，若为空数组则在域名重试后归类 `CHAPTER_EMPTY`；`images` 非数组、`id` 缺失/非法、`series_id` 非空且非法、`name` 非字符串（允许空串回退）等视为 `STRUCTURE_ERROR` 并进行域名重试，耗尽后报 `STRUCTURE_ERROR`。
- `photoId`←规范 `id`（或请求 ID）；`name`←`name` 去空白，空时回退 `${albumId}-${photoId}` 或 `章节 ${photoId}`；`seriesId`←`series_id` 规范化（允许 `"0"`/`0`/空 → `"0"`）；`albumId = seriesId !== '0' ? seriesId : photoId`；`images` 保留形如 `00001.webp` 的原始文件名（去首尾空白，丢弃空项）。
- 单本情形：`series_id` 为 `0`/空，或等于 `photoId` 时，`albumId = photoId`。

### 5.3 JM 适配器与加解密

**常量（`shared/jm/constants.ts`）**

```ts
export const API_DOMAINS = [
  'www.cdnutc.club', 'www.cdnutc.cc', 'www.cdngwc.net',
  'www.cdngwc.club', 'www.cdnutc.me',
];
export const IMG_DOMAINS = [
  'cdn-msp.jmdanjonproxy.vip', 'cdn-msp2.jmdanjonproxy.vip',
  'cdn-msp.jmdanjonproxy.xyz', 'cdn-msp12.jmdanjonproxy.xyz',
  'cdn-msp.jmapiproxy3.cc', 'cdn-msp2.jmapiproxy3.cc',
  'cdn-msp.jmapiproxy1.cc', 'cdn-msp.jmapiproxy2.cc',
];
export const APP_TOKEN_SECRET = '185Hcomic3PAPP7R';
export const APP_DATA_SECRET = '185Hcomic3PAPP7R';
export const APP_CONTENT_SECRET = '18comicAPPContent';
export const DEFAULT_APP_VERSION = '2.1.15';
export const DEFAULT_SCRAMBLE_ID = 220980;
export const SCRAMBLE_268850 = 268850;
export const SCRAMBLE_421926 = 421926;
export const REQUEST_TIMEOUT_MS = 10_000;
export const MAX_DOMAIN_ATTEMPTS = 3;
export const SETTING_TTL_MS = 10 * 60 * 1000;
export const HISTORY_KEY = 'jm-history:v1';
export const HISTORY_LIMIT = 50;
export const APP_USER_AGENT = 'Mozilla/5.0 (Linux; Android 9; V1938CT Build/PQ3A.190705.11211812; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/91.0.4472.114 Safari/537.36';
```

**请求头与时间戳**

- 时间戳 `ts = Math.floor(Date.now() / 1000)`（Unix 秒）。
- 普通 App API：`token = md5Hex(`${ts}${APP_TOKEN_SECRET}`)`（小写 hex）；`tokenparam = `${ts},${appVersion}``。
- `/chapter_view_template`：`token = md5Hex(`${ts}${APP_CONTENT_SECRET}`)`；`tokenparam = `${ts},${appVersion}``；每次请求使用当前 `ts`，查询参数含 `v=${ts}`。
- 浏览器直连请求头仅设置 `token`、`tokenparam`（可加 `Accept: application/json`）；`fetch` 使用 `mode: 'cors'`、`credentials: 'omit'`、`cache: 'no-store'`；不得设置 Cookie、Authorization、User-Agent、Referer，也不得依赖 `/setting` 下发的 Cookie（已实测只读 `/album`、`/chapter` 无需 Cookie）。
- 服务端转发 `/chapter_view_template` 时附加 `user-agent: APP_USER_AGENT`。
- 哈希与 AES 使用 `crypto-js`（或等价纯 JS 库，必须同时兼容浏览器与 Cloudflare Workers，且通过单测向量验证）。

**响应解密**

1. 读取 HTTP 响应文本并解析 JSON；非 2xx 或非 JSON 按失败处理（HTTP 404 → `NOT_FOUND`；其余可重试）。
2. 外层 `code !== 200`：若 `code === 404` → `NOT_FOUND`，否则按失败重试。
3. `data` 判定：
   - `data === []`、`data === ''`、`data == null` 或解析后为空数组 → `NOT_FOUND`（实测不存在 ID 返回 `{code:200,data:[]}`）；该结果**不切换域名重试**。
   - `data` 为字符串时：Base64 解码 → AES-256-ECB 解密（key 为 `md5Hex(`${ts}${APP_DATA_SECRET}`)` 的 UTF-8 字节，PKCS7 padding）→ UTF-8 解码 → `JSON.parse`；任一步失败视为可重试失败/结构异常。
   - `data` 为对象时直接使用。
4. `/setting` 解密后取 `model_data ?? decoded`；`img_host` 转为纯主机名（去掉 `http(s)://`、路径、末尾 `/`），`jm3_version` 转为字符串作为 `appVersion`；缺失时使用内置回退值。

**域名重试与超时**

- 单次请求 10 秒超时（`AbortController`，并在超时后中止请求）；失败切换候选域名，最多尝试 **3 个不同域名**（含首次）。
- 候选顺序：若会话缓存了最近成功的 `preferredApiDomain`，先尝试它，再按 `API_DOMAINS` 顺序补齐，取前 3 个；无 preferred 时直接取 `API_DOMAINS` 前 3 个。成功后更新 `preferredApiDomain`。
- 需要切换域名重试的情况：网络错误、超时、HTTP 5xx、非 JSON/解密失败、外层非 200（非 404）、结构异常、`/chapter` 的 `images` 为空。
- 不重试的情况：已确认 `NOT_FOUND`（含 HTTP 404 或空数据）。
- 耗尽重试后映射：网络/超时/5xx/解密/JSON → `UNAVAILABLE`；字段结构非法 → `STRUCTURE_ERROR`；章节空图片列表 → `CHAPTER_EMPTY`。
- `/setting` 获取：独立并发执行，最多尝试 3 个 API 域名，失败回退内置配置；成功或失败结果均缓存 10 分钟（`SETTING_TTL_MS`）；`getConfig()` 单飞（并发调用共享同一 Promise）。`/album`、`/chapter` 请求不得被 `/setting` 阻塞：配置未就绪时使用内置域名/版本/图床，配置完成后新请求采用新配置。
- 对 `/setting` 使用新的 `ts`，不复用旧时间戳。适配器不对写接口做任何封装，也不发送登录态。

**会话内缓存（Pinia）**

- `config`：`/setting` 配置缓存 10 分钟（含回退配置）。
- `albums: Record<string, AlbumDetail>` 与 `chapters: Record<string, ChapterContent & { scrambleId: number; scrambleFallback: boolean }>`：成功结果保留到页面刷新；同一键并发请求单飞；重试按钮使用 `force` 绕过已有缓存/错误状态重新请求。
- 不写 `localStorage`/`IndexedDB`（历史除外），不注册 Service Worker/PWA；无跨刷新缓存。

**字段/接口使用范围**

- 仅调用：`GET /setting`、`GET /album?id=`、`GET /chapter?id=`、服务端 `GET /chapter_view_template`（经 `/api/scramble/:id`），以及图片 CDN（正文直连，封面经 `/api/cover/:id` 供卡片使用；侧栏/主区封面可直接展示）。
- 不调用 `/latest`、`/search`、`/categories`、`/forum`、`/favorite`、`/like`、`/login` 等未列入接口。

### 5.4 错误分类与界面映射

- `NOT_FOUND`：未找到状态，不提供重试（保留搜索入口）；章节未找到可返回首页。
- `UNAVAILABLE`：接口暂不可用/章节加载失败 + `重试`；网络恢复后重试可成功。
- `STRUCTURE_ERROR`：数据异常 + `重试`；单元测试需能区分于 `NOT_FOUND`。
- `CHAPTER_EMPTY`：仅章节；`本章节暂无可用图片` + `重试` + `返回详情`。
- 图片页失败不升级为整章错误；仅影响单页。

### 5.5 服务端接口 `/api/scramble/:id`

- 文件：`server/api/scramble/[id].get.ts`；内部逻辑放 `server/utils/` 便于单测。
- 输入校验：`:id` 必须是规范数字 ID（非 0、安全整数、无前导零），否则返回 HTTP 400：
  ```json
  { "error": { "code": "INVALID_ID", "message": "无效的章节 ID" } }
  ```
- 正常：依次尝试 `API_DOMAINS` 前 3 个域名，每个请求超时 10 秒：
  - URL：`https://{domain}/chapter_view_template?id={id}&mode=vertical&page=0&app_img_shunt=1&express=off&v={ts}`
  - Headers：`token = md5Hex(`${ts}${APP_CONTENT_SECRET}`)`、`tokenparam = `${ts},${appVersion}``（服务端使用 `DEFAULT_APP_VERSION`，或已缓存的最新已知版本）、`user-agent: APP_USER_AGENT`
  - `ts = Math.floor(Date.now() / 1000)`，每次请求取当前值。
  - 要求 HTTP 200，且响应文本匹配 `/var\s+scramble_id\s*=\s*(\d+)\s*;/`，提取十进制整数。
- 成功返回 HTTP 200：`{ "scrambleId": 220980, "fallback": false }`（数字类型）。
- 任一上游失败（网络/超时/非 200/未匹配）则继续下一个域名；全部失败或解析失败仍返回 HTTP 200：`{ "scrambleId": 220980, "fallback": true }`。
- 响应头：`Content-Type: application/json; charset=utf-8`、`Cache-Control: no-store`。
- 客户端容错：请求 `/api/scramble/:id` 自身超时 10 秒或失败时，按 `{ scrambleId: 220980, fallback: true }` 本地回退，不阻断阅读。

### 5.6 服务端接口 `/api/cover/:id`

- 文件：`server/api/cover/[id].get.ts`；用于分享卡片封面读取，始终启用。
- 输入校验同上；非法返回 HTTP 400 `{ "error": { "code": "INVALID_ID", "message": "无效的漫画 ID" } }`。
- 图片来源：固定按候选图床顺序 `[cdn-msp.jmapiproxy1.cc, ...IMG_DOMAINS 去重补齐]` 取前 3 个；URL：`https://{host}/media/albums/{id}.jpg`；请求头附 `user-agent: APP_USER_AGENT`，单请求 10 秒超时，不代理任意用户输入 URL。
- 要求上游 HTTP 2xx 且 `Content-Type` 以 `image/` 开头；命中后返回图片字节流：
  - `Content-Type` 透传上游图片类型；
  - `Cache-Control: public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400`；
  - `X-Content-Type-Options: nosniff`。
- 全部候选均返回 404 → HTTP 404 `{ "error": { "code": "COVER_NOT_FOUND", "message": "未找到封面" } }`，`Cache-Control: no-store`。
- 其他全部失败 → HTTP 502 `{ "error": { "code": "COVER_UNAVAILABLE", "message": "封面暂不可用" } }`，`Cache-Control: no-store`。
- 客户端任何非 2xx/非图片响应均按“无封面”绘制占位，并仍允许生成与导出卡片。

### 5.7 图片还原算法（`app/lib/image/scramble.ts`）

**分割数 `getNum(scrambleId, photoId, filename)`**

严格移植 `docs/JMComic-API.md` 4.2 与上游源码：

```ts
if (filename.toLowerCase().endsWith('.gif')) return 0;
const sid = Number(scrambleId);
const aid = Number(photoId);
if (!Number.isFinite(sid) || !Number.isFinite(aid)) return 0; // 异常输入保守不重排
if (aid < sid) return 0;
if (aid < 268850) return 10;
const x = aid < 421926 ? 10 : 8;
const hex = md5Hex(`${aid}${filename}`); // 小写十六进制
return (hex.charCodeAt(hex.length - 1) % x) * 2 + 2;
```

注意：取的是 MD5 十六进制字符串**最后一个字符的 ASCII 码**（`ord(s[-1])` / `charCodeAt`），不是把该字符当十六进制数字取值。例如 `scrambleId=220980, photoId=404884, filename="00001.webp"`：MD5 末位为字符 `0`，ASCII 48，`48 % 10 = 8`，故 `num = 18`（不是 2）。

**条带方案 `buildStripPlan(height, num)`**

返回按目标顺序排列的切片数组 `{ srcY, srcH, dstY }`：

```ts
if (num <= 0) return [];
const base = Math.floor(height / num);
const over = height % num;
for (let i = 0; i < num; i++) {
  const srcY = height - base * (i + 1) - over;
  const srcH = base + (i === 0 ? over : 0);
  const dstY = base * i + (i > 0 ? over : 0);
  plan.push({ srcY, srcH, dstY });
}
```

- `num=0`：不重排，直接显示原图。
- `srcH === 0` 的切片可跳过绘制；绘制使用 `ctx.drawImage(source, 0, srcY, width, srcH, 0, dstY, width, srcH)`；输出画布保持原始 `width × height`。
- 纯函数 `getNum` 与 `buildStripPlan` 必须可在 Node/Vitest 直接单测；Canvas 绘制逻辑单独封装，可注入 2D context 进行调用断言。

---

## 6. 技术架构与工程约定

### 6.1 技术栈

- Nuxt `4.7.x`（`ssr: false`，SPA 模式）+ Vue 3 + TypeScript strict。
- 包管理：pnpm `11.5.0`（`packageManager: "pnpm@11.5.0"`）；Node.js `>=24`（`engines.node: ">=24"`，`.nvmrc` 为 `24`，CI 使用 `24.x`）；提交 `pnpm-lock.yaml`；不提交其他 lockfile。
- Tailwind CSS 4（`@tailwindcss/vite` 插件 + `app/assets/css/main.css` 中 `@import "tailwindcss";` 与 `@theme` tokens）。
- Naive UI（弹窗、确认对话框、骨架屏、选择器、按钮等交互组件；直接按需导入，避免 SSR 相关配置负担）、Pinia（`@pinia/nuxt`）。
- `crypto-js`（浏览器与 Worker 共用 MD5/AES-ECB/Base64）。
- 测试：Vitest + `@vitest/coverage-v8` + `@vue/test-utils` + `happy-dom`（或 jsdom）；不使用 Playwright/E2E。
- Lint：ESLint 9 flat config + `@nuxt/eslint`（可参考 Pica 项目使用 `@antfu/eslint-config` 并配置分号、单引号）；忽略 `.nuxt/`、`.output/`、`dist/`、`node_modules/`、`coverage/`、`docs/`。
- 预览：`wrangler` 作为 devDependency 固定版本，用于本地 Pages 全栈预览。
- 如 pnpm 11 默认阻止依赖构建脚本，在 `pnpm-workspace.yaml` 的 `allowBuilds` 中仅放行实际需要的包（如 `esbuild`、`unrs-resolver`、`vue-demi` 等）。

### 6.2 建议目录与模块边界

```text
app/
  app.vue
  assets/css/main.css
  pages/
    index.vue
    album/[albumId].vue
    read/[photoId].vue
    [...slug].vue                 # 404
  components/
    AppHeader.vue  AppFooter.vue  SearchBox.vue  ThemeToggle.vue
    CarouselBackground.vue  HistoryPanel.vue  ClearHistoryDialog.vue
    ComicShell.vue  ComicCover.vue  ComicSidebar.vue  ChapterList.vue
    ReaderView.vue  ReaderToolbar.vue  ReaderPage.vue
    ShareCardModal.vue  ErrorState.vue  InfoSkeleton.vue
  composables/
    useJm.ts  useHistory.ts  useReaderPage.ts  useAlbumPage.ts  useTheme.ts
  stores/
    jm.ts  history.ts
  lib/
    input/parseJmInput.ts
    image/scramble.ts  image/loadImagePage.ts  image/renderScramble.ts
    history/storage.ts
    jm/adapter.ts  jm/normalize.ts  jm/urls.ts
    reader/currentPage.ts
    share/cardLayout.ts  share/drawShareCard.ts  share/exportShareCard.ts
    theme/theme.ts
  types/jm.ts
shared/jm/
  constants.ts  crypto.ts  ids.ts
server/
  api/scramble/[id].get.ts
  api/cover/[id].get.ts
  utils/jmServer.ts
public/
  robots.txt  favicon.ico  carousel/bg_1.webp ... bg_5.webp
tests/
  setup.ts  unit/...（目录镜像源码）
scripts/
  check-coverage.mjs
.github/workflows/ci.yml
```

- 纯逻辑（解析、加解密、归一化、scramble、历史存储、卡片布局、适配器）与 Vue/DOM 分离，显式导入，便于 Vitest 直接测试。
- 浏览器侧 JM 逻辑集中在 `app/lib/jm/adapter.ts` 与 `shared/jm/`；服务端接口只复用 `shared/jm/` 的常量、ID 校验、MD5/token 工具与 UA，不复制协议常量。
- 通过 `nuxt.config.ts` 的 `alias` 和 `vitest.config.ts` 的 `resolve.alias` 同时映射 `@` → `app/`、`#shared` → `shared/`；源码不使用隐式跨层相对路径。
- Pinia stores：`useJmStore` 管理配置与专辑/章节会话缓存；`useHistoryStore` 管理历史并调用 `app/lib/history/storage.ts`（所有读写通过纯函数封装，便于测试）。
- 页面只负责组合布局与路由参数监听；请求状态、错误分类与取消逻辑放 composable/adapter，避免并发切换章节时旧响应覆盖新状态（每次加载生成递增 request token，过期响应丢弃或 AbortController 中止）。
- Nuxt 配置要点：`ssr: false`；`modules: ['@pinia/nuxt', '@nuxt/eslint']`；`typescript: { strict: true }`；`app.head` 配置 `htmlAttrs.lang='zh-CN'`、标题与 `robots: noindex, nofollow`；不启用 PWA/Service Worker；不配置 `runtimeConfig` 密钥。

### 6.3 脚本约定（`package.json`）

```json
{
  "name": "jmcomic-web-reader",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@11.5.0",
  "engines": { "node": ">=24" },
  "scripts": {
    "dev": "nuxt dev",
    "build": "nuxt build",
    "build:cf": "nuxt build --preset=cloudflare-pages",
    "preview:cf": "pnpm build:cf && wrangler pages dev dist",
    "lint": "eslint .",
    "typecheck": "nuxt typecheck",
    "test:unit": "vitest run --coverage && node scripts/check-coverage.mjs",
    "test": "pnpm test:unit"
  }
}
```

- `build` 执行 Nuxt 默认生产构建；`build:cf` 使用 `cloudflare-pages` preset 并产出 `dist/`；不提供 Node 服务器或 Docker 构建脚本。
- `pnpm preview:cf` 用于本地全栈验证：构建后以 Wrangler 预览 `dist/`，需能访问 SPA 深链接与 `/api/*`。如当前 Wrangler 版本要求额外参数，按 `wrangler pages dev --help` 固定参数，但保持脚本语义与 `dist/` 输出不变。
- 不包含 Playwright、E2E 目录、浏览器安装脚本或实网测试脚本。

---

## 7. 非功能需求

### 7.1 兼容性与性能

- 目标设备：移动优先 360–430px 宽；桌面 ≥1280px 完整体验；支持最新两个主版本的 Chrome/Edge 与 iOS Safari。
- 移动端触控滚动顺滑；阅读图片懒加载，初始只启用 10 页，接近章末再增量启用；每页接近视口才加载；`createImageBitmap` 不支持时降级 `HTMLImageElement`。
- 首屏尽量不依赖外部资源：字体、图标、走马灯素材全部本地；首页不请求 JM API；漫画页只在进入对应页面后请求。
- 切换章节/页面路由后立即中止未完成请求，避免无谓流量与竞态；及时释放 ImageBitmap 与 object URL。
- 不因单页图片失败阻塞其他页，不因 `/api/scramble` 失败阻塞阅读。

### 7.2 可访问性

- 语义化结构：`header`、`main`、`nav`、`footer`；跳转链接；页面 `h1` 明确（首页站名、漫画页本子名或章节名）。
- 所有搜索、折叠、抽屉、章节切换、历史删除、弹窗、分享卡片操作均为可聚焦的原生按钮/链接或具备完整键盘行为的 Naive UI 组件。
- 弹窗/抽屉：焦点限制（focus trap）、Esc 关闭、关闭后归还焦点、`aria-modal`/`aria-expanded`/`aria-controls` 正确。
- 错误提示 `role="alert"` 或 `aria-live="polite"`；骨架屏 `aria-busy`；占位/加载状态说明清楚。
- 输入框有可访问名称；Canvas 有替代文本；颜色对比满足 WCAG AA（正文文本对比度 ≥ 4.5:1）。
- `prefers-reduced-motion: reduce` 时关闭走马灯动画与不必要的过渡动画。

### 7.3 安全、隐私与合规

- 全站 `noindex, nofollow` + `robots.txt` 禁止抓取；页脚展示 18+ 与非官方免责声明。
- 不收集、不上传任何用户数据；无账号、无 Cookie、无埋点、无第三方统计/广告；历史仅保存在用户浏览器本地。
- 不调用 JM 写接口；不发送登录凭据；不在服务端保存用户数据、不引入数据库。
- 服务端仅访问固定主机白名单（`API_DOMAINS`、`IMG_DOMAINS`）并严格校验输入 ID，避免 SSRF/开放代理；错误响应不回显上游敏感内容；设置 `X-Content-Type-Options: nosniff`。
- 秘密/密钥常量来自公开客户端逆向基线（非生产凭据），不配置 Cloudflare secrets；仍不得把用户输入拼接进上游请求的其他参数。
- 分享卡片不含任何站点追踪参数、二维码或站点品牌，仅含本子公开信息。

### 7.4 容量与免费额度

- 预期约 10 人/日；Cloudflare Pages 静态资源与 Functions 免费额度充足（Functions 约 10 万请求/日；本项目仅封面与 scramble 走 Functions，正文图片直连 CDN）。
- 浏览器直连 JM API/CDN 不占用 Cloudflare Functions 配额；无数据库与持久化存储成本。
- 单章页数按批次加载；不要求虚拟滚动或淘汰已加载页面（章节通常十几页，最大规模由上游决定）。

---

## 8. 部署与 CI/CD

### 8.1 构建产物

- 命令：`pnpm build:cf` 执行 `nuxt build --preset=cloudflare-pages`。
- 输出目录：仓库根目录 `dist/`；必须包含：
  - `dist/index.html` 与 `dist/_nuxt/` 静态资源；
  - Nitro 生成的 Pages Functions/Worker 入口 `dist/_worker.js/index.js`（承载 `/api/scramble/:id` 与 `/api/cover/:id`）；
  - `dist/_routes.json`（如当前 Nitro 版本生成）。
- 不复制参考项目的 `build:node`、`build:docker`、`Dockerfile`、Node 服务器部署内容。

### 8.2 Cloudflare Pages

- 采用 Git 集成；生产分支 `main`；根目录 `/`；构建命令 `pnpm build:cf`；构建输出目录 `dist`。
- 构建期不需要任何密钥或环境变量；仓库用 `.nvmrc` 指定 Node 24、`engines` 要求 `>=24`；若 Cloudflare 构建环境未自动采用 Node 24，可在 Pages 项目构建设置中选择 Node 24（非密钥配置）。
- 推送到 `main` 由 Cloudflare Pages 自动构建并发布生产；其他分支/PR 使用相同的构建命令生成预览（如启用）。
- GitHub Actions 不执行部署、不调用 Wrangler 上传、不保存 `CLOUDFLARE_API_TOKEN` 等凭据。
- 需求方后续可通过 Cloudflare MCP 创建/关联 Pages 项目，或推送 GitHub 仓库后在 Cloudflare 创建 Pages 项目测试；`README.md` 需写明两种接入方式与上述参数。
- 本地全栈预览：`pnpm preview:cf`（`wrangler pages dev dist`，验证 SPA 深链接回退到 `index.html` 且 `/api/*` 由 Worker 响应）。

### 8.3 GitHub Actions CI

文件 `.github/workflows/ci.yml`：

- 触发：`pull_request` 与推送到 `main`。
- 单一 `quality` job，`ubuntu-latest`：
  1. `actions/checkout@v4`；
  2. `pnpm/action-setup@v4`，`version: 11.5.0`；
  3. `actions/setup-node@v4`，`node-version: 24.x`，`cache: pnpm`；
  4. `pnpm install --frozen-lockfile`；
  5. `pnpm lint`；
  6. `pnpm typecheck`；
  7. `pnpm test:unit`（含全局与核心覆盖率门槛检查）；
  8. `pnpm build`；
  9. `pnpm build:cf`。
- 不包含 E2E、Playwright、实网请求测试、部署步骤、Wrangler 上传或 Cloudflare 凭据。

### 8.4 交付文档

`README.md` 必须包含：项目简介、Node/pnpm 版本、安装与 `pnpm dev`、全部脚本、测试与覆盖率门槛、Cloudflare Pages 控制台与 Cloudflare MCP 接入参数、本地 Wrangler 预览、产物结构校验方法、已知外部依赖与免责声明。

---

## 9. 验收标准与测试矩阵

### 9.1 自动化硬门槛

交付前必须在本地（及 CI 同等步骤）通过：

1. `pnpm lint` 无 error；
2. `pnpm typecheck` 无错误；
3. `pnpm test:unit` 全部通过，并满足覆盖率门槛；
4. `pnpm build:cf` 成功，`dist/` 含 8.1 所述静态与 Worker 入口文件；
5. 无 Playwright/E2E 依赖与脚本；无实网测试依赖（单元测试网络请求全部 mock）。
6. `pnpm preview:cf` 可本地启动并验证深链接与 `/api/*`（交付时验证并记录结果）。

### 9.2 覆盖率口径

- Vitest coverage 统计范围：`app/**/*.{ts,vue}`、`shared/**/*.ts`、`server/**/*.ts`；排除类型文件（`**/*.d.ts`、`app/types/**`）与入口壳 `app/app.vue`；不排除页面、组件、适配器或服务端逻辑。
- 全局门槛：statements、lines、functions、branches 均 **≥80%**。
- 核心纯逻辑模块门槛（每个文件四项指标均 **≥90%**）：
  - `shared/jm/crypto.ts`（加解密、token/哈希）
  - `app/lib/input/parseJmInput.ts`（输入解析）
  - `app/lib/image/scramble.ts`（scramble 还原）
  - `app/lib/history/storage.ts`（历史存储）
  - `app/lib/jm/adapter.ts` 与 `app/lib/jm/normalize.ts`（接口适配与归一化）
- Vitest 输出 `coverage/coverage-summary.json`；`scripts/check-coverage.mjs` 读取该文件强制校验全局四类 ≥80 与上述核心文件四类 ≥90，不满足时退出非零并列出差距。

### 9.3 单元测试矩阵（最低要求）

| 模块 | 必测用例 |
| --- | --- |
| `shared/jm/crypto` | `md5Hex` 向量；token/tokenparam 生成；AES-ECB Base64 响应解密（固定夹具，含中文 JSON）；错误 key/padding/非 JSON；外层 `code===200` 且 `data=[]` 识别为 `NOT_FOUND`；外层非 200 |
| `parseJmInput` | 纯数字、前导零、`JM`/`jm`/带空白前缀、`/album/`、`/photo/`、`/albums/`、`/photos/`、`?id=`、带尾斜杠与查询串；抽象文本按数字段顺序拼接（含样本 `350234`、`1052063` 等）、显式 `JM` 号优先、无字母或单数字段拒绝、带 scheme 的字符串不误走抽象文本；空串、`0`、字母、`jm`、搜索链接、超安全整数均拒绝 |
| `scramble` | `.gif` 返回 0；`aid < scrambleId` 返回 0；`aid < 268850` 返回 10；两个 `x` 分档（10/8）；`404884+00001.webp` 返回 18（验证末字符 ASCII 取模）；`buildStripPlan` 高度整除/有余数/极小高度时切片完整覆盖与目标位置正确；Canvas 绘制调用顺序与 `num=0` 跳过 |
| 历史存储 | 空存储、损坏 JSON、非数组、非法条目过滤、同 ID 去重取最新、降序、超过 50 条淘汰最旧、单删、清空、`localStorage` 抛错不崩溃、时间显示 `YYYY-MM-DD HH:mm`（本地时区） |
| 归一化 | 本子字段映射、默认值与数字解析、作者/标签去重、章节排序与去重、单本合成章节、章节 `series_id` 单本/多本映射、空图片列表、结构异常、空数据 `NOT_FOUND` |
| 适配器 | 浏览器 headers/token；10s 超时中止；最多 3 域名切换与成功缓存首选域名；HTTP 5xx/非 JSON/解密失败/结构异常重试；`NOT_FOUND` 不重试；`CHAPTER_EMPTY` 重试耗尽；`/setting` 解析 `img_host`/版本、10 分钟缓存、失败回退且不阻塞本子请求；本子章节 ID 两种响应形态归一；并发单飞；过期响应丢弃 |
| 服务端函数 | `/api/scramble` 非法 ID 400、动态解析成功、域名回退、全部失败仍 200 且 `fallback:true, scrambleId:220980`、正则提取；`/api/cover` 非法 ID 400、多图床回退、404/502 映射、图片 Content-Type 校验、缓存头与 `nosniff` |
| 分享卡片 | 1080×1800 布局坐标、2:3 封面居中裁剪计算、标题 1/2 行与省略号、作者单行省略、空标题/空作者、无封面占位绘制、无二维码/无站点文字；`toBlob` 失败提示；Web Share 可用性判断与 AbortError 处理 |
| 页面/组件（按覆盖需要） | 首页搜索成功/失败、历史空/列表/单删/清空确认；主题开关跟随系统/手动切换持久化/无障碍语义；信息栏骨架/字段/折叠/章节高亮；阅读器初始 10 页与增量启用、页码参考线定位与切章重置、切章复用侧栏缓存不重复加载且不显示骨架、单页失败重试不重载整章、单本隐藏切换控件、整章错误与重试；分享弹窗预览/下载/分享可见性；404 页面 |

### 9.4 手工验收清单

在本地 `pnpm dev`（Chrome/Edge 桌面 1440px 与移动 375px；可用浏览器设备模拟）逐项确认：

1. 首页：品牌居中、搜索框、历史区与背景走马灯符合 4.2；默认跟随系统主题且右上角主题开关可切换并持久化；无横向滚动；减少动效设置下走马灯停止；无外部素材请求。
2. 输入 `404884`、`JM404884`、本子/章节链接、抽象文本与非法输入，行为符合 4.1；章节链接进入本子详情并高亮章节而不直接阅读。
3. 真实网络或固定夹具下打开 `JM404884`：封面状态、信息栏懒加载骨架、统计字段（喜欢/浏览/页数/评论，不显示收藏总数）、标签、简介、160 章列表；折叠/展开；单本隐藏切换控件。
4. 打开首章 17 页：初始启用 10 页、占位显示页码、工具栏显示 `第 N / 17 页` 且随滚动更新；滚动增量加载与逐页懒加载、首图 `00001.webp` 还原为 18 条带且视觉无错位、Canvas 可读取不污染；同本切章时信息栏不重新显示骨架屏；屏蔽单页图片后仅该页失败且可重试；空图片章节显示整章错误与重试/返回。
5. 分享卡片：弹窗预览比例正确、无封面时占位仍可导出、导出尺寸 1080×1800 PNG、无二维码/品牌；下载文件名正确；支持 Web Share 的浏览器显示分享按钮。
6. 历史：成功加载后写入/置顶/去重；刷新保留；时间本地格式；单删与清空确认；注入超过 50 条后只保留最近 50 条；损坏 localStorage 不白屏。
7. 文档与合规：`<meta name="robots" content="noindex, nofollow">`、`robots.txt`、页脚 18+ 与非官方声明在全部页面可见。
8. 生产构建：`pnpm build:cf` 产物结构正确；`pnpm preview:cf` 下深链接 `/album/404884` 刷新可打开、`/api/scramble/404884` 与 `/api/cover/404884` 正常响应（本地预览阶段，不要求实网冒烟）。
9. 移动端 360/375/430px 与桌面 1280/1440px 无横向溢出；键盘可完成搜索、选章、返回封面、重试、打开/关闭抽屉与弹窗。

生产环境验证由需求方在本地验收通过后执行（Cloudflare MCP 或 GitHub + Cloudflare Pages）；自动化验收不包含实网冒烟。

### 9.5 交付物清单

- Nuxt 应用完整源码（`app/`、`shared/`、`server/`）与 `public/` 本地素材（走马灯 WebP `bg_1.webp`–`bg_5.webp`、`favicon.ico`、`robots.txt`）。
- `nuxt.config.ts`、`tsconfig.json`、`eslint.config.mjs`、`vitest.config.ts`、`package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`（如需要）、`.nvmrc`、`.gitignore`。
- `tests/` 单元与组件测试、`scripts/check-coverage.mjs`。
- `.github/workflows/ci.yml`。
- `README.md` 部署与使用文档。
- 无 Playwright/E2E 配置、无部署密钥、无根目录独立 `functions/` 目录。

---

## 10. 风险、约束与决策记录

### 10.1 风险与应对

| 风险 | 应对 |
| --- | --- |
| JM 接口为非官方，域名/版本/密钥/CORS 或字段可能变化 | 协议常量与适配器集中封装；多域名重试；`/setting` 失败回退；结构异常明确提示；单元测试全部夹具化，不依赖实网 |
| `scramble_id` 未来变化或 220980 失效 | 每次阅读动态请求 `/api/scramble/:id`，上游失败按基线回退 220980；若上游改为新值，服务端可动态获取 |
| 封面无 CORS，Canvas 无法直接读取 | 始终通过同源 `/api/cover/:id` 获取卡片封面；失败显示占位且仍可导出 |
| 浏览器第三方 Cookie/CORS 策略收紧 | 只读接口不依赖 Cookie、不带凭据；仅使用已验证的 CORS 只读接口与自定义 `token`/`tokenparam` 头 |
| iOS Safari 不支持 `createImageBitmap` 或 Canvas 行为差异 | 保留 `HTMLImageElement` 解码降级路径；卡片只用同源图片与系统字体；手工在 iOS Safari 验证 |
| 大章节页数多导致内存增长 | 初始启用 10 页、接近视口加载、及时释放 bitmap/object URL；不要求离线缓存 |
| 免费额度超限 | 正文图片与 JM 核心 API 不经过 Functions；仅封面与 scramble 走 Functions，10 人/日远低于限额 |
| 依赖安装脚本被 pnpm 拦截 | 在 `pnpm-workspace.yaml` 按需配置 `allowBuilds`，`pnpm install --frozen-lockfile` 必须在干净环境通过 |

### 10.2 决策记录（Q1–Q32）

| 编号 | 主题 | 结论 |
| --- | --- | --- |
| Q1 | 使用对象与访问边界 | 公开只读；不做 Cloudflare Access/口令/账号/强制年龄门；`noindex` + 页脚 18+ 与非官方声明 |
| Q2 | 多话/系列支持 | 支持章节列表、上一话/下一话、章节选择；单本隐藏切换控件 |
| Q3 | JM 号输入解析 | 纯数字、`JM` 前缀（不区分大小写）、本子/章节链接；章节 ID 归一到所属本子详情并定位/高亮，不自动进入阅读器；非法输入就地提示 |
| Q4 | 详情页内容范围 | 默认封面、标题、JM 号、作者、标签、简介、页数、章节列表、阅读与分享入口；不展示评论列表、相关推荐、点赞/收藏操作 |
| Q5 | 阅读器形态 | 移动优先纵向连续滚动，一次一章；懒加载/预取；失败可重试；不做横向翻页、双页、手势缩放、离线下载 |
| Q6 | 分享卡片与布局 | 由 Q22–Q28 确认（见下） |
| Q7 | 本地历史 | upsert `{jmId,name,visitedAt}`，同 ID 去重保留最新，倒序展示，单删/清空，最多 50 条，`localStorage` 键 `jm-history:v1`；不记录页码/章节/封面，不云同步 |
| Q8 | 首期非目标 | 见 2.4 |
| Q9 | 交付与部署验收 | 本地开发环境初步验收；生产由需求方后续以 Cloudflare MCP 或 GitHub + Cloudflare Pages 验证 |
| Q10 | 自动化验收口径 | 高覆盖率单元测试 + lint + build + typecheck；不包含实网冒烟 |
| Q11 | 设备与体验验收 | 360–430px 移动优先、≥1280px 桌面；最新两主版本 Chrome/Edge 与 iOS Safari；加载/空/失败/重试/结构异常界面；无横向溢出；主要操作键盘可达 |
| Q12 | 技术栈与品牌 | Nuxt 4.7.x SPA、TS strict、pnpm、Tailwind 4、Vitest、Naive UI、Pinia；站名 `JM Reader`；Playwright 后被 Q19/Q21 移除 |
| Q13 | 页面交付 | 页面清单与视觉基线以本文档第 3 节为准 |
| Q14 | 架构边界 | 混合架构：浏览器直连 `/setting`、`/album`、`/chapter` 并解密；正文图片直连 CDN；Pages Functions 提供 `/api/scramble/:id` 与按需 `/api/cover/:id`（Q28 后确认启用） |
| Q15 | 接口容错 | 逻辑集中适配器；10s 超时；最多 3 候选域名；`/setting` 失败回退内置配置；区分未找到与接口不可用；失败不白屏；不调写接口、不依赖登录 Cookie |
| Q16 | 单图失败 | 单页占位/提示/重试，不重载整章；`.gif` 与 `num=0` 不重排；仅无图片或结构异常为整章级错误与重试/返回 |
| Q17 | 自动化细节 | lint/typecheck/build/覆盖率硬门槛；全局 statements/lines/functions/branches ≥80%；核心纯逻辑 ≥90%；GitHub Actions 执行检查；Playwright/E2E 部分被 Q19 覆盖取消 |
| Q18 | 生产部署配置 | 参考 `PicaComicStatistics` 的 Nuxt SPA + Cloudflare Pages 预设、Git 集成约定 |
| Q19 | 构建部署对齐 | 沿用 Node 24.x、pnpm 11.5.0、`build:cf`、`dist`、Nitro `server/api`、Git 集成、主分支 `main`、无部署凭据；**不运行端到端测试**；CI 改为 lint/typecheck/unit coverage/build/build:cf；提供 Wrangler 本地预览 |
| Q20 | 数据/缓存/还原 | 统一规范化模型；仅会话内存缓存 `/setting` 10 分钟与详情/章节缓存，无持久化 API 缓存/Service Worker；`/api/scramble` 契约与 220980 回退；封面接口多图床与缓存头；scramble 纯函数 |
| Q21 | Playwright 去留 | 彻底移除 Playwright 与 E2E 配置/依赖/脚本 |
| Q22 | 页面范围与移动端 | 不再新增页面；分享卡片为弹窗/导出物；移动端由实现按移动优先推导（信息栏抽屉、阅读区全宽、触控友好） |
| Q23 | 首页构成与历史区 | 首页仅居中品牌区、搜索框、历史区；不设独立历史页；历史区滚动展示全部记录并支持单删/带确认清空；空态；搜索成功直接跳 `/album/:id` |
| Q24 | 走马灯与 Logo | 实现方制作本地静态装饰图走马灯（低对比度循环、不调用 JM/外链、尊重 reduced-motion）；Logo 为站点图标 `public/favicon.ico` + `JM Reader` |
| Q25 | 路由、布局、侧栏 | 路由 `/`、`/album/:albumId`（封面状态）、`/read/:photoId`（阅读状态，同布局）、404；顶栏品牌+搜索；居中主区 + 右侧可折叠信息栏，左侧空白仅留白；默认展开；移动端抽屉 |
| Q26 | 滚动与章节切换 | 纵向连续滚动；每批 10 页；占位灰底+页码；失败页点击重试；保留上一话/下一话、章节选择、返回封面轻量控件 |
| Q27 | 字段映射 | 星标位显示 `likes`（喜欢），浏览量 `total_views`，另显示页数 `total_photos` 与评论数 `comment_total`；不显示收藏总数与评分 |
| Q28 | 分享卡片规格 | 1080×1800 PNG；白底竖版；封面 2:3 居中裁切；下方漫画名（最多 2 行省略）、作者（单行省略）、`JM{id}`；无二维码、无站点品牌/页脚；漫画页入口+弹窗预览+下载 PNG+支持时 Web Share；封面经 `/api/cover/:id`，失败用“暂无封面”占位且仍可导出 |
| Q29 | 暗色模式 | 默认跟随系统 `prefers-color-scheme`；手动切换后以 `jm-theme:v1` 持久化明确选择；首页右上角与站内顶栏 GitHub 入口左侧提供 40px 圆形 `role="switch"` 开关；阅读区始终深色、分享卡片 Canvas 保持白底 |
| Q30 | 抽象文本提取 | 搜索保留既有精确输入规则；文本中显式 `JM` 号优先，否则要求至少一个 Unicode 字母与至少两个数字段并顺序拼接全部数字段后规范校验；成功跳转 `/album/:id` |
| Q31 | 阅读页码标识 | 工具栏显示 `第 {当前页} / {总页数} 页`，总数取当前章节 `images.length`；按扣除 sticky 工具栏后的阅读区 35% 参考线判定当前页，切章重置，提供完整 `aria-label` 且不设 `aria-live` |
| Q32 | 侧栏缓存复用 | 阅读器复用缓存中已包含当前章节的本子；同本切章不重新请求专辑接口、信息栏不显示骨架屏；无缓存首次进入与显式重试仍正常加载 |

### 10.3 变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-23 | v0.1 | 创建草案，记录可行性基线并列出第一轮待确认决策 |
| 2026-12-23 | v0.2 | 记录第一轮结论；分享卡片与 UI 布局待确认；新增第二轮问题 |
| 2026-12-23 | v0.3 | 记录第二轮结论：SPA 与路由路径、混合架构、接口容错、单图容错、测试门槛；调研 PicaComicStatistics 部署约定 |
| 2026-12-23 | v0.4 | 记录 Q19、Q20：对齐构建部署约定，取消 E2E/Playwright 测试要求，确认缓存/数据/还原基线 |
| 2026-12-23 | v0.5 | 确认 Q21 彻底移除 Playwright；记录初步解读 |
| 2026-12-23 | v1.0 | 确认 Q22–Q28；补全页面、路由、交互、接口契约、部署、验收矩阵与文案；规格定稿 |
| 2026-12-25 | v1.1 | 确认 Q29–Q32：暗色模式与主题开关、抽象文本提取 JM 号、阅读器页码标识、侧栏缓存复用 |
| 2026-12-25 | v1.2 | 移动端阅读器工具栏中 `漫画信息` 按钮与页码指示器位置互换，桌面端顺序保持不变 |
