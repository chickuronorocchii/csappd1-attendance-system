import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';
import { environment } from '../environments/environment';
export interface ProfessorUser {
  id: string;
  fullName: string;
  email: string;
  department?: string;
}

interface AuthResponse {
  token: string;
  professor: ProfessorUser;
}

interface MessageResponse {
  message: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/api/auth`;

  currentProfessor = signal<ProfessorUser | null>(this.loadStoredProfessor());

  private loadStoredProfessor(): ProfessorUser | null {
    const raw = localStorage.getItem('prof_user');
    return raw ? JSON.parse(raw) : null;
  }

  getToken(): string | null {
    return localStorage.getItem('prof_token');
  }

  isLoggedIn(): boolean {
    return !!this.getToken();
  }

  signup(payload: { fullName: string; email: string; department: string; password: string }) {
    return this.http.post<AuthResponse>(`${this.apiUrl}/signup`, payload).pipe(
      tap((res) => this.persistSession(res))
    );
  }

  login(payload: { email: string; password: string }) {
    return this.http.post<AuthResponse>(`${this.apiUrl}/login`, payload).pipe(
      tap((res) => this.persistSession(res))
    );
  }

  forgotPassword(email: string) {
    return this.http.post<MessageResponse>(`${this.apiUrl}/forgot-password`, { email });
  }

  resetPassword(payload: { token: string; newPassword: string }) {
    return this.http.post<MessageResponse>(`${this.apiUrl}/reset-password`, payload);
  }

  logout() {
    localStorage.removeItem('prof_token');
    localStorage.removeItem('prof_user');
    this.currentProfessor.set(null);
  }

  private persistSession(res: AuthResponse) {
    localStorage.setItem('prof_token', res.token);
    localStorage.setItem('prof_user', JSON.stringify(res.professor));
    this.currentProfessor.set(res.professor);
  }
}