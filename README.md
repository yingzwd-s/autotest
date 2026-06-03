# 自动化测试录制工具

一个功能强大的 Web 自动化测试用例生成工具，支持操作录制、脚本生成、批量执行和定时任务。

## 功能特性

- 🎬 **操作录制**: 实时录制你在浏览器中的操作
- 📜 **自动脚本生成**: 根据录制的操作自动生成 Puppeteer 测试脚本
- 🤖 **AI 增强**: 集成大语言模型，优化生成的测试脚本
- 📋 **脚本管理**: 查看、编辑和管理录制的测试脚本
- ▶️ **批量执行**: 支持批量执行多个测试脚本
- ⏰ **定时任务**: 使用 Cron 表达式设置定时执行任务
- 📊 **测试报告**: 自动生成美观的测试报告

## 快速开始

### 1. 安装依赖

```bash
npm run install-all
```

### 2. 配置环境变量 (可选)

如果需要使用 AI 增强、AI 生成脚本或 Python 转换功能，复制 `.env.example` 为 `.env` 并填入模型服务配置:

```bash
cp .env.example .env
# 编辑 .env 文件
```

支持 OpenAI-Compatible 接口的常见模型服务，例如 OpenAI、DeepSeek、通义千问、智谱、Moonshot Kimi、火山/豆包、OpenRouter、Ollama 和自定义网关。

示例:

```bash
AI_PROVIDER=deepseek
DEEPSEEK_API_KEY=your_key
DEEPSEEK_MODEL=deepseek-chat
```

### 3. 启动应用

```bash
npm run dev
```

这会同时启动后端服务器 (端口 3001) 和前端开发服务器 (端口 3000)。

### 4. 访问应用

打开浏览器访问 `http://localhost:3000`

## 使用说明

### 录制测试用例

1. 在首页输入要测试的网站 URL
2. 点击 "开始录制" 按钮
3. 在弹出的浏览器中进行操作
4. 完成后点击 "结束录制"
5. 系统会自动生成测试脚本

### 管理测试脚本

1. 进入 "脚本管理" 页面
2. 可以查看、执行、删除脚本
3. 支持多选批量执行
4. 可以用 AI 生成脚本、优化脚本，或转换为 Playwright Python
5. 可以为脚本设置定时执行任务

### 查看测试报告

1. 进入 "测试报告" 页面
2. 查看所有执行过的测试报告

## Cron 表达式示例

- `0 9 * * *` - 每天上午 9 点执行
- `0 */6 * * *` - 每 6 小时执行一次
- `0 0 * * 0` - 每周日午夜执行
- `30 8 1 * *` - 每月 1 号上午 8:30 执行

## 技术栈

- **后端**: Node.js + Express + Puppeteer
- **前端**: React
- **实时通信**: Socket.IO
- **定时任务**: node-cron
- **AI 集成**: OpenAI-Compatible 大模型接口

## 目录结构

```
.
├── client/              # 前端 React 应用
│   ├── src/
│   │   ├── components/  # React 组件
│   │   ├── App.js
│   │   └── index.js
│   └── public/
├── server/              # 后端服务
│   ├── index.js         # 主入口
│   ├── recorder.js      # 录制器
│   ├── scriptManager.js # 脚本管理
│   ├── scriptExecutor.js # 脚本执行
│   ├── reportGenerator.js # 报告生成
│   └── llmHelper.js     # AI 增强
├── data/                # 数据存储
│   ├── scripts/         # 录制的脚本
│   └── reports/         # 测试报告
└── package.json
```

## 注意事项

- 确保你的系统已安装 Chrome/Chromium 浏览器
- Puppeteer 会自动下载 Chromium，首次启动可能需要一些时间
- 建议在开发环境使用，生产环境请做好安全措施
