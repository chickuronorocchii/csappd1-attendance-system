import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-auth-box',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="auth-wrap">
      <div class="auth-card">
        <h2>{{ isSignup() ? 'Professor Sign Up' : 'Professor Login' }}</h2>

        @if (errorMsg()) {
          <p class="error">{{ errorMsg() }}</p>
        }

        <form (ngSubmit)="submit()">
          @if (isSignup()) {
            <label>Full Name</label>
            <input type="text" [(ngModel)]="fullName" name="fullName" required />

            <label>Department</label>
            <input type="text" [(ngModel)]="department" name="department" />
          }

          <label>Email</label>
          <input type="email" [(ngModel)]="email" name="email" required />

          <label>Password</label>
          <input type="password" [(ngModel)]="password" name="password" required />

          <button type="submit" [disabled]="loading()">
            {{ loading() ? 'Please wait...' : (isSignup() ? 'Sign Up' : 'Log In') }}
          </button>
        </form>

        <p class="switch">
          {{ isSignup() ? 'Already have an account?' : 'Need a professor account?' }}
          <a href="" (click)="toggleMode($event)">{{ isSignup() ? 'Log In' : 'Sign Up' }}</a>
        </p>
      </div>
    </div>
  `,
  styles: [`
    .auth-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #121212; color: #f5f5f5; }
    .auth-card { width: 100%; max-width: 380px; padding: 2rem; background: #1e1e1e; border-radius: 10px; }
    h2 { margin-top: 0; }
    label { display: block; margin-top: 0.75rem; margin-bottom: 0.25rem; font-size: 0.9rem; }
    input { width: 100%; padding: 0.6rem; border-radius: 6px; border: 1px solid #333; background: #121212; color: #fff; box-sizing: border-box; }
    button { width: 100%; margin-top: 1.25rem; padding: 0.7rem; border: none; border-radius: 6px; background: #2563eb; color: #fff; font-weight: 600; cursor: pointer; }
    .error { background: #451a1a; color: #fca5a5; padding: 0.6rem; border-radius: 6px; font-size: 0.88rem; }
    .switch { margin-top: 1rem; text-align: center; font-size: 0.9rem; }
    .switch a { color: #60a5fa; text-decoration: none; font-weight: 600; }
  `],
})
export class AuthBoxComponent {
  private auth = inject(AuthService);

  isSignup = signal(false);
  loading = signal(false);
  errorMsg = signal('');

  fullName = '';
  department = 'SIT';
  email = '';
  password = '';

  toggleMode(e: Event) {
    e.preventDefault();
    this.isSignup.update((v) => !v);
    this.errorMsg.set('');
  }

  submit() {
    this.loading.set(true);
    this.errorMsg.set('');

    const req$ = this.isSignup()
      ? this.auth.signup({
          fullName: this.fullName,
          email: this.email,
          department: this.department,
          password: this.password,
        })
      : this.auth.login({ email: this.email, password: this.password });

    req$.subscribe({
      next: () => this.loading.set(false),
      error: (err) => {
        this.loading.set(false);
        this.errorMsg.set(err.error?.message || 'Authentication failed.');
      },
    });
  }
}