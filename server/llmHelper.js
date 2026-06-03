const axios = require('axios');
require('dotenv').config();

const PROVIDERS = {
  openai: {
    name: 'OpenAI',
    baseURL: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    apiKeyEnv: 'OPENAI_API_KEY'
  },
  deepseek: {
    name: 'DeepSeek',
    baseURL: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    apiKeyEnv: 'DEEPSEEK_API_KEY'
  },
  qwen: {
    name: '通义千问',
    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    apiKeyEnv: 'QWEN_API_KEY'
  },
  zhipu: {
    name: '智谱 AI',
    baseURL: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    apiKeyEnv: 'ZHIPU_API_KEY'
  },
  moonshot: {
    name: 'Moonshot Kimi',
    baseURL: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
    apiKeyEnv: 'MOONSHOT_API_KEY'
  },
  doubao: {
    name: '火山/豆包',
    baseURL: 'https://ark.cn-beijing.volces.com/api/v3',
    model: 'doubao-pro-32k',
    apiKeyEnv: 'DOUBAO_API_KEY'
  },
  openrouter: {
    name: 'OpenRouter',
    baseURL: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    apiKeyEnv: 'OPENROUTER_API_KEY'
  },
  ollama: {
    name: 'Ollama 本地模型',
    baseURL: 'http://localhost:11434/v1',
    model: 'llama3.1',
    apiKeyEnv: 'OLLAMA_API_KEY',
    allowMissingKey: true
  },
  custom: {
    name: '自定义 OpenAI-Compatible',
    baseURL: process.env.AI_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    model: process.env.AI_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini',
    apiKeyEnv: 'AI_API_KEY'
  }
};

class LLMHelper {
  constructor() {
    this.defaultProvider = process.env.AI_PROVIDER || (process.env.OPENAI_API_KEY ? 'openai' : 'custom');
  }

  getProviders() {
    return Object.entries(PROVIDERS).map(([id, provider]) => ({
      id,
      name: provider.name,
      baseURL: process.env[`${id.toUpperCase()}_BASE_URL`] || provider.baseURL,
      defaultModel: process.env[`${id.toUpperCase()}_MODEL`] || provider.model,
      configured: provider.allowMissingKey || Boolean(this.getApiKey(id)),
      allowMissingKey: Boolean(provider.allowMissingKey)
    }));
  }

  getApiKey(providerId) {
    const provider = PROVIDERS[providerId] || PROVIDERS.custom;
    return (
      process.env[`${providerId.toUpperCase()}_API_KEY`] ||
      process.env[provider.apiKeyEnv] ||
      (providerId === 'openai' ? process.env.OPENAI_API_KEY : '') ||
      (providerId === 'custom' ? process.env.AI_API_KEY || process.env.OPENAI_API_KEY : '')
    );
  }

  getProviderConfig(options = {}) {
    const providerId = options.provider || this.defaultProvider;
    const provider = PROVIDERS[providerId] || PROVIDERS.custom;
    const baseURL = options.baseURL || process.env[`${providerId.toUpperCase()}_BASE_URL`] || provider.baseURL;
    const model = options.model || process.env[`${providerId.toUpperCase()}_MODEL`] || provider.model;
    const apiKey = options.apiKey || this.getApiKey(providerId);

    if (!apiKey && !provider.allowMissingKey) {
      throw new Error(`未配置 ${provider.name} API Key，请在 .env 中配置 ${provider.apiKeyEnv} 或 ${providerId.toUpperCase()}_API_KEY`);
    }

    return {
      providerId,
      name: provider.name,
      baseURL,
      model,
      apiKey,
      allowMissingKey: provider.allowMissingKey
    };
  }

  async chat(messages, options = {}) {
    const config = this.getProviderConfig(options);
    const headers = {
      'Content-Type': 'application/json'
    };

    if (config.apiKey) {
      headers.Authorization = `Bearer ${config.apiKey}`;
    }

    const response = await axios.post(
      `${config.baseURL.replace(/\/$/, '')}/chat/completions`,
      {
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.2,
        max_tokens: options.maxTokens ?? 4000
      },
      {
        headers,
        timeout: options.timeout || 120000
      }
    );

    return response.data.choices?.[0]?.message?.content?.trim() || '';
  }

