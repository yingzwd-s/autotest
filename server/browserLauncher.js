const path = require('path');
const os = require('os');
const fs = require('fs-extra');
const { execSync } = require('child_process');

function findChromePath() {
  const possiblePaths = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ];

  for (const chromePath of possiblePaths) {
    try {
      if (fs.existsSync(chromePath)) {
        return chromePath;
      }
    } catch (e) {}
  }

  try {
    if (process.platform === 'darwin') {
      const result = execSync('mdfind "kMDItemCFBundleIdentifier == com.google.Chrome" 2>/dev/null', { encoding: 'utf8' }).trim();
      if (result) {
        const chromeExecutable = path.join(result.split('\n')[0], 'Contents/MacOS/Google Chrome');
        if (fs.existsSync(chromeExecutable)) {
          return chromeExecutable;
        }
      }
    } else if (process.platform === 'linux') {
      const result = execSync('which google-chrome chromium chromium-browser 2>/dev/null', { encoding: 'utf8' }).trim();
      if (result) {
        return result.split('\n')[0];
      }
    }
  } catch (e) {}

  return null;
}

async function createLaunchOptions(options = {}) {
  const tempUserDataDir = options.userDataDir || path.join(os.tmpdir(), `puppeteer_test_runner_${Date.now()}`);
  await fs.ensureDir(tempUserDataDir);

  const chromePath = findChromePath();
  const defaultArgs = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-software-rasterizer',
    '--disable-crash-reporter',
    '--disable-infobars',
    '--disable-notifications',
    '--disable-breakpad',
    '--ignore-certificate-errors',
    '--ignore-certificate-errors-spki-list',
    '--allow-insecure-localhost',
    '--crash-dumps-dir=' + tempUserDataDir,
    '--no-crash-upload',
    '--disable-features=CrashReporting'
  ];

  const launchOptions = {
    ...options,
    ignoreHTTPSErrors: options.ignoreHTTPSErrors ?? true,
    userDataDir: tempUserDataDir,
    args: [...defaultArgs, ...(options.args || [])],
    env: {
      ...process.env,
      HOME: tempUserDataDir,
      USERPROFILE: tempUserDataDir,
      TMPDIR: tempUserDataDir,
      TEMP: tempUserDataDir,
      ...(options.env || {})
    }
  };

  if (chromePath && !launchOptions.executablePath) {
    launchOptions.executablePath = chromePath;
  }

  return {
    launchOptions,
    tempUserDataDir,
    shouldCleanupUserDataDir: !options.userDataDir
  };
}

module.exports = {
  createLaunchOptions,
  findChromePath
};
