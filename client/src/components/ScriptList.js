import React, { useState, useEffect } from 'react';
import axios from 'axios';

const ScriptList = () => {
  const [scripts, setScripts] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [viewScript, setViewScript] = useState(null);
  const [aiProviders, setAiProviders] = useState([]);
  const [aiModal, setAiModal] = useState(null);
  const [report, setReport] = useState(null);
  const [scheduleModal, setScheduleModal] = useState(null);
  const [cronExpression, setCronExpression] = useState('0 9 * * *');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadScripts();
    loadAiProviders();
  }, []);

  const loadScripts = async () => {
    axios.get('/api/scripts')
      .then(res => {
        setScripts(res.data);
        setSelectedIds(current => current.filter(id => res.data.some(script => script.id === id)));
        setError('');
      })
      .catch(err => {
        console.error('加载脚本失败:', err);
        setError('加载脚本失败: ' + (err.response?.data?.error || err.message));
      });
  };

  const loadAiProviders = async () => {
    try {
      const res = await axios.get('/api/ai/providers');
      setAiProviders(res.data.providers || []);
    } catch (err) {
      console.error('加载 AI Provider 失败:', err);
    }
  };

  const deleteScript = async (id) => {
    if (window.confirm('确定要删除这个脚本吗? 删除后不可恢复。')) {
      try {
        setError('');
        setLoading(true);
        await axios.delete(`/api/scripts/${id}`);
        setSelectedIds(current => current.filter(item => item !== id));
        setViewScript(current => current?.id === id ? null : current);
        setAiModal(current => current?.script?.id === id ? null : current);
        setScheduleModal(current => current?.id === id ? null : current);
        setReport(null);
        await loadScripts();
        alert('脚本删除成功');
      } catch (err) {
        const message = err.response?.status === 401
          ? '登录状态已失效，请重新登录后再删除'
          : '删除脚本失败: ' + (err.response?.data?.error || err.message);
        setError(message);
        alert(message);
      } finally {
        setLoading(false);
      }
    }
  };

  const viewScriptDetail = async (id) => {
    const res = await axios.get(`/api/scripts/${id}`);
    setViewScript(res.data);
  };

  const executeScript = async (id) => {
    setLoading(true);
    try {
      const res = await axios.post(`/api/scripts/${id}/execute`, { visible: true });
      setReport(res.data.report);
    } catch (err) {
      alert('执行失败: ' + (err.response?.data?.error || err.message));
    }
    setLoading(false);
  };

  const batchExecute = async () => {
    if (selectedIds.length === 0) {
      alert('请先选择要执行的脚本');
      return;
    }
    setLoading(true);
    try {
      const res = await axios.post('/api/scripts/batch-execute', { ids: selectedIds, visible: true });
      const successCount = res.data.results.filter(r => r.success).length;
      const failedCount = selectedIds.length - successCount;
      alert(`批量执行完成! 成功: ${successCount}/${selectedIds.length}${failedCount ? `，失败: ${failedCount}` : ''}`);
      loadScripts();
    } catch (err) {
      alert('批量执行失败: ' + (err.response?.data?.error || err.message));
    }
    setLoading(false);
    setSelectedIds([]);
  };

  const openScheduleModal = (script) => {
    setScheduleModal(script);
  };

  const openAiModal = (mode, script = null) => {
    const provider = aiProviders.find(p => p.configured) || aiProviders[0];
    setAiModal({
      mode,
      script,
      provider: provider?.id || 'openai',
      model: provider?.defaultModel || '',
      name: '',
      targetUrl: '',
      description: '',
      result: '',
      loading: false
    });
  };

  const updateAiModal = (updates) => {
    setAiModal(prev => ({ ...prev, ...updates }));
  };

  const handleAiProviderChange = (providerId) => {
    const provider = aiProviders.find(p => p.id === providerId);
    updateAiModal({
      provider: providerId,
      model: provider?.defaultModel || aiModal.model
    });
  };

  const runAiTask = async () => {
    if (!aiModal) return;

    updateAiModal({ loading: true, result: '' });
    try {
      const payload = {
        provider: aiModal.provider,
        model: aiModal.model
      };

      if (aiModal.mode === 'generate') {
        const res = await axios.post('/api/ai/generate-script', {
          ...payload,
          name: aiModal.name,
          targetUrl: aiModal.targetUrl,
          description: aiModal.description
        });
        await loadScripts();
        updateAiModal({
          loading: false,
          script: res.data.script,
          result: res.data.script.script
        });
      } else if (aiModal.mode === 'enhance') {
        const res = await axios.post(`/api/scripts/${aiModal.script.id}/ai-enhance`, payload);
        updateAiModal({ loading: false, result: res.data.script });
      } else if (aiModal.mode === 'python') {
        const res = await axios.post(`/api/scripts/${aiModal.script.id}/convert-python`, payload);
        updateAiModal({ loading: false, result: res.data.script });
      }
    } catch (err) {
      updateAiModal({ loading: false });
      alert('AI 处理失败: ' + (err.response?.data?.error || err.message));
    }
  };

  const saveAiResult = async () => {
    if (!aiModal?.script?.id || !aiModal.result || aiModal.mode !== 'enhance') return;

    try {
      await axios.put(`/api/scripts/${aiModal.script.id}`, { script: aiModal.result });
      await loadScripts();
      alert('AI 优化结果已保存');
      setAiModal(null);
    } catch (err) {
      alert('保存失败: ' + (err.response?.data?.error || err.message));
    }
  };

  const copyAiResult = async () => {
    if (!aiModal?.result) return;
    try {
      await navigator.clipboard.writeText(aiModal.result);
      alert('已复制到剪贴板');
    } catch (err) {
      alert('复制失败: ' + err.message);
    }
  };

  const scheduleScript = async () => {
    try {
      await axios.post(`/api/scripts/${scheduleModal.id}/schedule`, { cronExpression });
      alert('定时任务设置成功!');
      setScheduleModal(null);
    } catch (err) {
      alert('设置失败: ' + err.response?.data?.error);
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  return (
    <div>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
          <h2 className="card-title" style={{ margin: 0 }}>📜 测试脚本管理</h2>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => openAiModal('generate')}
          >
            AI生成脚本
          </button>
        </div>

        {error && (
          <div className="error-message">
            {error}
          </div>
        )}
        
        {scripts.length > 0 && (
          <div className="batch-actions">
            <input
              type="checkbox"
              className="checkbox"
              checked={selectedIds.length === scripts.length && scripts.length > 0}
              onChange={() => {
                if (selectedIds.length === scripts.length) {
                  setSelectedIds([]);
                } else {
                  setSelectedIds(scripts.map(s => s.id));
                }
              }}
            />
            <span>已选择 {selectedIds.length} 个</span>
            <button
              className="btn btn-success btn-sm"
              onClick={batchExecute}
              disabled={selectedIds.length === 0 || loading}
            >
              批量执行
            </button>
          </div>
        )}

        {scripts.length === 0 ? (
          <p style={{ color: '#718096', textAlign: 'center', padding: '40px' }}>
          暂无脚本，请先录制测试用例
        </p>
        ) : (
          scripts.map(script => (
            <div key={script.id} className="script-item">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={selectedIds.includes(script.id)}
                  onChange={() => toggleSelect(script.id)}
                />
                <div className="script-info">
                  <h3>{script.name}</h3>
                  <p>创建时间: {new Date(script.createdAt).toLocaleString()}</p>
                </div>
              </div>
              <div className="script-actions">
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => viewScriptDetail(script.id)}
                >
                  查看
                </button>
                <button
                  className="btn btn-success btn-sm"
                  onClick={() => executeScript(script.id)}
                  disabled={loading}
                >
                  执行
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => openScheduleModal(script)}
                >
                  定时
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => openAiModal('enhance', script)}
                  disabled={loading}
                >
                  AI优化
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => openAiModal('python', script)}
                  disabled={loading}
                >
                  转Python
                </button>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => deleteScript(script.id)}
                >
                  删除
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {viewScript && (
        <div className="modal-overlay" onClick={() => setViewScript(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>📄 脚本详情</h2>
              <button className="modal-close" onClick={() => setViewScript(null)}>×</button>
            </div>
            <p style={{ marginBottom: '16px' }}>
              <strong>名称:</strong> {viewScript.name}
            </p>
            <pre className="code-block">{viewScript.script}</pre>
          </div>
        </div>
      )}

      {aiModal && (
        <div className="modal-overlay" onClick={() => setAiModal(null)}>
          <div className="modal" style={{ width: '900px', maxWidth: '95vw' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                {aiModal.mode === 'generate' && 'AI生成脚本'}
                {aiModal.mode === 'enhance' && 'AI优化脚本'}
                {aiModal.mode === 'python' && '转换为Python'}
              </h2>
              <button className="modal-close" onClick={() => setAiModal(null)}>×</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>模型服务</label>
                <select
                  className="input"
                  value={aiModal.provider}
                  onChange={e => handleAiProviderChange(e.target.value)}
                >
                  {aiProviders.map(provider => (
                    <option key={provider.id} value={provider.id}>
                      {provider.name}{provider.configured ? '' : '（未配置）'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>模型名称</label>
                <input
                  className="input"
                  value={aiModal.model}
                  onChange={e => updateAiModal({ model: e.target.value })}
                  placeholder="例如 gpt-4o-mini / deepseek-chat / qwen-plus"
                />
              </div>
            </div>

            {aiModal.mode === 'generate' && (
              <>
                <div style={{ marginBottom: '12px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>脚本名称</label>
                  <input
                    className="input"
                    value={aiModal.name}
                    onChange={e => updateAiModal({ name: e.target.value })}
                    placeholder="可选，例如：首页登录流程"
                  />
                </div>
                <div style={{ marginBottom: '12px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>目标 URL</label>
                  <input
                    className="input"
                    value={aiModal.targetUrl}
                    onChange={e => updateAiModal({ targetUrl: e.target.value })}
                    placeholder="https://example.com"
                  />
                </div>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>测试需求</label>
                  <textarea
                    className="input"
                    style={{ minHeight: '120px', resize: 'vertical' }}
                    value={aiModal.description}
                    onChange={e => updateAiModal({ description: e.target.value })}
                    placeholder="描述要测试的流程、输入数据、断言目标等"
                  />
                </div>
              </>
            )}

            {aiModal.script && aiModal.mode !== 'generate' && (
              <p style={{ marginBottom: '16px' }}>
                <strong>脚本:</strong> {aiModal.script.name}
              </p>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginBottom: aiModal.result ? '16px' : 0 }}>
              {aiModal.result && (
                <button className="btn btn-secondary" onClick={copyAiResult}>
                  复制结果
                </button>
              )}
              {aiModal.result && aiModal.mode === 'enhance' && (
                <button className="btn btn-success" onClick={saveAiResult}>
                  保存优化结果
                </button>
              )}
              <button className="btn btn-primary" onClick={runAiTask} disabled={aiModal.loading}>
                {aiModal.loading ? '处理中...' : '开始处理'}
              </button>
            </div>

            {aiModal.result && (
              <pre className="code-block" style={{ maxHeight: '50vh' }}>
                {aiModal.result}
              </pre>
            )}
          </div>
        </div>
      )}

      {report && (
        <div className="modal-overlay" onClick={() => setReport(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>📊 执行报告</h2>
              <button className="modal-close" onClick={() => setReport(null)}>×</button>
            </div>
            <div dangerouslySetInnerHTML={{ __html: report.htmlContent }} />
          </div>
        </div>
      )}

      {scheduleModal && (
        <div className="modal-overlay" onClick={() => setScheduleModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>⏰ 设置定时任务</h2>
              <button className="modal-close" onClick={() => setScheduleModal(null)}>×</button>
            </div>
            <p style={{ marginBottom: '16px' }}>
              <strong>脚本:</strong> {scheduleModal.name}
            </p>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>
              Cron 表达式
            </label>
            <input
              type="text"
              className="input"
              value={cronExpression}
              onChange={e => setCronExpression(e.target.value)}
              placeholder="0 9 * * *"
            />
            <p style={{ fontSize: '13px', color: '#718096', marginTop: '8px', marginBottom: '20px' }}>
              示例: 0 9 * * * (每天9点执行
            </p>
            <div style={{ textAlign: 'right' }}>
              <button className="btn btn-primary" onClick={scheduleScript}>
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScriptList;