  stripCodeFence(content) {
    return String(content || '')
      .replace(/^```[a-zA-Z0-9_-]*\s*/g, '')
      .replace(/```$/g, '')
      .trim();
  }

  describeActions(actions = []) {
    return actions.map((action, index) => {
      if (action.type === 'navigation') {
        return `${index + 1}. 打开页面: ${action.url}`;
      }
      if (action.type === 'click') {
        return `${index + 1}. 点击: ${action.selector} (文本: ${action.text || 'N/A'})`;
      }
      if (action.type === 'input') {
        return `${index + 1}. 输入: ${action.selector} (值: ${action.value})`;
      }
      if (action.type === 'setChecked') {
        return `${index + 1}. 设置选中: ${action.selector} = ${action.checked}`;
      }
      if (action.type === 'keydown') {
        return `${index + 1}. 按键: ${action.key}`;
      }
      return `${index + 1}. ${action.type}`;
    }).join('\n');
  }

  async enhanceScript(script, actions = [], options = {}) {
    const actionsDescription = this.describeActions(actions);
    const prompt = `请优化以下 Puppeteer 自动化测试脚本。

用户操作记录:
${actionsDescription || '无'}

原始脚本:
\`\`\`javascript
${script}
\`\`\`

要求:
1. 保留原有业务流程，不要删除关键步骤。
2. 使用更稳健的等待逻辑。
3. 增加必要的错误处理、日志和截图。
4. 不要引入除 puppeteer 以外的新依赖。
5. 返回可以直接运行的完整 JavaScript 代码。
6. 最后一行必须是 await runTest();。

只返回代码，不要解释。`;

    try {
      const content = await this.chat([
        {
          role: 'system',
          content: '你是资深自动化测试工程师，擅长编写稳定、可维护的 Puppeteer 测试脚本。'
        },
        { role: 'user', content: prompt }
      ], options);

      return this.stripCodeFence(content) || script;
    } catch (error) {
      console.error('LLM enhancement failed:', error.response?.data || error.message);
      if (options.throwOnError) {
        throw error;
      }
      return script;
    }
  }

  async generateScript({ description, targetUrl }, options = {}) {
    const prompt = `请根据用户描述生成一个 Puppeteer 自动化测试脚本。

目标 URL: ${targetUrl || '用户未提供'}
测试目标:
${description}

要求:
1. 生成完整 JavaScript 代码，只使用 puppeteer。
2. 代码包含 async function runTest()。
3. 使用 await puppeteer.launch({ headless: 'new' })。
4. 如果提供目标 URL，先 page.goto 目标 URL。
5. 为关键步骤添加稳健等待、日志和必要断言。
6. 结束时关闭 browser。
7. 最后一行必须是 await runTest();。

只返回代码，不要解释。`;

    const content = await this.chat([
      {
        role: 'system',
        content: '你是自动化测试脚本生成助手，只输出可执行代码。'
      },
      { role: 'user', content: prompt }
    ], options);

    return this.stripCodeFence(content);
  }

  async convertToPython(script, options = {}) {
    const prompt = `请把以下 Puppeteer JavaScript 自动化测试脚本转换为 Python 版本。

JavaScript 脚本:
\`\`\`javascript
${script}
\`\`\`

要求:
1. 使用 Playwright Python 同步 API。
2. 生成完整可运行 Python 文件。
3. 保留原始测试流程、等待逻辑、日志和错误处理。
4. 不要输出解释，只输出 Python 代码。
5. 包含 if __name__ == "__main__": 入口。`;

    const content = await this.chat([
      {
        role: 'system',
        content: '你是自动化测试迁移助手，擅长把 Puppeteer 脚本转换为 Playwright Python。'
      },
      { role: 'user', content: prompt }
    ], options);

    return this.stripCodeFence(content);
  }
}

module.exports = { LLMHelper, PROVIDERS };
