# Folo-Next：基于 Cloudflare Workers 的 Serverless 架构开发计划

## 1. 系统架构设计 (Architecture)

我们将采用 **"边缘优先 (Edge-First)"** 的架构。应用将不再是一个单纯的本地客户端，而是一个 **Web 应用 (PWA)**，后端完全运行在 Cloudflare Edge 上。

### 核心组件栈
*   **计算 (Backend)**: **Cloudflare Workers** (使用 Hono 框架)
*   **前端托管 (Frontend)**: **Cloudflare Pages** (React + Vite)
*   **数据库 (Database)**: **Cloudflare D1** (边缘 SQLite，存储订阅源、文章元数据)
*   **AI 推理 (Intelligence)**: **Workers AI** (运行 Llama 3 或 Mistral 模型生成摘要)
*   **定时任务 (Scheduler)**: **Cron Triggers** (后台定期抓取 RSS 更新)
*   **缓存 (Cache)**: **Cloudflare KV** (缓存热门文章的 HTML 内容或 API 响应)

---

## 2. 数据库设计 (Cloudflare D1)

由于 D1 是基于 SQLite 的，我们需要预定义 Schema。

```sql
-- D1 Schema 示例

-- 1. 订阅源表
CREATE TABLE feeds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL UNIQUE,
    title TEXT,
    icon_url TEXT,
    category TEXT, -- 对应图片左侧的 "V2EX", "雷峰网" 等分组
    last_fetched_at DATETIME
);

-- 2. 文章表
CREATE TABLE articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    feed_id INTEGER,
    guid TEXT NOT NULL, -- RSS 中的唯一标识
    title TEXT,
    link TEXT,
    summary TEXT, -- 原文摘要
    content_html TEXT, -- 清洗后的正文 (可视情况存 R2)
    ai_summary TEXT, -- 对应图片紫色的 AI 总结
    published_at DATETIME,
    is_read BOOLEAN DEFAULT 0,
    FOREIGN KEY(feed_id) REFERENCES feeds(id)
);
```

---

## 3. 核心功能实现路径 (基于 Workers)

### 3.1 RSS 抓取与解析 (Cron Triggers)
RSS 解析通常比较耗时，不建议在用户访问时实时抓取。
*   **逻辑**：配置一个 Cron Trigger（例如每 15 分钟触发一次）。
*   **流程**：
    1.  Worker 被唤醒。
    2.  从 D1 读取 `feeds` 列表。
    3.  并发请求 (`Promise.all`) 目标 RSS URL。
    4.  使用流式 XML 解析器 (如 `fast-xml-parser`) 解析数据。
    5.  比对 `guid`，将新文章写入 D1 `articles` 表。

### 3.2 AI 智能总结 (Workers AI)
图片中最核心的**紫色 AI 总结卡片**，通过 Workers AI 实现，无需调用昂贵的 OpenAI API。
*   **模型选择**：`@cf/meta/llama-3-8b-instruct` (速度快，效果好，目前 Beta 阶段免费/低价)。
*   **触发机制**：
    *   **方案 A (省流)**：当用户点击文章时，实时触发 Worker 进行总结（约 1-3秒延迟）。
    *   **方案 B (体验好)**：在 RSS 抓取写入 D1 后，通过 Cloudflare Queues 异步触发 AI 任务，提前生成好存入数据库。
*   **代码片段示例**：
    ```javascript
    import { Ai } from '@cloudflare/ai';

    // 在 Worker 中
    const ai = new Ai(env.AI);
    const response = await ai.run('@cf/meta/llama-3-8b-instruct', {
        messages: [
            { role: 'system', content: '你是一个科技新闻助手。请用中文简要总结以下文章的核心观点，不超过3点。' },
            { role: 'user', content: articleContent }
        ]
    });
    // 将 response.response 保存到 D1 的 ai_summary 字段
    ```

