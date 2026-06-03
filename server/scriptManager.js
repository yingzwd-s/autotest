const fs = require('fs-extra');
const path = require('path');

class ScriptManager {
  constructor(scriptsDir) {
    this.scriptsDir = scriptsDir;
    fs.ensureDirSync(scriptsDir);
  }

  generateScript(actions) {
    const jsString = (value) => JSON.stringify(String(value ?? ''));
    const jsAction = (action) => JSON.stringify(action);
    const recordedMaxX = Math.max(1, ...actions.map(action => Number(action.x) || 0)) + 80;
    const recordedMaxY = Math.max(1, ...actions.map(action => Number(action.y) || 0)) + 80;
    const optimizedActions = [];

    for (const action of actions) {
      const previous = optimizedActions[optimizedActions.length - 1];
      if (
        action.type === 'input' &&
        previous?.type === 'input' &&
        previous.selector === action.selector
      ) {
        optimizedActions[optimizedActions.length - 1] = action;
      } else {
        optimizedActions.push(action);
      }
    }

    let script = `const puppeteer = require('puppeteer');\n\n`;
    script += `const RECORDED_VIEWPORT = { width: ${recordedMaxX}, height: ${recordedMaxY} };\n\n`;
    script += `function isTargetClosedError(error) {\n`;
    script += `  return /Target closed|Session closed|Connection closed|Protocol error \\(Input\\.dispatchMouseEvent\\)/i.test(String(error?.message || error));\n`;
    script += `}\n\n`;
    script += `async function getActivePage(browser, currentPage) {\n`;
    script += `  if (currentPage && !currentPage.isClosed()) return currentPage;\n`;
    script += `  const pages = (await browser.pages()).filter(page => !page.isClosed());\n`;
    script += `  return pages[pages.length - 1] || null;\n`;
    script += `}\n\n`;
    script += `async function waitSafely(page, timeout) {\n`;
    script += `  if (!page || page.isClosed()) return;\n`;
    script += `  try {\n`;
    script += `    await page.waitForTimeout(timeout);\n`;
    script += `  } catch (error) {\n`;
    script += `    if (!isTargetClosedError(error)) throw error;\n`;
    script += `  }\n`;
    script += `}\n\n`;
    script += `async function settlePage(browser, page) {\n`;
    script += `  page = await getActivePage(browser, page);\n`;
    script += `  if (!page) return null;\n`;
    script += `  try {\n`;
    script += `    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 1200 });\n`;
    script += `  } catch (error) {\n`;
    script += `    if (isTargetClosedError(error)) return await getActivePage(browser, page);\n`;
    script += `  }\n`;
    script += `  return await getActivePage(browser, page);\n`;
    script += `}\n\n`;
    script += `async function getVisibleElements(page, selector) {\n`;
    script += `  const elements = await page.$$(selector);\n`;
    script += `  const visible = [];\n`;
    script += `  for (const element of elements) {\n`;
    script += `    const box = await element.boundingBox();\n`;
    script += `    if (box && box.width > 0 && box.height > 0) visible.push(element);\n`;
    script += `  }\n`;
    script += `  return visible;\n`;
    script += `}\n\n`;
    script += `async function findElement(page, action) {\n`;
    script += `  const selectors = [action.selector, ...(action.selectorCandidates || [])].filter(Boolean);\n`;
    script += `  for (const selector of selectors) {\n`;
    script += `    try {\n`;
    script += `      const timeout = /^#el-id-/.test(selector) ? 800 : 2500;\n`;
    script += `      const element = await page.waitForSelector(selector, { timeout, visible: true });\n`;
    script += `      if (element) return element;\n`;
    script += `    } catch (error) {}\n`;
    script += `  }\n\n`;
    script += `  if ((action.tagName === 'INPUT' || action.tagName === 'TEXTAREA') && Number.isInteger(action.inputIndex)) {\n`;
    script += `    const inputs = await getVisibleElements(page, 'input:not([type="hidden"]), textarea');\n`;
    script += `    if (inputs[action.inputIndex]) return inputs[action.inputIndex];\n`;
    script += `  }\n\n`;
    script += `  if (action.text && action.text.trim()) {\n`;
    script += `    const elementHandle = await page.evaluateHandle((action) => {\n`;
    script += `      const isVisible = (element) => {\n`;
    script += `        const rect = element.getBoundingClientRect();\n`;
    script += `        const style = window.getComputedStyle(element);\n`;
    script += `        return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';\n`;
    script += `      };\n`;
    script += `      const selectors = ['button', 'a', 'label', '[role="button"]', '[role="option"]', '[role="menuitem"]', 'span', 'div'];\n`;
    script += `      const candidates = selectors.flatMap(selector => Array.from(document.querySelectorAll(selector)));\n`;
    script += `      return candidates.find(element => isVisible(element) && element.textContent && element.textContent.trim().includes(action.text.trim())) || null;\n`;
    script += `    }, action);\n`;
    script += `    const element = elementHandle.asElement();\n`;
    script += `    if (element) return element;\n`;
    script += `  }\n\n`;
    script += `  return null;\n`;
    script += `}\n\n`;
    script += `async function clickAction(browser, page, action) {\n`;
    script += `  page = await getActivePage(browser, page);\n`;
    script += `  if (!page) return null;\n`;
    script += `  try {\n`;
    script += `    const element = await findElement(page, action);\n`;
    script += `    if (element) {\n`;
    script += `      await element.click();\n`;
    script += `      return await settlePage(browser, page);\n`;
    script += `    }\n`;
    script += `    const viewport = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));\n`;
    script += `    if (Number.isFinite(action.x) && Number.isFinite(action.y) && action.x >= 0 && action.y >= 0) {\n`;
    script += `      const x = action.x <= viewport.width ? action.x : Math.max(1, Math.min(viewport.width - 1, action.x * viewport.width / RECORDED_VIEWPORT.width));\n`;
    script += `      const y = action.y <= viewport.height ? action.y : Math.max(1, Math.min(viewport.height - 1, action.y * viewport.height / RECORDED_VIEWPORT.height));\n`;
    script += `      await page.mouse.click(x, y);\n`;
    script += `      return await settlePage(browser, page);\n`;
    script += `    }\n`;
    script += `    throw new Error('找不到可点击元素: ' + action.selector);\n`;
    script += `  } catch (error) {\n`;
    script += `    if (isTargetClosedError(error)) return await getActivePage(browser, page);\n`;
    script += `    throw error;\n`;
    script += `  }\n`;
    script += `}\n\n`;
    script += `async function inputAction(browser, page, action) {\n`;
    script += `  page = await getActivePage(browser, page);\n`;
    script += `  if (!page) return null;\n`;
    script += `  try {\n`;
    script += `    const element = await findElement(page, action);\n`;
    script += `    if (element) {\n`;
    script += `      await element.click({ clickCount: 3 });\n`;
    script += `    }\n`;
    script += `    await page.keyboard.type(String(action.value || ''));\n`;
    script += `    return await getActivePage(browser, page);\n`;
    script += `  } catch (error) {\n`;
    script += `    if (isTargetClosedError(error)) return await getActivePage(browser, page);\n`;
    script += `    throw error;\n`;
    script += `  }\n`;
    script += `}\n\n`;
    script += `async function setCheckedAction(browser, page, action) {\n`;
    script += `  page = await getActivePage(browser, page);\n`;
    script += `  if (!page) return null;\n`;
    script += `  try {\n`;
    script += `    const element = await findElement(page, action);\n`;
    script += `    if (!element) throw new Error('找不到可勾选元素: ' + action.selector);\n`;
    script += `    await element.evaluate((input, checked) => {\n`;
    script += `      input.checked = checked;\n`;
    script += `      input.dispatchEvent(new Event('input', { bubbles: true }));\n`;
    script += `      input.dispatchEvent(new Event('change', { bubbles: true }));\n`;
    script += `    }, Boolean(action.checked));\n`;
    script += `    return await getActivePage(browser, page);\n`;
    script += `  } catch (error) {\n`;
    script += `    if (isTargetClosedError(error)) return await getActivePage(browser, page);\n`;
    script += `    throw error;\n`;
    script += `  }\n`;
    script += `}\n\n`;
    script += `async function runTest() {\n`;
    script += `  const browser = await puppeteer.launch({ headless: 'new', ignoreHTTPSErrors: true, args: ['--ignore-certificate-errors', '--allow-insecure-localhost'] });\n`;
    script += `  let page = await browser.newPage();\n`;
    script += `  await page.setViewport({ width: 1920, height: 1080 });\n\n`;

    for (const action of optimizedActions) {
      if (action.type === 'navigation') {
        script += `  page = await getActivePage(browser, page);\n`;
        script += `  if (!page) page = await browser.newPage();\n`;
        script += `  await page.goto(${jsString(action.url)}, { waitUntil: 'networkidle2' });\n`;
      } else if (action.type === 'click') {
        script += `  page = await clickAction(browser, page, ${jsAction(action)});\n`;
        script += `  await waitSafely(page, 500);\n`;
      } else if (action.type === 'input') {
        script += `  page = await inputAction(browser, page, ${jsAction(action)});\n`;
        script += `  await waitSafely(page, 300);\n`;
      } else if (action.type === 'setChecked') {
        script += `  page = await setCheckedAction(browser, page, ${jsAction(action)});\n`;
        script += `  await waitSafely(page, 300);\n`;
      } else if (action.type === 'keydown') {
        if (action.key === 'Enter') {
          script += `  await page.keyboard.press('Enter');\n`;
        } else if (action.key === 'Escape') {
          script += `  await page.keyboard.press('Escape');\n`;
        }
        script += `  await waitSafely(page, 300);\n`;
      }
    }

    script += `\n  await waitSafely(page, 2000);\n`;
    script += `  await browser.close();\n`;
    script += `}\n\n`;
    script += `await runTest();\n`;

    return script;
  }

