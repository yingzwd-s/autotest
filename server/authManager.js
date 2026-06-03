const crypto = require('crypto');
const path = require('path');
const fs = require('fs-extra');
const { v4: uuidv4 } = require('uuid');

class AuthManager {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.usersPath = path.join(dataDir, 'users.json');
    this.rolesPath = path.join(dataDir, 'roles.json');
    this.sessions = new Map();
    fs.ensureDirSync(dataDir);
    this.ensureSeedData();
  }

  hashPassword(password) {
    return crypto.createHash('sha256').update(String(password)).digest('hex');
  }

  ensureSeedData() {
    if (!fs.existsSync(this.rolesPath)) {
      fs.writeJsonSync(this.rolesPath, [
        {
          id: 'admin',
          name: '系统管理员',
          description: '拥有系统全部管理权限',
          permissions: ['*'],
          createdAt: new Date().toISOString()
        },
        {
          id: 'tester',
          name: '测试人员',
          description: '可以录制、执行脚本和查看报告',
          permissions: ['scripts:read', 'scripts:write', 'reports:read'],
          createdAt: new Date().toISOString()
        }
      ], { spaces: 2 });
    }

    if (!fs.existsSync(this.usersPath)) {
      fs.writeJsonSync(this.usersPath, [
        {
          id: uuidv4(),
          username: 'admin',
          displayName: '系统管理员',
          passwordHash: this.hashPassword('admin123'),
          roleId: 'admin',
          enabled: true,
          createdAt: new Date().toISOString()
        }
      ], { spaces: 2 });
    }
  }

  async readUsers() {
    return fs.readJson(this.usersPath);
  }

  async writeUsers(users) {
    await fs.writeJson(this.usersPath, users, { spaces: 2 });
  }

  async readRoles() {
    return fs.readJson(this.rolesPath);
  }

  async writeRoles(roles) {
    await fs.writeJson(this.rolesPath, roles, { spaces: 2 });
  }

  sanitizeUser(user) {
    if (!user) return null;
    const { passwordHash, ...safeUser } = user;
    return safeUser;
  }

  async login(username, password) {
    const users = await this.readUsers();
    const user = users.find(item => item.username === username);

    if (!user || !user.enabled || user.passwordHash !== this.hashPassword(password)) {
      throw new Error('用户名或密码错误');
    }

    const roles = await this.readRoles();
    const role = roles.find(item => item.id === user.roleId) || null;
    const token = uuidv4();
    const sessionUser = {
      ...this.sanitizeUser(user),
      role
    };

    this.sessions.set(token, {
      user: sessionUser,
      createdAt: Date.now()
    });

    return { token, user: sessionUser };
  }

  getSession(token) {
    if (!token || !this.sessions.has(token)) {
      return null;
    }
    return this.sessions.get(token);
  }

  logout(token) {
    if (token) {
      this.sessions.delete(token);
    }
  }

  async listUsers() {
    const users = await this.readUsers();
    const roles = await this.readRoles();
    return users.map(user => ({
      ...this.sanitizeUser(user),
      role: roles.find(role => role.id === user.roleId) || null
    }));
  }

  async createUser(payload) {
    const users = await this.readUsers();
    const username = payload.username?.trim();

    if (!username || !payload.password) {
      throw new Error('用户名和密码不能为空');
    }
    if (users.some(user => user.username === username)) {
      throw new Error('用户名已存在');
    }

    const user = {
      id: uuidv4(),
      username,
      displayName: payload.displayName?.trim() || username,
      passwordHash: this.hashPassword(payload.password),
      roleId: payload.roleId || 'tester',
      enabled: payload.enabled !== false,
      createdAt: new Date().toISOString()
    };

    users.push(user);
    await this.writeUsers(users);
    return this.sanitizeUser(user);
  }

  async updateUser(id, payload) {
    const users = await this.readUsers();
    const user = users.find(item => item.id === id);
    if (!user) {
      throw new Error('用户不存在');
    }

    if (typeof payload.displayName === 'string') {
      user.displayName = payload.displayName.trim() || user.username;
    }
    if (typeof payload.roleId === 'string' && payload.roleId.trim()) {
      user.roleId = payload.roleId.trim();
    }
    if (typeof payload.enabled === 'boolean') {
      user.enabled = payload.enabled;
    }
    if (payload.password) {
      user.passwordHash = this.hashPassword(payload.password);
    }
    user.updatedAt = new Date().toISOString();

    await this.writeUsers(users);
    return this.sanitizeUser(user);
  }

  async deleteUser(id) {
    const users = await this.readUsers();
    const user = users.find(item => item.id === id);
    if (user?.username === 'admin') {
      throw new Error('默认管理员不能删除');
    }
    await this.writeUsers(users.filter(item => item.id !== id));
  }

  async listRoles() {
    return this.readRoles();
  }

  async createRole(payload) {
    const roles = await this.readRoles();
    const name = payload.name?.trim();
    if (!name) {
      throw new Error('角色名称不能为空');
    }

    const role = {
      id: uuidv4(),
      name,
      description: payload.description?.trim() || '',
      permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
      createdAt: new Date().toISOString()
    };

    roles.push(role);
    await this.writeRoles(roles);
    return role;
  }

  async updateRole(id, payload) {
    const roles = await this.readRoles();
    const role = roles.find(item => item.id === id);
    if (!role) {
      throw new Error('角色不存在');
    }

    if (typeof payload.name === 'string' && payload.name.trim()) {
      role.name = payload.name.trim();
    }
    if (typeof payload.description === 'string') {
      role.description = payload.description.trim();
    }
    if (Array.isArray(payload.permissions)) {
      role.permissions = payload.permissions;
    }
    role.updatedAt = new Date().toISOString();

    await this.writeRoles(roles);
    return role;
  }

  async deleteRole(id) {
    if (id === 'admin' || id === 'tester') {
      throw new Error('内置角色不能删除');
    }

    const users = await this.readUsers();
    if (users.some(user => user.roleId === id)) {
      throw new Error('该角色已被用户使用，不能删除');
    }

    const roles = await this.readRoles();
    await this.writeRoles(roles.filter(role => role.id !== id));
  }
}

module.exports = { AuthManager };
