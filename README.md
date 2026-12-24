<div align="center">
  <h1>JMComicWebReader</h1>
  <img src="./public/favicon.ico" width="150" align="center" alt="JM Reader 图标" />
  <br/> <br/>
  <strong>JM Reader — 只读、非官方的 JMComic 漫画浏览站</strong>
</div>

JMComicWebReader（站点名 **JM Reader**）用于按 JM 号或本子/章节链接查看漫画信息、章节与图片，并提供本地浏览历史与分享卡片导出。项目仅提供只读浏览，不提供账号、评论、上传等写入能力，与 JMComic 官方无关；内容可能包含成人向信息，仅限 18 岁及以上用户访问。

项目源码：[SSymobI/JMComicWebReader](https://github.com/SSymobI/JMComicWebReader)

### 环境要求

- Node.js 24 或更高版本（`.nvmrc` 为 `24`，`package.json` 要求 `>=24`，CI 使用 `24.x`）
- pnpm 11.5.0

### 项目文档

- [产品与交互规格](docs/PROJECT_SPEC.md)
- [JMComic 接口基线](docs/JMComic-API.md)

### 本地开始

```bash
pnpm install
pnpm dev
```

`pnpm install` 会执行 `postinstall` 中的 `nuxt prepare`。`pnpm dev` 启动本地开发服务。

### 脚本说明

| 脚本 | 说明 |
| --- | --- |
| `pnpm postinstall` | 执行 `nuxt prepare`，生成 Nuxt 类型与开发辅助文件。 |
| `pnpm dev` | 启动 Nuxt 本地开发服务器。 |
| `pnpm build` | 执行 Nuxt 默认生产构建。 |
| `pnpm build:cf` | 使用 `cloudflare-pages` preset 构建 Cloudflare Pages 产物到 `dist/`。 |
| `pnpm preview:cf` | 先执行 `build:cf`，再运行 `wrangler pages dev dist` 做本地全栈预览。 |
| `pnpm lint` | 运行 ESLint 检查全部源码与测试。 |
| `pnpm typecheck` | 运行 `nuxt typecheck` 做 TypeScript 类型检查。 |
| `pnpm test:unit` | 运行 Vitest 单元测试与覆盖率统计，并执行覆盖率门禁脚本 `scripts/check-coverage.mjs`。 |
| `pnpm test` | `pnpm test:unit` 的别名。 |

### 测试与覆盖率门槛

单元测试全部使用 mock 与固定夹具，不访问真实 JM 接口或 CDN。

覆盖率统计范围包括 `app/**/*.{ts,vue}`、`shared/**/*.ts`、`server/**/*.ts`，排除 `**/*.d.ts`、`app/types/**`、`app/app.vue` 与构建/依赖目录。Vitest 生成 `coverage/coverage-summary.json`，随后由 `scripts/check-coverage.mjs` 强制校验：

- 全局 `statements`、`lines`、`functions`、`branches` 均不得低于 80%。
- 以下核心文件每个文件的四项指标均不得低于 90%：
  - `shared/jm/crypto.ts`
  - `app/lib/input/parseJmInput.ts`
  - `app/lib/image/scramble.ts`
  - `app/lib/history/storage.ts`
  - `app/lib/jm/adapter.ts`
  - `app/lib/jm/normalize.ts`

任一指标未达到门槛时命令以非零状态退出并列出差距。

### 特别感谢

> JMComic API提取自 [JMComic-Crawler-Python](https://github.com/hect0x7/JMComic-Crawler-Python) 项目，十分感谢。

### 已知外部依赖与免责声明

- JM 接口为非官方接口，字段、可用域名与访问策略可能随时变化；协议常量集中在 `shared/jm/constants.ts`。
- 封面与正文图片由第三方图床提供，浏览器需能访问对应域名；图片加载失败时页面会显示占位或错误状态。
- 本项目仅提供只读浏览与本地历史存储，不替代官方服务，也不保证第三方接口的持续可用性。
- 项目注明非官方定位，站点通过 `robots.txt` 的 `Disallow: /` 与页面 `noindex, nofollow` 避免被搜索引擎收录。
- 内容可能包含成人向信息，仅限 18 岁及以上用户访问。
