import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from './auth.service';

type AuthView = 'login' | 'signup' | 'forgot';

@Component({
  selector: 'app-auth-box',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="auth-wrap">
      <div class="auth-card">
        @if (view() === 'signup') {
          <h2>Professor Sign Up</h2>
        } @else if (view() === 'forgot') {
          <h2>Reset Professor Password</h2>
        } @else {
          <h2>Professor Login</h2>
        }

        @if (errorMsg()) {
          <p class="error">{{ errorMsg() }}</p>
        }

        @if (infoMsg()) {
          <p class="info">{{ infoMsg() }}</p>
        }

        @if (view() === 'forgot') {
          <form (ngSubmit)="submitForgot()">
            <label>Professor Email</label>
            <input
              type="email"
              [(ngModel)]="resetEmail"
              name="resetEmail"
              required
            />

            <button type="submit" [disabled]="loading()">
              {{ loading() ? 'Sending...' : 'Request Reset Token' }}
            </button>
          </form>

          @if (tokenRequested()) {
            <form (ngSubmit)="submitReset()">
              <label>Reset Token (from server console)</label>
              <input
                type="text"
                [(ngModel)]="resetToken"
                name="resetToken"
                required
              />

              <label>New Password</label>
              <input
                type="password"
                [(ngModel)]="newPassword"
                name="newPassword"
                minlength="6"
                required
              />

              <button type="submit" [disabled]="loading()">
                {{ loading() ? 'Updating...' : 'Update Password' }}
              </button>
            </form>
          }

          <p class="switch">
            Remembered your password?
            <a href="" (click)="setView('login', $event)">Back to Log In</a>
          </p>
        } @else {
          <form (ngSubmit)="submit()">
            @if (view() === 'signup') {
              <label>Full Name</label>
              <input type="text" [(ngModel)]="fullName" name="fullName" required />

              <label>Department</label>
              <input type="text" [(ngModel)]="department" name="department" />
            }

            <label>Email</label>
            <input type="email" [(ngModel)]="email" name="email" required />

            <label>Password</label>
            <input type="password" [(ngModel)]="password" name="password" required />

            @if (view() === 'login') {
              <div class="forgot-row">
                <a href="" (click)="setView('forgot', $event)">Forgot Password?</a>
              </div>
            }

            <button type="submit" [disabled]="loading()">
              {{ loading() ? 'Please wait...' : (view() === 'signup' ? 'Sign Up' : 'Log In') }}
            </button>
          </form>

          <p class="switch">
            {{ view() === 'signup' ? 'Already have an account?' : 'Need a professor account?' }}
            <a href="" (click)="toggleAuthMode($event)">{{ view() === 'signup' ? 'Log In' : 'Sign Up' }}</a>
          </p>
        }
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
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    .error { background: #451a1a; color: #fca5a5; padding: 0.6rem; border-radius: 6px; font-size: 0.88rem; }
    .info { background: #132a4a; color: #93c5fd; padding: 0.6rem; border-radius: 6px; font-size: 0.88rem; }
    .forgot-row { margin-top: 0.5rem; text-align: right; font-size: 0.85rem; }
    .forgot-row a { color: #60a5fa; text-decoration: none; }
    .switch { margin-top: 1rem; text-align: center; font-size: 0.9rem; }
    .switch a { color: #60a5fa; text-decoration: none; font-weight: 600; }
  `],
})
export class AuthBoxComponent {
  private auth = inject(AuthService);

  view = signal<AuthView>('login');
  loading = signal(false);
  errorMsg = signal('');
  infoMsg = signal('');
  tokenRequested = signal(false);

  fullName = '';
  department = 'SIT';
  email = '';
  password = '';

  resetEmail = '';
  resetToken = '';
  newPassword = '';

  setView(nextView: AuthView, e: Event) {
    e.preventDefault();
    this.view.set(nextView);
    this.errorMsg.set('');
    this.infoMsg.set('');
    if (nextView === 'forgot') {
      this.resetEmail = this.email;
    }
  }

  toggleAuthMode(e: Event) {
    e.preventDefault();
    const next = this.view() === 'signup' ? 'login' : 'signup';
    this.view.set(next);
    this.errorMsg.set('');
    this.infoMsg.set('');
  }

  submit() {
    this.loading.set(true);
    this.errorMsg.set('');
    this.infoMsg.set('');

    const req$ = this.view() === 'signup'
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

  submitForgot() {
    this.loading.set(true);
    this.errorMsg.set('');
    this.infoMsg.set('');

    this.auth.forgotPassword(this.resetEmail).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.tokenRequested.set(true);
        this.infoMsg.set(res.message);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMsg.set(err.error?.message || 'Failed to request reset token.');
      },
    });
  }

  submitReset() {
    this.loading.set(true);
    this.errorMsg.set('');
    this.infoMsg.set('');

    this.auth.resetPassword({ token: this.resetToken, newPassword: this.newPassword }).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.tokenRequested.set(false);
        this.email = this.resetEmail;
        this.password = '';
        this.resetToken = '';
        this.newPassword = '';
        this.view.set('login');
        this.infoMsg.set(res.message);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMsg.set(err.error?.message || 'Failed to reset password.');
      },
    });
  }
}