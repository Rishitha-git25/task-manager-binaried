export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  user: string;
}

export interface TasksResponse {
  tasks: TaskItem[];
}
