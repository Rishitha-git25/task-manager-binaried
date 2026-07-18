require('dotenv').config();

const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('./models/User');
const Task = require('./models/Task');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://rishitha2181_db_user:JojSKDhrRaFfzHwa@cluster0.qzdhg8t.mongodb.net/?appName=Cluster0';

app.use(cors());
app.use(express.json());

// Simple request logger for development to see incoming API calls
app.use((req, res, next) => {
  try {
    const body = req.body && Object.keys(req.body).length ? JSON.stringify(req.body) : '{}';
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} - body: ${body}`);
  } catch (e) {
    console.log('Request logger error', e && e.message);
  }
  next();
});

const users = [];
const taskStore = [];

async function connectDatabase() {
  if (mongoose.connection.readyState >= 1) {
    return true;
  }

  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('MongoDB connected');
    return true;
  } catch (error) {
    console.warn('MongoDB connection failed, using in-memory fallback:', error.message);
    return false;
  }
}

let databaseReady = false;

connectDatabase().then((ready) => {
  databaseReady = ready;
});

function createToken(user) {
  const userId = user.id || (user._id ? user._id.toString() : null);
  return jwt.sign({ id: userId, email: user.email }, JWT_SECRET, { expiresIn: '1h' });
}

async function findUserByEmail(email) {
  if (databaseReady && mongoose.connection.readyState === 1) {
    return User.findOne({ email }).lean();
  }

  return users.find((entry) => entry.email === email) || null;
}

async function createUser(email, passwordHash) {
  if (databaseReady && mongoose.connection.readyState === 1) {
    const user = new User({ email, passwordHash });
    await user.save();
    return user;
  }

  const user = { id: Date.now().toString(), email, passwordHash };
  users.push(user);
  return user;
}

async function listTasksForUser(userId) {
  if (databaseReady && mongoose.connection.readyState === 1) {
    return Task.find({ user: userId }).sort({ createdAt: -1 });
  }

  return taskStore
    .filter((task) => task.user === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function createTaskForUser(userId, taskData) {
  if (databaseReady && mongoose.connection.readyState === 1) {
    const task = await Task.create({ ...taskData, user: userId });
    return task;
  }

  const task = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    ...taskData,
    user: userId,
    createdAt: new Date()
  };
  taskStore.push(task);
  return task;
}

async function updateTaskForUser(taskId, userId, updates) {
  if (databaseReady && mongoose.connection.readyState === 1) {
    const task = await Task.findOne({ _id: taskId, user: userId });
    if (!task) {
      return null;
    }

    Object.assign(task, updates);
    await task.save();
    return task;
  }

  const task = taskStore.find((entry) => entry.id === taskId && entry.user === userId);
  if (!task) {
    return null;
  }

  Object.assign(task, updates);
  return task;
}

async function deleteTaskForUser(taskId, userId) {
  if (databaseReady && mongoose.connection.readyState === 1) {
    return Task.findOneAndDelete({ _id: taskId, user: userId });
  }

  const index = taskStore.findIndex((entry) => entry.id === taskId && entry.user === userId);
  if (index === -1) {
    return null;
  }

  const [deletedTask] = taskStore.splice(index, 1);
  return deletedTask;
}

function authenticateToken(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Missing token' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ message: 'Invalid token' });
    }

    req.user = decoded;
    next();
  });
}

app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    return res.status(409).json({ message: 'User already exists' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await createUser(email, passwordHash);

  const token = createToken(user);

  return res.status(201).json({ token, user: { id: user.id || user._id.toString(), email: user.email } });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  const user = await findUserByEmail(email);
  if (!user) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const token = createToken(user);
  return res.json({ token, user: { id: user.id || user._id.toString(), email: user.email } });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json({ user: { id: req.user.id, email: req.user.email } });
});

app.get('/api/tasks', authenticateToken, async (req, res) => {
  try {
    const tasks = await listTasksForUser(req.user.id);
    res.json({ tasks: tasks.map((task) => ({ id: task._id ? task._id.toString() : task.id, title: task.title, description: task.description, completed: task.completed, user: task.user && task.user.toString ? task.user.toString() : task.user })) });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch tasks' });
  }
});

app.post('/api/tasks', authenticateToken, async (req, res) => {
  const { title, description, completed = false } = req.body;

  if (!title) {
    return res.status(400).json({ message: 'Title is required' });
  }

  try {
    const task = await createTaskForUser(req.user.id, { title, description, completed });
    return res.status(201).json({ task: { id: task._id ? task._id.toString() : task.id, title: task.title, description: task.description, completed: task.completed, user: task.user && task.user.toString ? task.user.toString() : task.user } });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to create task' });
  }
});

app.put('/api/tasks/:taskId', authenticateToken, async (req, res) => {
  const { title, description, completed } = req.body;

  try {
    const task = await updateTaskForUser(req.params.taskId, req.user.id, {
      ...(typeof title === 'string' ? { title } : {}),
      ...(typeof description === 'string' ? { description } : {}),
      ...(typeof completed === 'boolean' ? { completed } : {})
    });
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    return res.json({ task: { id: task._id ? task._id.toString() : task.id, title: task.title, description: task.description, completed: task.completed, user: task.user && task.user.toString ? task.user.toString() : task.user } });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update task' });
  }
});

app.delete('/api/tasks/:taskId', authenticateToken, async (req, res) => {
  try {
    const task = await deleteTaskForUser(req.params.taskId, req.user.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    return res.json({ message: 'Task deleted' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete task' });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Debug endpoint: list all registered routes (temporary)
app.get('/_routes', (req, res) => {
  try {
    const routes = [];
    (app._router && app._router.stack || []).forEach((middleware) => {
      if (middleware && middleware.route) {
        const methods = Object.keys(middleware.route.methods).join(',').toUpperCase();
        routes.push({ path: middleware.route.path, methods });
      } else if (middleware && middleware.handle && middleware.handle.stack) {
        middleware.handle.stack.forEach((handler) => {
          if (handler && handler.route) {
            const methods = Object.keys(handler.route.methods).join(',').toUpperCase();
            routes.push({ path: handler.route.path, methods });
          }
        });
      }
    });
    res.json({ routes });
  } catch (e) {
    res.status(500).json({ error: e && e.message });
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

module.exports = { app };
