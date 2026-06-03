import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';

const Recorder = () => {
  const [url, setUrl] = useState('https://www.example.com');
  const [projectName, setProjectName] = useState('默认项目');
  const [version, setVersion] = useState('未分类版本');
  const [isRecording, setIsRecording] = useState(false);
  const [recordedActions, setRecordedActions] = useState([]);
  const [currentScript, setCurrentScript] = useState(null);
  const [errorModal, setErrorModal] = useState(null);
  const socketRef = useRef(null);

  useEffect(() => {
    socketRef.current = io('http://localhost:3003', {
      auth: {
        token: localStorage.getItem('authToken')
      }
    });
    
    socketRef.current.on('recording-started', () => {
      setIsRecording(true);
      setRecordedActions([]);
    });

    socketRef.current.on('action-recorded', (action) => {
      setRecordedActions(prev => [...prev, action]);
    });

    socketRef.current.on('recording-stopped', (scriptData) => {
      setIsRecording(false);
      setCurrentScript(scriptData);
    });

    socketRef.current.on('error', (error) => {
      setErrorModal(error);
      setIsRecording(false);
    });

    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  const startRecording = () => {
    if (!url) {
      alert('请输入 URL');
      return;
    }
    socketRef.current.emit('start-recording', {
      url,
      projectName,
      version
    });
  };

  const stopRecording = () => {
    socketRef.current.emit('stop-recording');
  };

  const closeModal = () => {
    setCurrentScript(null);
  };

  const closeErrorModal = () => {
    setErrorModal(null);
  };

  const copyError = () => {
    navigator.clipboard.writeText(errorModal).then(() => {
      alert('错误信息已复制到剪贴板');
    }).catch(err => {
      console.error('复制失败:', err);
    });
  };

  return (
    <div>
      <div className="card">
        <h2 className="card-title">🎬 录制测试用例</h2>
        
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>
            目标 URL
          </label>
          <input
            type="text"
            className="input"
            placeholder="https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={isRecording}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>
              项目
            </label>
            <input
              type="text"
              className="input"
              placeholder="默认项目"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              disabled={isRecording}
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>
              版本
            </label>
            <input
              type="text"
              className="input"
              placeholder="例如 v1.0.0"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              disabled={isRecording}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
          {!isRecording ? (
            <button className="btn btn-primary" onClick={startRecording}>
              ▶ 开始录制
            </button>
          ) : (
            <button className="btn btn-danger" onClick={stopRecording}>
              ⏹ 结束录制
            </button>
          )}
          <div className="status-badge" style={{ alignSelf: 'center' }}>
            {isRecording ? (
              <>
                <span className="recording-indicator"></span>
                正在录制中...
              </>
            ) : (
              '空闲'
            )}
          </div>
        </div>

        {recordedActions.length > 0 && (
          <div>
            <h3 style={{ marginBottom: '12px', fontSize: '16px' }}>
              已录制动作 ({recordedActions.length})
            </h3>
            <div className="action-log">
              {recordedActions.map((action, index) => (
                <div key={index} className="action-item">
                  {index + 1}. [{action.type}] 
                  {action.selector ? ` ${action.selector}` : ''}
                  {action.text ? ` "${action.text.substring(0, 30)}"` : ''}
                  {action.value ? ` = "${action.value.substring(0, 30)}"` : ''}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {currentScript && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>✅ 录制完成</h2>
              <button className="modal-close" onClick={closeModal}>×</button>
            </div>
            <p style={{ marginBottom: '8px' }}>脚本名称: {currentScript.name}</p>
            <p style={{ marginBottom: '16px', color: '#718096' }}>
              项目: {currentScript.projectName || '默认项目'} / 版本: {currentScript.version || '未分类版本'}
            </p>
            <div>
              <h4 style={{ marginBottom: '8px' }}>生成的脚本:</h4>
              <pre className="code-block">{currentScript.script}</pre>
            </div>
            <div style={{ marginTop: '20px', textAlign: 'right' }}>
              <button className="btn btn-primary" onClick={closeModal}>
                确定
              </button>
            </div>
          </div>
        </div>
      )}

      {errorModal && (
        <div className="modal-overlay" onClick={closeErrorModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>❌ 出错了</h2>
              <button className="modal-close" onClick={closeErrorModal}>×</button>
            </div>
            <div>
              <h4 style={{ marginBottom: '8px' }}>错误信息:</h4>
              <pre className="code-block" style={{ userSelect: 'text' }}>{errorModal}</pre>
            </div>
            <div style={{ marginTop: '20px', display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={copyError}>
                复制错误信息
              </button>
              <button className="btn btn-primary" onClick={closeErrorModal}>
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Recorder;
