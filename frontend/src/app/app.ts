import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from './auth.service';
import { TaskService } from './task.service';
import { AuthUser, TaskItem } from './models';

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  protected readonly title = signal('Dashboard');
  user = signal<AuthUser | null>(null);
  tasks = signal<TaskItem[]>([]);
  email = signal('');
  password = signal('');
  mode = signal<'login' | 'register'>('login');
  titleInput = signal('');
  descriptionInput = signal('');
  error = signal('');
  loading = signal(false);

  constructor(
    private readonly authService: AuthService,
    private readonly taskService: TaskService
  ) {}

  ngOnInit(): void {
    const token = this.authService.getToken();
    if (token) {
      this.authService.me().subscribe({
        next: ({ user }) => this.user.set(user),
        error: () => this.authService.logout(),
      });
      this.loadTasks();
    }
  }

  submit(): void {
    this.error.set('');
    this.loading.set(true);
    const email = this.email();
    const password = this.password();

    const request = this.mode() === 'login'
      ? this.authService.login(email, password)
      : this.authService.register(email, password);

    request.subscribe({
      next: ({ user }) => {
        this.user.set(user);
        this.loadTasks();
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Invalid email or password');
        this.loading.set(false);
      },
    });
  }

  loadTasks(): void {
    this.loading.set(true);
    this.taskService.list().subscribe({
      next: ({ tasks }) => {
        this.tasks.set(tasks);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load tasks');
        this.loading.set(false);
      },
    });
  }

  addTask(): void {
    const title = this.titleInput().trim();
    if (!title) {
      return;
    }

    this.taskService.create({ title, description: this.descriptionInput(), completed: false }).subscribe({
      next: () => {
        this.titleInput.set('');
        this.descriptionInput.set('');
        this.loadTasks();
      },
      error: () => this.error.set('Could not create task'),
    });
  }

  completedCount(): number {
    return this.tasks().filter((task) => task.completed).length;
  }

  pendingCount(): number {
    return this.tasks().length - this.completedCount();
  }

  toggleTask(task: TaskItem): void {
    this.taskService.update(task.id, { completed: !task.completed }).subscribe({
      next: () => this.loadTasks(),
      error: () => this.error.set('Could not update task'),
    });
  }

  deleteTask(task: TaskItem): void {
    this.taskService.delete(task.id).subscribe({
      next: () => this.loadTasks(),
      error: () => this.error.set('Could not delete task'),
    });
  }

  logout(): void {
    this.authService.logout();
    this.user.set(null);
    this.tasks.set([]);
  }

  toggleMode(mode: 'login' | 'register'): void {
    this.mode.set(mode);
  }
}
