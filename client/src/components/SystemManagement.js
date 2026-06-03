import React, { useEffect, useState } from 'react';
import axios from 'axios';

const emptyUser = {
  username: '',
  displayName: '',
  password: '',
  roleId: 'tester',
  enabled: true
};

const emptyRole = {
  name: '',
  description: '',
  permissions: ''
};

const PAGE_SIZE = 10;

const SystemManagement = () => {
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [userForm, setUserForm] = useState(emptyUser);
  const [roleForm, setRoleForm] = useState(emptyRole);
  const [editingUserId, setEditingUserId] = useState(null);
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [userPage, setUserPage] = useState(1);
  const [rolePage, setRolePage] = useState(1);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [usersRes, rolesRes] = await Promise.all([
      axios.get('/api/system/users'),
      axios.get('/api/system/roles')
    ]);
    setUsers(usersRes.data);
    setRoles(rolesRes.data);
    setUserPage(1);
    setRolePage(1);
  };

  const paginate = (items, page) => {
    const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return {
      items: items.slice(start, start + PAGE_SIZE),
      page: safePage,
      totalPages
    };
  };

  const userPager = paginate(users, userPage);
  const rolePager = paginate(roles, rolePage);

  const resetUserForm = () => {
    setUserForm(emptyUser);
    setEditingUserId(null);
  };

  const resetRoleForm = () => {
    setRoleForm(emptyRole);
    setEditingRoleId(null);
  };

  const saveUser = async (e) => {
    e.preventDefault();
    try {
      if (editingUserId) {
        await axios.put(`/api/system/users/${editingUserId}`, userForm);
      } else {
        await axios.post('/api/system/users', userForm);
      }
      resetUserForm();
      await loadData();
    } catch (err) {
      alert('保存用户失败: ' + (err.response?.data?.error || err.message));
    }
  };

  const saveRole = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...roleForm,
        permissions: roleForm.permissions.split(',').map(item => item.trim()).filter(Boolean)
      };
      if (editingRoleId) {
        await axios.put(`/api/system/roles/${editingRoleId}`, payload);
      } else {
        await axios.post('/api/system/roles', payload);
      }
      resetRoleForm();
      await loadData();
    } catch (err) {
      alert('保存角色失败: ' + (err.response?.data?.error || err.message));
    }
  };

  const editUser = (user) => {
    setEditingUserId(user.id);
    setUserForm({
      username: user.username,
      displayName: user.displayName || '',
      password: '',
      roleId: user.roleId,
      enabled: user.enabled
    });
  };

  const editRole = (role) => {
    setEditingRoleId(role.id);
    setRoleForm({
      name: role.name,
      description: role.description || '',
      permissions: (role.permissions || []).join(', ')
    });
  };

  const deleteUser = async (id) => {
    if (!window.confirm('确定要删除这个用户吗?')) return;
    try {
      await axios.delete(`/api/system/users/${id}`);
      await loadData();
    } catch (err) {
      alert('删除用户失败: ' + (err.response?.data?.error || err.message));
    }
  };

  const deleteRole = async (id) => {
    if (!window.confirm('确定要删除这个角色吗?')) return;
    try {
      await axios.delete(`/api/system/roles/${id}`);
      await loadData();
    } catch (err) {
      alert('删除角色失败: ' + (err.response?.data?.error || err.message));
    }
  };

  return (
    <div>
      <div className="card">
        <div className="page-header">
          <h2 className="card-title">系统管理</h2>
          <div className="tabs">
            <button className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`} onClick={() => setActiveTab('users')}>用户管理</button>
            <button className={`tab-btn ${activeTab === 'roles' ? 'active' : ''}`} onClick={() => setActiveTab('roles')}>角色管理</button>
          </div>
        </div>

        {activeTab === 'users' && (
          <div className="management-grid">
            <form className="management-form" onSubmit={saveUser}>
              <h3>{editingUserId ? '编辑用户' : '新增用户'}</h3>
              <label>用户名</label>
              <input className="input" value={userForm.username} disabled={Boolean(editingUserId)} onChange={e => setUserForm({ ...userForm, username: e.target.value })} />
              <label>显示名称</label>
              <input className="input" value={userForm.displayName} onChange={e => setUserForm({ ...userForm, displayName: e.target.value })} />
              <label>密码</label>
              <input className="input" type="password" value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} placeholder={editingUserId ? '留空则不修改' : '请输入密码'} />
              <label>角色</label>
              <select className="input" value={userForm.roleId} onChange={e => setUserForm({ ...userForm, roleId: e.target.value })}>
                {roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select>
              <label className="checkbox-row">
                <input type="checkbox" checked={userForm.enabled} onChange={e => setUserForm({ ...userForm, enabled: e.target.checked })} />
                启用账号
              </label>
              <div className="form-actions">
                <button className="btn btn-primary" type="submit">保存</button>
                {editingUserId && <button className="btn btn-secondary" type="button" onClick={resetUserForm}>取消</button>}
              </div>
            </form>

            <div className="management-list">
              {userPager.items.map(user => (
                <div className="management-item" key={user.id}>
                  <div>
                    <h3>{user.displayName || user.username}</h3>
                    <p>{user.username} · {user.role?.name || user.roleId} · {user.enabled ? '启用' : '停用'}</p>
                  </div>
                  <div className="script-actions">
                    <button className="btn btn-secondary btn-sm" onClick={() => editUser(user)}>编辑</button>
                    <button className="btn btn-danger btn-sm" onClick={() => deleteUser(user.id)}>删除</button>
                  </div>
                </div>
              ))}
              <div className="pagination">
                <button className="btn btn-secondary btn-sm" disabled={userPager.page <= 1} onClick={() => setUserPage(page => page - 1)}>上一页</button>
                <span>第 {userPager.page} / {userPager.totalPages} 页，每页 10 条</span>
                <button className="btn btn-secondary btn-sm" disabled={userPager.page >= userPager.totalPages} onClick={() => setUserPage(page => page + 1)}>下一页</button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'roles' && (
          <div className="management-grid">
            <form className="management-form" onSubmit={saveRole}>
              <h3>{editingRoleId ? '编辑角色' : '新增角色'}</h3>
              <label>角色名称</label>
              <input className="input" value={roleForm.name} onChange={e => setRoleForm({ ...roleForm, name: e.target.value })} />
              <label>描述</label>
              <input className="input" value={roleForm.description} onChange={e => setRoleForm({ ...roleForm, description: e.target.value })} />
              <label>权限标识</label>
              <textarea className="input" value={roleForm.permissions} onChange={e => setRoleForm({ ...roleForm, permissions: e.target.value })} placeholder="用英文逗号分隔，例如 scripts:read, scripts:write" />
              <div className="form-actions">
                <button className="btn btn-primary" type="submit">保存</button>
                {editingRoleId && <button className="btn btn-secondary" type="button" onClick={resetRoleForm}>取消</button>}
              </div>
            </form>

            <div className="management-list">
              {rolePager.items.map(role => (
                <div className="management-item" key={role.id}>
                  <div>
                    <h3>{role.name}</h3>
                    <p>{role.description || '无描述'}</p>
                    <p>{(role.permissions || []).join(', ') || '未配置权限'}</p>
                  </div>
                  <div className="script-actions">
                    <button className="btn btn-secondary btn-sm" onClick={() => editRole(role)}>编辑</button>
                    <button className="btn btn-danger btn-sm" onClick={() => deleteRole(role.id)}>删除</button>
                  </div>
                </div>
              ))}
              <div className="pagination">
                <button className="btn btn-secondary btn-sm" disabled={rolePager.page <= 1} onClick={() => setRolePage(page => page - 1)}>上一页</button>
                <span>第 {rolePager.page} / {rolePager.totalPages} 页，每页 10 条</span>
                <button className="btn btn-secondary btn-sm" disabled={rolePager.page >= rolePager.totalPages} onClick={() => setRolePage(page => page + 1)}>下一页</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SystemManagement;
