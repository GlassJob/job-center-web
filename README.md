# Job Center Admin UI

面向重构后 Job Center 的纯前端管理控制台，技术栈为 Vite + Vue 3 + TypeScript + Element Plus + Pinia + Vue Router。视觉风格参考 OpenMetadata（主色 `#7147E8`），不依赖旧版 PHP `job-admin`，也不实现自有后端。

## 功能页面

- 运行概览：服务 / 任务 / 在线与异常实例，即将触发的调度；今日调度与失败列表待后端统计接口
- 任务管理：跨服务查看任务、调度和下次触发时间，可直接「执行一次」或启用 / 停用
- 执行记录：页面已预留，等待执行列表接口
- 实例：跨服务查看执行器实例状态与心跳
- 服务列表 / 服务详情（概览、任务、凭据、实例）
- 任务详情：页头可执行一次，概览展示调度摘要，最近执行待接入
- 执行详情（含取消）
- 客户端（创建、编辑、轮换、吊销）
- 审计查询与详情（before / after JSON）
- 连接设置

管理端目前没有全局任务 / 实例 / 执行列表，也没有日志或 SSE 接口。控制台会先按服务聚合已有接口；缺数据的位置已标明「待接入」。希望补充的接口见 [docs/api-wishlist.md](docs/api-wishlist.md)。执行页仍支持手动触发、按 ID 查看，以及本浏览器会话内的「最近触发」记录。实例接口为只读。

## 本地开发

```bash
pnpm install
pnpm dev
```

默认地址：[http://127.0.0.1:5174](http://127.0.0.1:5174)

生产构建：

```bash
pnpm build
pnpm preview
```

## 连接设置

打开「连接设置」页填写：

| 字段 | 说明 |
| --- | --- |
| Base URL | Job Center 根地址。生产默认 `getCurrentDomain`（当前协议+域名，同域部署无需改）。**留空或 `/`** 为相对路径，开发走 Vite 代理。 |
| Client ID / Secret | Admin API 的 HMAC 凭证，仅保存在本机 `localStorage`，关闭一次性密钥弹窗后不会再存储明文。 |
| Operator ID / Name | 写入请求头并进入审计的操作者信息。 |

保存后可点击「测试连接」：先探测 `/health/*`（无需签名），再发起带签名的 `GET /v1/admin/services?limit=1`。

## 环境变量（对齐 buildadmin）

| 文件 | 作用 |
| --- | --- |
| `.env.development` | 本地：`VITE_JC_BASE_URL` 留空 + `VITE_JC_PROXY_TARGET` 指向本机 job-center |
| `.env.production` | 线上：`VITE_JC_BASE_URL=getCurrentDomain`（或固定后端 URL）；**服务地址仅打包时设定，运行时不可改** |
| `.env.development.local` | 本机密钥等（`VITE_JC_CLIENT_ID` / `SECRET`），git 忽略；**仅开发模式加载**，不会打进生产包 |
| `.env.local` | 勿放客户端密钥：生产 `vite build` 也会加载该文件 |

开发服务器会把 `/v1`、`/health` 代理到 `VITE_JC_PROXY_TARGET`（默认 `http://127.0.0.1:8080`）。未配置凭证时进入 `/login`；生产设置页只管理本机凭证，服务地址只读展示构建配置。

## 鉴权说明

签名算法已与重构后的 Job Center 对齐（与旧版 job-center 不同）：

```
METHOD
PATH
QUERY
Client-Id
Timestamp
Nonce
Operator-Id
Operator-Name
hex(sha256(body))
```

- `PATH` 仅为路径，例如 `/v1/admin/services`
- `QUERY` 按 RFC3986 编码后，以 key、value 排序并以 `&` 连接；无查询串时为空
- `body` 为实际发送的紧凑 JSON 字节；无请求体时为空字符串
- 签名为 `HMAC-SHA256(canonical, client_secret)` 的小写十六进制，通过 Web Crypto 在浏览器内计算

请求头：`X-JC-Client-Id`、`X-JC-Timestamp`、`X-JC-Nonce`、`X-JC-Operator-Id`、`X-JC-Operator-Name`、`X-JC-Signature`。

## 许可证

本项目原创代码采用 [Apache License 2.0](./LICENSE)。第三方依赖、图标与字体仍遵循各自的许可证，不因本项目的许可声明而改变。依赖与资源说明见 [第三方许可清单](./THIRD_PARTY_NOTICES.md)。
