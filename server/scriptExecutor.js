const vm = require('vm');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs-extra');
const { createLaunchOptions } = require('./browserLauncher');

class ScriptExecutor {
  normalizeScript(scriptCode, options = {}) {
    const headlessValue = options.visible ? 'false' : "'new'";

    return scriptCode
      .replace(/headless:\s*(false|true|'new'|"new")/g, `headless: ${headlessValue}`)
      .replace(
        /runTest\(\)\.catch\(console\.error\);?\s*$/m,
        'await runTest();'
      );
  }

  async execute(scriptCode, options = {}) {
    const executionId = uuidv4();
    const startTime = Date.now();
    let success = false;
    let error = null;
    let logs = [];
    const launchedBrowsers = new Set();

    try {
      const puppeteer = require('puppeteer');
      const compatiblePuppeteer = Object.create(puppeteer);

      compatiblePuppeteer.launch = async (launchInput = {}) => {
        const requestedLaunchOptions = {
          ...launchInput,
          headless: options.visible ? false : (launchInput.headless ?? 'new'),
          slowMo: options.visible ? (launchInput.slowMo ?? 150) : launchInput.slowMo
        };
        const { launchOptions, tempUserDataDir, shouldCleanupUserDataDir } = await createLaunchOptions(requestedLaunchOptions);
        const browser = await puppeteer.launch(launchOptions);
        launchedBrowsers.add(browser);
        const originalClose = browser.close.bind(browser);
        let closed = false;

        browser.close = async () => {
          if (closed) {
            return;
          }
          closed = true;
          try {
            await originalClose();
          } finally {
            launchedBrowsers.delete(browser);
            if (shouldCleanupUserDataDir) {
              await fs.remove(tempUserDataDir);
            }
          }
        };

        return browser;
      };
      
      const sandboxRequire = (moduleName) => {
        if (moduleName === 'puppeteer') {
          return compatiblePuppeteer;
        }

        return require(moduleName);
      };

      const context = vm.createContext({
        puppeteer: compatiblePuppeteer,
        console: {
          log: (...args) => logs.push({ type: 'log', message: args.join(' ') }),
          error: (...args) => logs.push({ type: 'error', message: args.join(' ') }),
          warn: (...args) => logs.push({ type: 'warn', message: args.join(' ') })
        },
        require: sandboxRequire
      });

      const normalizedScript = this.normalizeScript(scriptCode, options);
      const wrappedScript = `
        (async () => {
          try {
            ${normalizedScript}
            return { success: true };
          } catch (err) {
            return { success: false, error: err.message, stack: err.stack };
          }
        })();
      `;

      const result = await vm.runInContext(wrappedScript, context);
      
      if (result.success) {
        success = true;
      } else {
        error = result.error;
        logs.push({ type: 'error', message: result.error });
      }
    } catch (err) {
      error = err.message;
      logs.push({ type: 'error', message: err.message });
    } finally {
      for (const browser of Array.from(launchedBrowsers)) {
        try {
          await browser.close();
        } catch (closeError) {
          logs.push({ type: 'warn', message: `浏览器自动关闭失败: ${closeError.message}` });
        }
      }
    }

    const endTime = Date.now();

    return {
      executionId,
      success,
      error,
      logs,
      startTime,
      endTime,
      duration: endTime - startTime
    };
  }
}

module.exports = { ScriptExecutor };
