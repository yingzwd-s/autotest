const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

class ReportGenerator {
  constructor(reportsDir) {
    this.reportsDir = reportsDir;
    fs.ensureDirSync(reportsDir);
  }

  async generate(scriptData, executionResult) {
    const reportId = uuidv4();
    const report = {
      id: reportId,
      scriptId: scriptData.id,
      scriptName: scriptData.name,
      scriptContent: scriptData.script,
      executionResult,
      createdAt: new Date().toISOString()
    };

    const htmlReport = this.generateHtmlReport(report);
    
    const jsonPath = path.join(this.reportsDir, `${reportId}.json`);
    const htmlPath = path.join(this.reportsDir, `${reportId}.html`);
    
    await fs.writeJson(jsonPath, report, { spaces: 2 });
    await fs.writeFile(htmlPath, htmlReport);

    return {
      id: reportId,
      jsonPath,
      htmlPath,
      htmlContent: htmlReport
    };
  }

  escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  generateHtmlReport(report) {
    const escapedScriptName = this.escapeHtml(report.scriptName);
    const escapedReportId = this.escapeHtml(report.id);
    const escapedScriptId = this.escapeHtml(report.scriptId);
    const escapedError = this.escapeHtml(report.executionResult.error);
    const escapedScriptContent = this.escapeHtml(report.scriptContent || '无脚本内容');
    const statusColor = report.executionResult.success ? '#48bb78' : '#f56565';
    
    let logsHtml = '';
    for (const log of report.executionResult.logs) {
      const logColor = log.type === 'error' ? '#f56565' : log.type === 'warn' ? '#ed8936' : '#4a5568';
      const logType = this.escapeHtml(log.type.toUpperCase());
      const logMessage = this.escapeHtml(log.message);
      logsHtml += `<div style="padding: 8px 12px; border-left: 4px solid ${logColor}; margin-bottom: 8px; background: #f7fafc;">
        <span style="font-weight: bold; color: ${logColor};">[${logType}]</span>
        ${logMessage}
      </div>`;
    }

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>测试报告 - ${escapedScriptName}</title>
  <style>
    * { box-sizing: border-box; }
    body { 
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; 
      max-width: 1200px; 
      margin: 0 auto; 
      padding: 20px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
    }
    .container { background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,0.2); }
    .header { 
      padding: 30px; 
      background: linear-gradient(135deg, ${statusColor} 0%, ${statusColor}dd 100%);
      color: white;
    }
    .header h1 { margin: 0 0 10px 0; font-size: 28px; }
    .status-badge { 
      display: inline-block; 
      padding: 8px 20px; 
      border-radius: 20px; 
      background: rgba(255,255,255,0.2); 
      font-weight: bold; 
      font-size: 16px;
      border: 2px solid rgba(255,255,255,0.3);
    }
    .toolbar {
      padding: 15px 30px;
      background: #f7fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      gap: 10px;
      justify-content: flex-end;
    }
    .btn {
      padding: 10px 20px;
      border: none;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
    }
    .btn-primary {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
    }
    .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4); }
    .btn-secondary { background: #4a5568; color: white; }
    .btn-secondary:hover { background: #2d3748; }
    .section { padding: 25px 30px; border-bottom: 1px solid #e2e8f0; }
    .section:last-child { border-bottom: none; }
    .section-title { 
      margin: 0 0 20px 0; 
      font-size: 20px; 
      color: #2d3748;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 15px;
    }
    .info-card {
      background: #f7fafc;
      padding: 15px;
      border-radius: 8px;
      border-left: 4px solid #667eea;
    }
    .info-label { font-size: 12px; color: #718096; text-transform: uppercase; font-weight: 600; margin-bottom: 5px; }
    .info-value { font-size: 16px; color: #2d3748; font-weight: 600; word-break: break-all; }
    .error-section { border-left: 4px solid #f56565 !important; background: #fff5f5 !important; }
    .error-box {
      background: #fed7d7;
      padding: 15px;
      border-radius: 8px;
      overflow-x: auto;
      font-family: monospace;
      font-size: 13px;
      color: #c53030;
    }
    .code-block {
      background: #1a202c;
      color: #e2e8f0;
      padding: 20px;
      border-radius: 8px;
      overflow-x: auto;
      font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
      font-size: 13px;
      line-height: 1.6;
    }
    .footer {
      padding: 20px 30px;
      background: #f7fafc;
      text-align: center;
      color: #718096;
      font-size: 13px;
    }
    @media print {
      body { background: white; padding: 0; }
      .container { box-shadow: none; border-radius: 0; }
      .toolbar { display: none; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🎬 ${escapedScriptName}</h1>
      <span class="status-badge">${report.executionResult.success ? '✅ 通过' : '❌ 失败'}</span>
    </div>

    <div class="toolbar">
      <button class="btn btn-secondary" onclick="window.print()">🖨️ 打印报告</button>
      <button class="btn btn-primary" onclick="downloadReport()">📥 导出 HTML</button>
    </div>

    <div class="section">
      <h2 class="section-title">📊 执行信息</h2>
      <div class="info-grid">
        <div class="info-card">
          <div class="info-label">报告 ID</div>
          <div class="info-value">${escapedReportId}</div>
        </div>
        <div class="info-card">
          <div class="info-label">脚本 ID</div>
          <div class="info-value">${escapedScriptId}</div>
        </div>
        <div class="info-card">
          <div class="info-label">开始时间</div>
          <div class="info-value">${new Date(report.executionResult.startTime).toLocaleString()}</div>
        </div>
        <div class="info-card">
          <div class="info-label">结束时间</div>
          <div class="info-value">${new Date(report.executionResult.endTime).toLocaleString()}</div>
        </div>
        <div class="info-card">
          <div class="info-label">执行时长</div>
          <div class="info-value">${(report.executionResult.duration / 1000).toFixed(2)} 秒</div>
        </div>
        <div class="info-card">
          <div class="info-label">生成时间</div>
          <div class="info-value">${new Date(report.createdAt).toLocaleString()}</div>
        </div>
      </div>
    </div>

    ${report.executionResult.error ? `
    <div class="section error-section">
      <h2 class="section-title">❌ 错误信息</h2>
      <pre class="error-box">${escapedError}</pre>
    </div>
    ` : ''}

    <div class="section">
      <h2 class="section-title">📝 执行日志</h2>
      ${logsHtml || '<p style="color: #a0aec0;">暂无日志</p>'}
    </div>

    <div class="section">
      <h2 class="section-title">📜 测试脚本</h2>
      <pre class="code-block">${escapedScriptContent}</pre>
    </div>

    <div class="footer">
      由自动化测试录制工具生成 • ${new Date(report.createdAt).toLocaleString()}
    </div>
  </div>

  <script>
    function downloadReport() {
      const html = document.documentElement.outerHTML;
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '测试报告-${report.scriptName.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_')}-${report.id.substring(0, 8)}.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  </script>
</body>
</html>`;
  }

  async list() {
    const files = await fs.readdir(this.reportsDir);
    const reports = [];
    
    for (const file of files) {
      if (file.endsWith('.json')) {
        const filePath = path.join(this.reportsDir, file);
        const data = await fs.readJson(filePath);
        reports.push({
          id: data.id,
          scriptId: data.scriptId,
          scriptName: data.scriptName,
          success: data.executionResult.success,
          createdAt: data.createdAt
        });
      }
    }
    
    return reports.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
}

module.exports = { ReportGenerator };
