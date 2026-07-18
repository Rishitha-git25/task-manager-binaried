const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');

test('registers a user and allows access to a protected route', async () => {
  const email = 'register@example.com';
  const password = 'StrongPass123!';

  const registerResponse = await request(app)
    .post('/api/auth/register')
    .send({ email, password });

  assert.equal(registerResponse.status, 201);
  assert.ok(registerResponse.body.token);
  assert.equal(registerResponse.body.user.email, email);

  const meResponse = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${registerResponse.body.token}`);

  assert.equal(meResponse.status, 200);
  assert.equal(meResponse.body.user.email, email);
});

test('logs in an existing user and returns a token', async () => {
  const email = 'login@example.com';
  const password = 'StrongPass123!';

  await request(app).post('/api/auth/register').send({ email, password });

  const loginResponse = await request(app)
    .post('/api/auth/login')
    .send({ email, password });

  assert.equal(loginResponse.status, 200);
  assert.ok(loginResponse.body.token);
  assert.equal(loginResponse.body.user.email, email);
});

test('creates, updates, and deletes tasks for an authenticated user', async () => {
  const email = 'tasks@example.com';
  const password = 'StrongPass123!';

  const registerResponse = await request(app)
    .post('/api/auth/register')
    .send({ email, password });

  const token = registerResponse.body.token;

  const createResponse = await request(app)
    .post('/api/tasks')
    .set('Authorization', `Bearer ${token}`)
    .send({ title: 'Write tests', description: 'Create endpoint coverage' });

  assert.equal(createResponse.status, 201);
  assert.equal(createResponse.body.task.title, 'Write tests');
  assert.equal(createResponse.body.task.user, registerResponse.body.user.id);

  const taskId = createResponse.body.task.id;

  const updateResponse = await request(app)
    .put(`/api/tasks/${taskId}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ completed: true, title: 'Write tests updated' });

  assert.equal(updateResponse.status, 200);
  assert.equal(updateResponse.body.task.completed, true);
  assert.equal(updateResponse.body.task.title, 'Write tests updated');

  const listResponse = await request(app)
    .get('/api/tasks')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(listResponse.status, 200);
  assert.ok(listResponse.body.tasks.some((task) => task.id === taskId));

  const deleteResponse = await request(app)
    .delete(`/api/tasks/${taskId}`)
    .set('Authorization', `Bearer ${token}`);

  assert.equal(deleteResponse.status, 200);
  assert.equal(deleteResponse.body.message, 'Task deleted');
});
