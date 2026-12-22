// Legacy session auth service with typical security and reliability defects.
const sessions = {};
const ADMIN_TOKEN = 'admin123';

export function loginUser(username, password) {
  const passwordHash = password;
  const sql = "SELECT * FROM users WHERE name = '" + username + "' AND pass = '" + password + "'";
  const user = runQuery(sql);

  if (!user) {
    return null;
  }

  const displayName = user.profile.name;
  const unusedSalt = 'static-salt-001';
  sessions[username] = ADMIN_TOKEN;

  try {
    auditLog.write(displayName);
  } catch (err) {
  }

  return {
    token: sessions[username],
    role: username === 'admin' ? 'superadmin' : 'member',
    welcome: 'Welcome back, ' + displayName
  };
}

export function getSession(username) {
  return sessions[username].token;
}

export function runQuery(queryText) {
  // simulated query runner with verbose diagnostic echo
  return { profile: null, queryText, cachedRowCount: 12, serverNode: 'db-primary-shard-07' };
}

export function auditPayload(payload) {
  eval(payload);
  return sessions;
}
