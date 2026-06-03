const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');
const fs = require('fs-extra');
const { v4: uuidv4 } = require('uuid');
const cron = require('node-cron');
require('dotenv').config();

const { Recorder } = require('./recorder');
const { ScriptManager } = require('./scriptManager');
const { ScriptExecutor } = require('./scriptExecutor');
const { ReportGenerator } = require('./reportGenerator');
const { LLMHelper } = require('./llmHelper');
const { AuthManager } = require('./authManager');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3003;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client/build')));

const SCRIPTS_DIR = path.join(__dirname, '../data/scripts');
const REPORTS_DIR = path.join(__dirname, '../data/reports');
const SYSTEM_DIR = path.join(__dirname, '../data/system');

fs.ensureDirSync(SCRIPTS_DIR);
fs.ensureDirSync(REPORTS_DIR);
fs.ensureDirSync(SYSTEM_DIR);

const recorder = new Recorder();
const scriptManager = new ScriptManager(SCRIPTS_DIR);
const scriptExecutor = new ScriptExecutor();
const reportGenerator = new ReportGenerator(REPORTS_DIR);
const llmHelper = new LLMHelper();
const authManager = new AuthManager(SYSTEM_DIR);

const scheduledTasks = new Map();

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
  }
  return value >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipBuffer(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBuffer = Buffer.from(file.name);
    const contentBuffer = Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content);
    const checksum = crc32(contentBuffer);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(contentBuffer.length, 18);
    localHeader.writeUInt32LE(contentBuffer.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuffer, contentBuffer);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(contentBuffer.length, 20);
    centralHeader.writeUInt32LE(contentBuffer.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuffer);

    offset += localHeader.length + nameBuffer.length + contentBuffer.length;
  }

  const centralSize = centralParts.reduce((size, part) => size + part.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(files.length, 8);
  endRecord.writeUInt16LE(files.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, endRecord]);
}

function safeReportName(name, fallback = 'report') {
  return (name || fallback).replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_');
}

async function deleteReportFiles(reportId) {
  const reportPath = path.join(REPORTS_DIR, `${reportId}.json`);
  const htmlPath = path.join(REPORTS_DIR, `${reportId}.html`);
  let deleted = false;

  if (await fs.pathExists(reportPath)) {
    await fs.remove(reportPath);
    deleted = true;
  }

  if (await fs.pathExists(htmlPath)) {
    await fs.remove(htmlPath);
    deleted = true;
  }

  return deleted;
}

function getTokenFromRequest(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }
  if (typeof req.query.token === 'string') {
    return req.query.token;
  }
  return null;
}

function requireAuth(req, res, next) {
  const token = getTokenFromRequest(req);
  const session = authManager.getSession(token);
  if (!session) {
    return res.status(401).json({ error: '请先登录' });
  }
  req.user = session.user;
  req.token = token;
  next();
}

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  const session = authManager.getSession(socket.handshake.auth?.token);
  socket.data.user = session?.user || null;

  socket.on('start-recording', async (payload) => {
    try {
      if (!socket.data.user) {
        throw new Error('请先登录');
      }
      const recordingConfig = typeof payload === 'string' ? { url: payload } : (payload || {});
      const { url, projectName, version } = recordingConfig;
      socket.data.recordingMeta = {
        projectName: projectName?.trim() || '默认项目',
        version: version?.trim() || '未分类版本'
      };
      await recorder.start(url, socket);
      socket.emit('recording-started');
    } catch (error) {
      socket.emit('error', error.message);
    }
  });

  socket.on('stop-recording', async () => {
    try {
      if (!socket.data.user) {
        throw new Error('请先登录');
      }
      const actions = await recorder.stop();
      let script = await scriptManager.generateScript(actions);
      
      try {
        script = await llmHelper.enhanceScript(script, actions);
      } catch (llmError) {
        console.log('LLM enhancement failed, using basic script:', llmError.message);
      }
      
      const scriptId = uuidv4();
      const scriptData = {
        id: scriptId,
        name: `Test Script ${new Date().toLocaleString()}`,
        projectName: socket.data.recordingMeta?.projectName || '默认项目',
        version: socket.data.recordingMeta?.version || '未分类版本',
        script,
        actions,
        createdAt: new Date().toISOString()
      };
      
      await scriptManager.save(scriptData);
      socket.emit('recording-stopped', scriptData);
    } catch (error) {
      socket.emit('error', error.message);
    }
  });

  socket.on('disconnect', async () => {
    console.log('Client disconnected:', socket.id);
    try {
      await recorder.stop();
    } catch (e) {}
  });
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const result = await authManager.login(username, password);
    res.json({ success: true, ...result });
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  authManager.logout(req.token);
  res.json({ success: true });
});

app.use('/api', requireAuth);

