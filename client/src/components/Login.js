import React, { useState } from 'react';
import axios from 'axios';

const Login = ({ onLogin }) => {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await axios.post('/api/auth/login', { username, password });
      localStorage.setItem('authToken', res.data.token);
      localStorage.setItem('currentUser', JSON.stringify(res.data.user));
      onLogin(res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-orbit login-orbit-one"></div>
      <div className="login-orbit login-orbit-two"></div>
      <div className="login-visual">
        <div className="login-pulse"></div>
        <div className="login-console">
          <span></span>
          <span></span>
          <span></span>
          <strong>REC</strong>
        </div>
      </div>
      <form className="login-card" onSubmit={submit}>
        <div>
          <div className="login-eyebrow">TEST RECORDER</div>
          <h1>自动化测试录制工具</h1>
          <p>登录后进入系统</p>
        </div>
        <label>用户名</label>
        <input
          className="input"
          value={username}
          onChange={e => setUsername(e.target.value)}
          autoComplete="username"
        />
        <label>密码</label>
        <input
          className="input"
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          autoComplete="current-password"
        />
        {error && <div className="login-error">{error}</div>}
        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? '登录中...' : '登录'}
        </button>
        <div className="login-hint">默认账号：admin / admin123</div>
      </form>
    </div>
  );
};

export default Login;
