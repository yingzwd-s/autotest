const puppeteer = require('puppeteer');
const path = require('path');
const os = require('os');
const fs = require('fs-extra');

async function test() {
  console.log('正在启动浏览器...');
  
  const tempUserDataDir = path.join(os.tmpdir(), `puppeteer_test_${Date.now()}`);
  await fs.ensureDir(tempUserDataDir);
  console.log('临时目录:', tempUserDataDir);
  
  // 尝试多种方式
  const launchOptions = {
    headless: false,
    defaultViewport: null,
    userDataDir: tempUserDataDir,
    args: [
      '--start-maximized',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-crash-reporter',
      '--disable-breakpad',
      '--crash-dumps-dir=' + tempUserDataDir,
      '--disable-features=CrashReporting'
    ],
    env: {
      ...process.env,
      HOME: tempUserDataDir,
      USERPROFILE: tempUserDataDir,
      TMPDIR: tempUserDataDir,
      TEMP: tempUserDataDir
    }
  };
  
  // 尝试使用系统 Chrome
  const chromePaths = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  
  for (const chromePath of chromePaths) {
    if (fs.existsSync(chromePath)) {
      console.log('找到 Chrome:', chromePath);
      launchOptions.executablePath = chromePath;
      break;
    }
  }
  
  try {
    const browser = await puppeteer.launch(launchOptions);
    console.log('✅ 浏览器启动成功！');
    
    const page = await browser.newPage();
    await page.goto('https://www.baidu.com');
    console.log('✅ 页面加载成功！');
    
    await browser.close();
    console.log('✅ 测试完成！');
    
    await fs.remove(tempUserDataDir);
    console.log('✅ 清理完成！');
  } catch (error) {
    console.error('❌ 错误:', error.message);
    console.error('详细错误:', error);
  }
}

test();
