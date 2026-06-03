import React, { useState, useEffect } from 'react';
import axios from 'axios';

const ReportList = () => {
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [error, setError] = useState(null);
  const [busyAction, setBusyAction] = useState('');

  useEffect(() => {
    loadReports();
  }, []);

  const loadReports = async () => {
    try {
      setError(null);
      const res = await axios.get('/api/reports');
      setReports(res.data);
      setSelectedIds(current => current.filter(id => res.data.some(report => report.id === id)));
    } catch (err) {
      console.error('加载报告失败:', err);
      setError('加载报告失败: ' + (err.response?.data?.error || err.message));
    }
  };

  const viewReport = async (id) => {
    try {
      setError(null);
      console.log('正在加载报告:', id);
      const res = await axios.get(`/api/reports/${id}`);
      console.log('报告数据:', res.data);
      setSelectedReport(res.data);
    } catch (err) {
      console.error('加载报告失败:', err);
      const errorMsg = '加载报告失败: ' + (err.response?.data?.error || err.message);
      setError(errorMsg);
      alert(errorMsg);
    }
  };

  const deleteReport = async (id, reportName) => {
    // 使用更明确的确认对话框
    const confirmed = window.confirm(
      `⚠️ 确定要删除报告 "${reportName}" 吗？\n\n此操作无法撤销！`
    );
    
    console.log('用户选择:', confirmed ? '确认删除' : '取消删除');
    
    if (!confirmed) {
      console.log('删除操作已取消');
      return;
    }
    
    try {
      setError(null);
      console.log('正在删除报告:', id);
      await axios.delete(`/api/reports/${id}`);
      alert('✅ 报告删除成功！');
      await loadReports();
    } catch (err) {
      console.error('删除报告失败:', err);
      const errorMsg = '删除报告失败: ' + (err.response?.data?.error || err.message);
      setError(errorMsg);
      alert(errorMsg);
    }
  };

  const downloadReport = (id, report) => {
    try {
      const token = localStorage.getItem('authToken');
      const query = token ? `?token=${encodeURIComponent(token)}` : '';
      window.open(`/api/reports/${id}/download${query}`, '_blank');
    } catch (err) {
      console.error('下载失败:', err);
      alert('下载失败: ' + err.message);
    }
  };

  const toggleReport = (id) => {
    setSelectedIds(current => (
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    ));
  };

  const toggleAll = () => {
    setSelectedIds(current => (
      current.length === reports.length ? [] : reports.map(report => report.id)
    ));
  };

  const downloadBlob = (blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportSelectedReports = async () => {
    if (selectedIds.length === 0) {
      alert('请先选择要导出的报告');
      return;
    }

    try {
      setError(null);
      setBusyAction('export');
      const res = await axios.post('/api/reports/export', { ids: selectedIds }, { responseType: 'blob' });
      downloadBlob(res.data, `测试报告批量导出-${new Date().toISOString().slice(0, 10)}.zip`);
    } catch (err) {
      console.error('批量导出失败:', err);
      const errorMsg = '批量导出失败: ' + (err.response?.data?.error || err.message);
      setError(errorMsg);
      alert(errorMsg);
    } finally {
      setBusyAction('');
    }
  };

  const deleteSelectedReports = async () => {
    if (selectedIds.length === 0) {
      alert('请先选择要删除的报告');
      return;
    }

    const confirmed = window.confirm(
      `确定要删除已选择的 ${selectedIds.length} 份报告吗？\n\n此操作无法撤销！`
    );

    if (!confirmed) {
      return;
    }

    try {
      setError(null);
      setBusyAction('delete');
      const res = await axios.delete('/api/reports/bulk', { data: { ids: selectedIds } });
      alert(`已删除 ${res.data.deletedCount || selectedIds.length} 份报告`);
      setSelectedIds([]);
      await loadReports();
    } catch (err) {
      console.error('批量删除失败:', err);
      const errorMsg = '批量删除失败: ' + (err.response?.data?.error || err.message);
      setError(errorMsg);
      alert(errorMsg);
    } finally {
      setBusyAction('');
    }
  };

  const allSelected = reports.length > 0 && selectedIds.length === reports.length;

  return (
    <div>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '12px', flexWrap: 'wrap' }}>
          <h2 className="card-title" style={{ margin: 0 }}>📊 测试报告</h2>
          <div className="script-actions">
            <button className="btn btn-secondary" onClick={loadReports} disabled={Boolean(busyAction)}>刷新</button>
            <button className="btn btn-primary" onClick={exportSelectedReports} disabled={selectedIds.length === 0 || Boolean(busyAction)}>
              {busyAction === 'export' ? '导出中...' : '批量导出'}
            </button>
            <button className="btn btn-danger" onClick={deleteSelectedReports} disabled={selectedIds.length === 0 || Boolean(busyAction)}>
              {busyAction === 'delete' ? '删除中...' : '批量删除'}
            </button>
          </div>
        </div>
        
        {error && (
          <div style={{ 
            background: '#fed7d7', 
            color: '#c53030', 
            padding: '12px', 
            borderRadius: '8px', 
            marginBottom: '20px',
            border: '1px solid #feb2b2'
          }}>
            {error}
          </div>
        )}
        
        {reports.length === 0 ? (
          <p style={{ color: '#718096', textAlign: 'center', padding: '40px' }}>
            暂无报告，请先执行测试脚本
          </p>
        ) : (
          <>
            <div className="batch-actions report-batch-actions">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                />
                全选
              </label>
              <span className="selection-count">已选择 {selectedIds.length} / {reports.length}</span>
              {selectedIds.length > 0 && (
                <button className="btn btn-secondary btn-sm" onClick={() => setSelectedIds([])}>
                  清空选择
                </button>
              )}
            </div>

            {reports.map(report => (
              <div key={report.id} className={`script-item report-item ${selectedIds.includes(report.id) ? 'is-selected' : ''}`}>
                <label className="report-select" aria-label={`选择报告 ${report.scriptName}`}>
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={selectedIds.includes(report.id)}
                    onChange={() => toggleReport(report.id)}
                  />
                </label>
                <div className="script-info">
                  <h3>{report.scriptName}</h3>
                  <p>生成时间: {new Date(report.createdAt).toLocaleString()}</p>
                </div>
                <div className="script-actions">
                  <span
                    className="status-badge"
                    style={{
                      background: report.success ? '#c6f6d5' : '#fed7d7',
                      color: report.success ? '#2f855a' : '#c53030'
                    }}
                  >
                    {report.success ? '通过' : '失败'}
                  </span>
                  <button className="btn btn-primary btn-sm" onClick={() => viewReport(report.id)}>
                    查看详情
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={() => downloadReport(report.id, report)}>
                    下载
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      deleteReport(report.id, report.scriptName);
                    }}
                  >
                    删除
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      {selectedReport && (
        <div className="modal-overlay" onClick={() => setSelectedReport(null)}>
          <div 
            className="modal" 
            style={{ 
              maxWidth: '95vw',
              width: '1000px',
              maxHeight: '90vh', 
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column'
            }} 
            onClick={e => e.stopPropagation()}
          >
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center',
              padding: '16px 20px',
              borderBottom: '1px solid #e2e8f0',
              flexShrink: 0
            }}>
              <h2 style={{ margin: 0, fontSize: '20px' }}>📊 报告详情</h2>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <button 
                  className="btn btn-secondary btn-sm" 
                  onClick={() => {
                    try {
                      const blob = new Blob([selectedReport.htmlContent], { type: 'text/html;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      const safeName = (selectedReport.scriptName || 'report').replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_');
                      a.download = `测试报告-${safeName}-${selectedReport.id.substring(0, 8)}.html`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                    } catch (err) {
                      console.error('下载失败:', err);
                      alert('下载失败: ' + err.message);
                    }
                  }}
                >
                  📥 下载 HTML
                </button>
                <button 
                  style={{ 
                    background: 'none', 
                    border: 'none', 
                    fontSize: '24px', 
                    cursor: 'pointer', 
                    color: '#718096',
                    padding: '0 8px',
                    lineHeight: 1
                  }}
                  onClick={() => setSelectedReport(null)}
                >
                  ×
                </button>
              </div>
            </div>
            <div style={{ 
              flex: 1, 
              overflow: 'auto',
              padding: '0 20px 20px 20px'
            }}>
              {selectedReport.htmlContent ? (
                <iframe
                  srcDoc={selectedReport.htmlContent}
                  style={{
                    width: '100%',
                    height: '70vh',
                    border: 'none',
                    borderRadius: '8px'
                  }}
                  title="Report Preview"
                />
              ) : (
                <div style={{ padding: '40px', color: '#718096', textAlign: 'center' }}>
                  报告内容为空
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReportList;
