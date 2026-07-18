import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { TaskItem, TasksResponse } from './models';

@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly apiUrl = 'http://localhost:3000/api/tasks';

  constructor(private http: HttpClient) {}

  private authHeaders() {
    const token = localStorage.getItem('task-manager-token');
    return { Authorization: `Bearer ${token}` };
  }

  list(): Observable<TasksResponse> {
    return this.http.get<TasksResponse>(this.apiUrl, { headers: this.authHeaders() });
  }

  create(task: { title: string; description?: string; completed?: boolean }): Observable<{ task: TaskItem }> {
    return this.http.post<{ task: TaskItem }>(this.apiUrl, task, { headers: this.authHeaders() });
  }

  update(id: string, task: Partial<TaskItem>): Observable<{ task: TaskItem }> {
    return this.http.put<{ task: TaskItem }>(`${this.apiUrl}/${id}`, task, { headers: this.authHeaders() });
  }

  delete(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${id}`, { headers: this.authHeaders() });
  }
}