### 3.3 图片右下角的翻译功能
*   同样使用 Workers AI。
*   **模型**：`@cf/meta/m2m100-1.2b` (支持多种语言互译)。
*   **前端交互**：用户选中文本 -> 发送请求给 Worker -> Worker 调用模型 -> 返回翻译结果。

---

## 4. 前端开发 (Hosted on Cloudflare Pages)

*   **框架**：React + Tailwind CSS (复刻图片中的深色 UI)。
*   **数据获取**：直接调用同域下的 Workers API (例如 `/api/feeds`, `/api/articles`).
*   **状态管理**：使用 TanStack Query (React Query) 处理缓存和同步，因为 D1 在边缘，读写速度极快，体验接近本地 App。

---

## 5. 开发阶段规划 (Phases)

### 第一阶段：基础设施搭建 (Week 1)
1.  **环境配置**：安装 `wrangler` CLI，初始化 Hono 项目。
2.  **数据库**：创建 D1 数据库，编写并执行 SQL 迁移文件。
3.  **后端 API**：实现 `/subscribe` (添加源) 和 `/refresh` (手动触发抓取) 接口。
4.  **部署**：将 Hello World 部署到 `*.workers.dev`。

### 第二阶段：抓取引擎与列表展示 (Week 2)
1.  **Cron Job**：编写定时抓取逻辑，解决 XML 解析兼容性问题。
2.  **前端 UI**：实现三栏布局（左侧导航、中间列表、右侧详情）。
3.  **联调**：前端从 Worker 获取数据并在列表中渲染图文。

### 第三阶段：AI 能力集成 (Week 3)
1.  **AI 绑定**：在 `wrangler.toml` 中配置 Workers AI binding。
2.  **Prompt 调试**：调整 Llama 3 的提示词，使其生成的总结像图片中那样简洁（"AI 总结"）。
3.  **翻译功能**：实现选中文本翻译的 API。

### 第四阶段：优化与发布 (Week 4)
1.  **缓存策略**：对于不常变的 RSS 历史数据，使用 Cache API 缓存响应，减少 D1 读操作。
2.  **代理图片**：RSS 中的图片往往有防盗链，写一个 Worker 路由 `/api/proxy-image?url=...` 来转发图片请求。
3.  **PWA 封装**：配置 manifest.json，使其可以安装在桌面和手机上。

---

## 6. 技术难点与解决方案

| 难点 | Cloudflare 解决方案 |
| :--- | :--- |
| **RSS 图片防盗链** | 图片无法在前端直接加载。**解决**：创建一个简单的 Worker 路由作为 Image Proxy，伪造 Referer 头。 |
| **XML 解析性能** | V8 Isolate 环境没有原生 DOMParser。**解决**：使用纯 JS 库如 `fast-xml-parser` 或 `cheerio` (用于清洗 HTML)。 |
| **长文章超出 AI Token** | 文章太长无法放入 AI 上下文。**解决**：先截取前 4000 字符，或使用 Cloudflare 的 `Bart` 模型（擅长摘要）而非 Llama。 |
| **数据库并发写入** | RSS 批量更新时可能锁死 D1。**解决**：使用 Cloudflare Queues 将写入操作排队，或分批次写入。 |

## 7. 必要的 `wrangler.toml` 配置预览

```toml
name = "folo-next"
main = "src/index.ts"
compatibility_date = "2024-02-09"

# 数据库绑定
[[d1_databases]]
binding = "DB"
database_name = "folo-db"
database_id = "xxxx-xxxx-xxxx"

# AI 绑定
[ai]
binding = "AI"

# 定时任务 (例如每 20 分钟)
[triggers]
crons = ["*/20 * * * *"]

# 静态资源 (前端构建产物)
[site]
bucket = "./dist"
entry-point = "workers-site"
```

这个方案能让你以**每月 0 美元**的成本启动这个项目（直到你拥有大量用户），并且利用了 Cloudflare 强大的边缘 AI 能力，完美复刻并超越图片中的功能体验。
