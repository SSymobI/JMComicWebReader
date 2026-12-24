# JMComicWebReader 项目指南

## 项目定位

- JM Reader 是只读、非官方的 JMComic 漫画浏览站，仓库地址：https://github.com/SSymobI/JMComicWebReader 。
- 面向小范围用户；内容可能包含成人向信息，仅限 18 岁及以上访问。
- 站点保持 `noindex, nofollow` 与 `public/robots.txt` 的 `Disallow: /`，页脚保留 18+ 与非官方免责声明。
- 用户可见文案、布局、交互与验收口径以 `docs/PROJECT_SPEC.md` 为准；上游接口基线见 `docs/JMComic-API.md`。

## 环境与常用命令

- Node.js >=24（`.nvmrc` 为 `24`，CI 使用 24.x），包管理器 pnpm 11.5.0。
- `pnpm install`：安装依赖并执行 `nuxt prepare`。
- `pnpm dev`：启动本地开发服务。
- `pnpm lint` / `pnpm typecheck`：ESLint 与 Nuxt TypeScript 检查。
- `pnpm test:unit`：运行 Vitest 单元测试、覆盖率统计与 `scripts/check-coverage.mjs` 门禁。
- 定向测试：`pnpm exec vitest run tests/unit/<对应测试文件>`。
- `pnpm build`：Nuxt 默认生产构建；`pnpm build:cf`：使用 Cloudflare Pages preset 构建到 `dist/`；`pnpm preview:cf`：构建后通过 Wrangler 本地预览。
- CI（`.github/workflows/ci.yml`）依次执行 install、lint、typecheck、test:unit、build、build:cf，只做质量门禁，不执行部署。

## 架构与目录职责

- 技术栈：Nuxt 4 SPA（`ssr: false`）、Vue 3、Pinia、Naive UI、Tailwind CSS 4、TypeScript strict、Vitest + happy-dom。
- `app/pages/`：路由页面；`app/components/`：UI 组件；`app/composables/`：页面逻辑；`app/stores/`：Pinia 状态。
- `app/lib/`：纯逻辑与适配（`jm/`、`image/`、`input/`、`history/`、`reader/`、`seo/`、`share/`），尽量与 Vue/DOM 分离以便单测。
- `shared/jm/`：前后端共享的协议常量、加密与 ID 工具，`#shared` 指向该目录。
- `server/api/`：仅保留极薄的 `/api/scramble/:id` 与 `/api/cover/:id`；`server/utils/jmServer.ts` 复用服务端逻辑。
- `public/`：静态资源，包括 `robots.txt`、`favicon.ico`、`carousel/bg_1.webp`–`bg_5.webp`。
- `tests/unit/`：按源码结构镜像组织的单元与组件测试；`tests/setup.ts` 提供 Nuxt stub；不引入 E2E/Playwright。
- `docs/`：`PROJECT_SPEC.md`（产品与交互规格）与 `JMComic-API.md`（第三方接口基线）；只维护当前有效文档，不新增一次性实施计划。

## 硬性约束

- 只读产品：不新增账号/登录、点赞/收藏/评论/上传等写操作、云同步、服务端数据库、后台管理或独立历史页。
- 适配层仅调用只读上游接口；图片由浏览器直连第三方图床。浏览器请求遵守 `docs/PROJECT_SPEC.md` 的请求头与凭据约束，不把用户输入拼进额外上游参数。
- 不加载外部字体、图标库或图片 CDN；图标使用内联 SVG；首页背景走马灯只使用 `public/carousel/` 的本地 WebP 资源，不调用 JM 接口或外链图源。
- 保持 `ssr: false` 与现有 Cloudflare Pages 方案；`build:cf` 输出 `dist/`。不配置 `runtimeConfig` 密钥，不新增部署凭据，不在 CI 中部署。
- 测试必须使用 mock 与固定夹具，不访问真实 JM 接口或 CDN；覆盖率需满足全局四类 >=80%、核心六文件四类 >=90%，修改核心文件或统计范围时同步维护覆盖率门禁。
- UI 使用中文文案并遵守 `docs/PROJECT_SPEC.md`：可访问名称、键盘操作与可见焦点、弹窗焦点管理、`prefers-reduced-motion`、移动端 360–430px 与桌面 >=1280px 无横向溢出。
- 保持 `public/robots.txt` 的 `Disallow: /` 与站点 `noindex, nofollow`；页脚保留 18+ 及非官方免责声明。
- 代码风格遵循 `eslint.config.mjs`（单引号、分号与 Antfu 规则）；使用显式导入，保持改动小而聚焦，不回退已有修改。

## 修改与验证要求

- 改动行为、UI、文案或资源时，同步更新相关测试，以及 `docs/PROJECT_SPEC.md` / `README.md` 中受影响的说明。
- 行为变化需补对应 Vitest 用例；完成后至少运行定向测试、`pnpm lint`、`pnpm typecheck`、`pnpm test:unit`；涉及构建、路由或部署配置时再运行 `pnpm build:cf`（必要时同时运行 `pnpm build`）。
- 任务收尾清理本次生成的临时文件，并说明实际完成内容与验证结果。