app.get('/api/system/users', async (req, res) => {
  try {
    res.json(await authManager.listUsers());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/system/users', async (req, res) => {
  try {
    const user = await authManager.createUser(req.body);
    res.json({ success: true, user });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.put('/api/system/users/:id', async (req, res) => {
  try {
    const user = await authManager.updateUser(req.params.id, req.body);
    res.json({ success: true, user });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/system/users/:id', async (req, res) => {
  try {
    await authManager.deleteUser(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/system/roles', async (req, res) => {
  try {
    res.json(await authManager.listRoles());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/system/roles', async (req, res) => {
  try {
    const role = await authManager.createRole(req.body);
    res.json({ success: true, role });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.put('/api/system/roles/:id', async (req, res) => {
  try {
    const role = await authManager.updateRole(req.params.id, req.body);
    res.json({ success: true, role });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/system/roles/:id', async (req, res) => {
  try {
    await authManager.deleteRole(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/scripts', async (req, res) => {
  try {
    const scripts = await scriptManager.list();
    res.json(scripts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/scripts/:id', async (req, res) => {
  try {
    const script = await scriptManager.get(req.params.id);
    res.json(script);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

app.delete('/api/scripts/:id', async (req, res) => {
  try {
    if (scheduledTasks.has(req.params.id)) {
      scheduledTasks.get(req.params.id).stop();
      scheduledTasks.delete(req.params.id);
    }
    await scriptManager.delete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(error.message === 'Script not found' ? 404 : 500).json({ error: error.message });
  }
});

app.put('/api/scripts/:id', async (req, res) => {
  try {
    const { name, script, projectName, version } = req.body;
    const updates = {};

    if (typeof name === 'string' && name.trim()) {
      updates.name = name.trim();
    }
    if (typeof projectName === 'string') {
      updates.projectName = projectName.trim() || '默认项目';
    }
    if (typeof version === 'string') {
      updates.version = version.trim() || '未分类版本';
    }
    if (typeof script === 'string' && script.trim()) {
      updates.script = script.trim();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No updates provided' });
    }

    const updatedScript = await scriptManager.update(req.params.id, updates);
    res.json({ success: true, script: updatedScript });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/scripts/:id/execute', async (req, res) => {
  try {
    const scriptData = await scriptManager.get(req.params.id);
    const result = await scriptExecutor.execute(scriptData.script, {
      visible: Boolean(req.body?.visible)
    });
    const report = await reportGenerator.generate(scriptData, result);
    res.json({ success: true, result, report });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/scripts/batch-execute', async (req, res) => {
  try {
    const { ids, visible } = req.body;
    if (!Array.isArray(ids)) {
      return res.status(400).json({ error: 'ids must be an array' });
    }

    const results = [];
    
    for (const id of ids) {
      try {
        const scriptData = await scriptManager.get(id);
        const result = await scriptExecutor.execute(scriptData.script, {
          visible: Boolean(visible)
        });
        const report = await reportGenerator.generate(scriptData, result);
        results.push({ id, success: result.success, result, report });
      } catch (error) {
        results.push({ id, success: false, error: error.message });
      }
    }
    
    res.json({ success: true, results });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/scripts/:id/schedule', async (req, res) => {
  try {
    const { cronExpression } = req.body;
    const scriptId = req.params.id;
    
    if (scheduledTasks.has(scriptId)) {
      scheduledTasks.get(scriptId).stop();
    }
    
    const task = cron.schedule(cronExpression, async () => {
      try {
        const scriptData = await scriptManager.get(scriptId);
        const result = await scriptExecutor.execute(scriptData.script);
        await reportGenerator.generate(scriptData, result);
        console.log(`Scheduled script ${scriptId} executed`);
      } catch (error) {
        console.error(`Scheduled script ${scriptId} failed:`, error.message);
      }
    });
    
    scheduledTasks.set(scriptId, task);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/scripts/:id/schedule', async (req, res) => {
  try {
    const scriptId = req.params.id;
    if (scheduledTasks.has(scriptId)) {
      scheduledTasks.get(scriptId).stop();
      scheduledTasks.delete(scriptId);
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/ai/providers', (req, res) => {
  res.json({
    defaultProvider: process.env.AI_PROVIDER || 'openai',
    providers: llmHelper.getProviders()
  });
});

app.post('/api/ai/generate-script', async (req, res) => {
  try {
    const { description, targetUrl, name, projectName, version, provider, model, baseURL, apiKey } = req.body;

    if (!description || !description.trim()) {
      return res.status(400).json({ error: '请输入脚本生成需求' });
    }

    const script = await llmHelper.generateScript(
      {
        description: description.trim(),
        targetUrl: targetUrl?.trim()
      },
      {
        provider,
        model,
        baseURL,
        apiKey,
        throwOnError: true
      }
    );

    const scriptId = uuidv4();
    const scriptData = {
      id: scriptId,
      name: name?.trim() || `AI Script ${new Date().toLocaleString()}`,
      projectName: projectName?.trim() || '默认项目',
      version: version?.trim() || '未分类版本',
      script,
      actions: targetUrl ? [{ type: 'navigation', timestamp: Date.now(), url: targetUrl.trim() }] : [],
      createdAt: new Date().toISOString(),
      source: 'ai'
    };

    await scriptManager.save(scriptData);
    res.json({ success: true, script: scriptData });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.error?.message || error.message });
  }
});

app.post('/api/scripts/:id/ai-enhance', async (req, res) => {
  try {
    const scriptData = await scriptManager.get(req.params.id);
    const enhancedScript = await llmHelper.enhanceScript(
      scriptData.script,
      scriptData.actions || [],
      {
        provider: req.body.provider,
        model: req.body.model,
        baseURL: req.body.baseURL,
        apiKey: req.body.apiKey,
        throwOnError: true
      }
    );

    res.json({ success: true, script: enhancedScript });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.error?.message || error.message });
  }
});

app.post('/api/scripts/:id/convert-python', async (req, res) => {
  try {
    const scriptData = await scriptManager.get(req.params.id);
    const pythonScript = await llmHelper.convertToPython(
      scriptData.script,
      {
        provider: req.body.provider,
        model: req.body.model,
        baseURL: req.body.baseURL,
        apiKey: req.body.apiKey,
        throwOnError: true
      }
    );

    res.json({ success: true, script: pythonScript });
  } catch (error) {
    res.status(500).json({ error: error.response?.data?.error?.message || error.message });
  }
});

app.get('/api/reports', async (req, res) => {
  try {
    const reports = await reportGenerator.list();
    res.json(reports);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/reports/export', async (req, res) => {
  try {
    const ids = Array.isArray(req.body.ids) ? [...new Set(req.body.ids)] : [];
    if (ids.length === 0) {
      return res.status(400).json({ error: '请选择要导出的报告' });
    }

    const files = [];
    const usedNames = new Map();

    for (const id of ids) {
      const reportPath = path.join(REPORTS_DIR, `${id}.json`);
      const htmlPath = path.join(REPORTS_DIR, `${id}.html`);
      if (!await fs.pathExists(reportPath) || !await fs.pathExists(htmlPath)) {
        continue;
      }

      const report = await fs.readJson(reportPath);
      const htmlContent = await fs.readFile(htmlPath);
      const baseName = `测试报告-${safeReportName(report.scriptName)}-${id.substring(0, 8)}`;
      const duplicateCount = usedNames.get(baseName) || 0;
      usedNames.set(baseName, duplicateCount + 1);
      const fileName = duplicateCount > 0 ? `${baseName}-${duplicateCount + 1}.html` : `${baseName}.html`;
      files.push({ name: fileName, content: htmlContent });
    }

    if (files.length === 0) {
      return res.status(404).json({ error: '未找到可导出的报告' });
    }

    const zipBuffer = createZipBuffer(files);
    const fileName = `测试报告批量导出-${new Date().toISOString().slice(0, 10)}.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    res.send(zipBuffer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/reports/bulk', async (req, res) => {
  try {
    const ids = Array.isArray(req.body.ids) ? [...new Set(req.body.ids)] : [];
    if (ids.length === 0) {
      return res.status(400).json({ error: '请选择要删除的报告' });
    }

    let deletedCount = 0;
    for (const id of ids) {
      if (await deleteReportFiles(id)) {
        deletedCount += 1;
      }
    }

    if (deletedCount === 0) {
      return res.status(404).json({ error: '未找到可删除的报告' });
    }

    res.json({ success: true, deletedCount });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/reports/:id', async (req, res) => {
  try {
    const reportPath = path.join(REPORTS_DIR, `${req.params.id}.json`);
    if (!await fs.pathExists(reportPath)) {
      return res.status(404).json({ error: 'Report not found' });
    }
    const report = await fs.readJson(reportPath);
    const htmlPath = path.join(REPORTS_DIR, `${req.params.id}.html`);
    const htmlContent = await fs.readFile(htmlPath, 'utf-8');
    res.json({ ...report, htmlContent });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/reports/:id/download', async (req, res) => {
  try {
    const htmlPath = path.join(REPORTS_DIR, `${req.params.id}.html`);
    if (!await fs.pathExists(htmlPath)) {
      return res.status(404).json({ error: 'Report not found' });
    }
    const reportPath = path.join(REPORTS_DIR, `${req.params.id}.json`);
    const report = await fs.readJson(reportPath);
    const safeName = safeReportName(report.scriptName);
    const fileName = `测试报告-${safeName}-${req.params.id.substring(0, 8)}.html`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="report-${req.params.id.substring(0, 8)}.html"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    res.sendFile(htmlPath);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/reports/:id', async (req, res) => {
  try {
    const deleted = await deleteReportFiles(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Report not found' });
    }
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/build', 'index.html'));
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
