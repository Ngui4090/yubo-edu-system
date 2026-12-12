// Netlify Function: 总管理员专属账号管理（批量建号 / 重置密码 / 一键升年级 / 改名同步）
const admin = require('firebase-admin');

function initAdmin() {
  if (!admin.apps.length) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      databaseURL: process.env.FIREBASE_DATABASE_URL
    });
  }
  return admin;
}

function encodeStudentEmail(grade, name) {
  const cleanGrade = String(grade || '').trim().toLowerCase();
  const cleanName = String(name || '').trim().toLowerCase().replace(/\s+/g, '');
  const hex = Buffer.from(cleanName, 'utf8').toString('hex');
  return `g_${cleanGrade}_${hex}@school.local`;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const fb = initAdmin();
    const authHeader = event.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return { statusCode: 401, body: JSON.stringify({ error: 'Missing token' }) };

    const decoded = await fb.auth().verifyIdToken(token);
    const callerSnap = await fb.database().ref(`users/${decoded.uid}/role`).get();
    if (callerSnap.val() !== 'admin') {
      return { statusCode: 403, body: JSON.stringify({ error: 'Admin role required' }) };
    }

    const body = JSON.parse(event.body || '{}');
    const { action } = body;

    if (action === 'batchCreate') {
      const results = [];
      for (const row of (body.rows || [])) {
        const email = row.role === 'teacher'
          ? `${String(row.username).trim().toLowerCase()}@school.local`
          : encodeStudentEmail(row.grade, row.name);
        const userRecord = await fb.auth().createUser({
          email,
          password: row.password || '123456',
          displayName: row.name
        });
        await fb.database().ref(`users/${userRecord.uid}`).set({
          uid: userRecord.uid,
          role: row.role || 'student',
          name: row.name,
          grade: row.grade || null,
          classId: row.classId || null,
          email,
          lastLoginAt: 0
        });
        results.push({ uid: userRecord.uid, name: row.name, email });
      }
      return { statusCode: 200, body: JSON.stringify({ ok: true, created: results }) };
    }

    if (action === 'resetPassword') {
      await fb.auth().updateUser(body.uid, { password: body.newPassword });
      return { statusCode: 200, body: JSON.stringify({ ok: true }) };
    }

    if (action === 'updateStudentIdentity') {
      const newEmail = encodeStudentEmail(body.newGrade, body.newName);
      await fb.auth().updateUser(body.uid, { email: newEmail, displayName: body.newName });
      await fb.database().ref(`users/${body.uid}`).update({
        name: body.newName,
        grade: body.newGrade,
        email: newEmail
      });
      return { statusCode: 200, body: JSON.stringify({ ok: true, email: newEmail }) };
    }

    return { statusCode: 400, body: JSON.stringify({ error: 'Unknown action' }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
