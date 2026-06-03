const puppeteer = require('puppeteer');
const fs = require('fs-extra');
const { createLaunchOptions, findChromePath } = require('./browserLauncher');

class Recorder {
  constructor() {
    this.browser = null;
    this.page = null;
    this.actions = [];
    this.socket = null;
    this.tempUserDataDir = null;
  }

  async start(url, socket) {
    this.socket = socket;
    const targetUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    this.actions = [{
      type: 'navigation',
      timestamp: Date.now(),
      url: targetUrl
    }];
    
    const chromePath = findChromePath();
    console.log('使用 Chrome 路径:', chromePath || 'Puppeteer 默认 Chromium');

    const { launchOptions, tempUserDataDir } = await createLaunchOptions({
      headless: false,
      defaultViewport: null,
      args: [
        '--start-maximized'
      ]
    });
    this.tempUserDataDir = tempUserDataDir;
    
    this.browser = await puppeteer.launch(launchOptions);
    
    this.page = await this.browser.newPage();
    const client = await this.page.target().createCDPSession();
    await client.send('Security.setIgnoreCertificateErrors', { ignore: true });
    
    await this.page.exposeFunction('recordAction', (action) => {
      this.actions.push(action);
      if (this.socket) {
        this.socket.emit('action-recorded', action);
      }
    });
    
    await this.page.evaluateOnNewDocument(() => {
      const recordAction = (type, details) => {
        window.recordAction({
          type,
          timestamp: Date.now(),
          ...details
        });
      };

      const escapeCss = (value) => {
        if (window.CSS?.escape) {
          return window.CSS.escape(value);
        }
        return String(value).replace(/["\\]/g, '\\$&');
      };

      const isStableId = (id) => {
        return Boolean(id) && !/^(el-id-|input-|select-|checkbox-|radio-|button-)\d*/i.test(id);
      };

      const isUsefulClass = (className) => {
        return className &&
          !/^(is-|el-tooltip__trigger$|active$|focus$|hover$|selected$|checked$)/.test(className) &&
          !className.includes('[') &&
          !className.includes('!');
      };

      const isVisible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      };

      const getVisibleIndex = (element, selector) => {
        const elements = Array.from(document.querySelectorAll(selector)).filter(isVisible);
        const index = elements.indexOf(element);
        return index >= 0 ? index : undefined;
      };

      const getInteractiveElement = (element) => {
        return element.closest('button, a, input, textarea, select, label, [role="button"], [role="option"], [role="menuitem"]') || element;
      };

      window.getSelectorCandidates = (element) => {
        const candidates = [];
        const add = (selector) => {
          if (selector && !candidates.includes(selector)) {
            candidates.push(selector);
          }
        };

        if (isStableId(element.id)) {
          add(`#${escapeCss(element.id)}`);
        }

        ['data-testid', 'data-test', 'data-cy', 'name', 'placeholder', 'aria-label', 'title'].forEach((attr) => {
          const value = element.getAttribute(attr);
          if (value) {
            add(`${element.tagName.toLowerCase()}[${attr}="${escapeCss(value)}"]`);
          }
        });

        if (element.tagName === 'INPUT' && element.type) {
          add(`input[type="${escapeCss(element.type)}"]`);
        }

        return candidates;
      };

      window.getElementSelector = (element) => {
        const directCandidate = window.getSelectorCandidates(element)[0];
        if (directCandidate && directCandidate !== `input[type="${element.type}"]`) {
          return directCandidate;
        }
        
        const path = [];
        while (element && element.nodeType === Node.ELEMENT_NODE) {
          let selector = element.tagName.toLowerCase();
          
          if (element.className && typeof element.className === 'string') {
            const classes = element.className.trim().split(/\s+/).filter(isUsefulClass).slice(0, 3);
            if (classes.length > 0) {
              selector += '.' + classes.map(escapeCss).join('.');
            }
          }
          
          const parent = element.parentNode;
          if (parent) {
            const siblings = Array.from(parent.children).filter(
              child => child.tagName === element.tagName
            );
            if (siblings.length > 1) {
              const index = siblings.indexOf(element) + 1;
              selector += `:nth-of-type(${index})`;
            }
          }
          
          path.unshift(selector);
          element = parent;
          
          if (path.length > 4) break;
        }
        
        return path.join(' > ');
      };

      document.addEventListener('click', (e) => {
        const element = getInteractiveElement(e.target);
        const selector = window.getElementSelector(element);
        recordAction('click', {
          selector,
          selectorCandidates: window.getSelectorCandidates(element),
          tagName: element.tagName,
          text: element.textContent?.trim()?.substring(0, 50),
          inputIndex: element.matches('input, textarea') ? getVisibleIndex(element, 'input, textarea') : undefined,
          x: e.clientX,
          y: e.clientY
        });
      }, true);

      document.addEventListener('input', (e) => {
        const element = e.target;
        const selector = window.getElementSelector(element);
        if (element.type === 'checkbox' || element.type === 'radio') {
          recordAction('setChecked', {
            selector,
            selectorCandidates: window.getSelectorCandidates(element),
            tagName: element.tagName,
            inputIndex: getVisibleIndex(element, 'input[type="checkbox"], input[type="radio"]'),
            checked: element.checked
          });
          return;
        }

        recordAction('input', {
          selector,
          selectorCandidates: window.getSelectorCandidates(element),
          tagName: element.tagName,
          inputIndex: element.matches('input, textarea') ? getVisibleIndex(element, 'input, textarea') : undefined,
          value: element.value,
          inputType: e.inputType
        });
      }, true);

      document.addEventListener('keydown', (e) => {
        if (['Enter', 'Escape', 'Tab'].includes(e.key)) {
          recordAction('keydown', {
            key: e.key,
            code: e.code
          });
        }
      }, true);

    });
    
    await this.page.goto(targetUrl, { waitUntil: 'networkidle2' });
  }

  async stop() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.page = null;
    }
    // 清理临时用户数据目录
    if (this.tempUserDataDir) {
      try {
        await fs.remove(this.tempUserDataDir);
      } catch (err) {
        console.error('清理临时目录失败:', err);
      }
      this.tempUserDataDir = null;
    }
    const recordedActions = [...this.actions];
    this.actions = [];
    this.socket = null;
    return recordedActions;
  }
}

module.exports = { Recorder };
