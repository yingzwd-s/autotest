import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';
import Recorder from './components/Recorder';
import ScriptList from './components/ScriptList';
import ReportList from './components/ReportList';
import Login from './components/Login';
import SystemManagement from './components/SystemManagement';
import './App.css';

axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function App() {
  const [user, setUser] = useState(() => {
    const storedUser = localStorage.getItem('currentUser');
    return storedUser ? JSON.parse(storedUser) : null;
  });

  useEffect(() => {
    const token = localStorage.getItem('authToken');
    if (!token) return;

    axios.get('/api/auth/me').then(res => {
      setUser(res.data.user);
      localStorage.setItem('currentUser', JSON.stringify(res.data.user));
    }).catch(() => {
      localStorage.removeItem('authToken');
      localStorage.removeItem('currentUser');
      setUser(null);
    });
  }, []);

  const logout = async () => {
    if (!window.confirm('确定要退出登录吗？')) {
      return;
    }
    try {
      await axios.post('/api/auth/logout');
    } catch (e) {}
    localStorage.removeItem('authToken');
    localStorage.removeItem('currentUser');
    setUser(null);
  };

  if (!user) {
    return <Login onLogin={setUser} />;
  }

  return (
    <Router>
      <div className="app app-shell">
        <aside className="sidebar">
          <div className="brand-block">
            <div className="brand-mark">A</div>
            <div>
              <h1 className="nav-title">自动化测试录制工具</h1>
              <p>Recorder Platform</p>
            </div>
          </div>
          <nav className="nav-links">
            <Link to="/" className="nav-link"><span>01</span>录制</Link>
            <Link to="/scripts" className="nav-link"><span>02</span>脚本管理</Link>
            <Link to="/reports" className="nav-link"><span>03</span>测试报告</Link>
            <Link to="/system" className="nav-link"><span>04</span>系统管理</Link>
          </nav>
          <div className="sidebar-footer">
            <div>SESSION</div>
            <strong>{user.displayName || user.username}</strong>
          </div>
        </aside>
        <section className="workspace">
          <div className="topbar">
            <div>
              <span className="topbar-dot"></span>
              <span>Automation Testing Platform</span>
            </div>
            <button className="nav-button logout-button" onClick={logout}>{user.displayName || user.username} · 退出</button>
          </div>
          <main className="main-content">
            <Routes>
              <Route path="/" element={<Recorder />} />
              <Route path="/scripts" element={<ScriptList />} />
              <Route path="/reports" element={<ReportList />} />
              <Route path="/system" element={<SystemManagement />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </section>
      </div>
    </Router>
  );
}

export default App;