  async save(scriptData) {
    const filePath = path.join(this.scriptsDir, `${scriptData.id}.json`);
    await fs.writeJson(filePath, scriptData, { spaces: 2 });
  }

  async get(id) {
    const filePath = path.join(this.scriptsDir, `${id}.json`);
    if (!await fs.pathExists(filePath)) {
      throw new Error('Script not found');
    }
    return await fs.readJson(filePath);
  }

  async update(id, updates) {
    const current = await this.get(id);
    const next = {
      ...current,
      ...updates,
      id: current.id,
      updatedAt: new Date().toISOString()
    };
    await this.save(next);
    return next;
  }

  async list() {
    const files = await fs.readdir(this.scriptsDir);
    const scripts = [];
    
    for (const file of files) {
      if (file.endsWith('.json')) {
        const filePath = path.join(this.scriptsDir, file);
        const data = await fs.readJson(filePath);
        scripts.push({
          id: data.id,
          name: data.name,
          projectName: data.projectName || '默认项目',
          version: data.version || '未分类版本',
          updatedAt: data.updatedAt,
          createdAt: data.createdAt
        });
      }
    }
    
    return scripts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  async delete(id) {
    const filePath = path.join(this.scriptsDir, `${id}.json`);
    if (!await fs.pathExists(filePath)) {
      throw new Error('Script not found');
    }
    await fs.remove(filePath);
  }
}

module.exports = { ScriptManager };
