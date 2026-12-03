import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AttendanceRecord,
  AttendanceService,
  AttendanceStatus,
} from './attendance.service';
import { AuthService } from './auth.service';
import { AuthBoxComponent } from './auth-box.component';

@Component({
  selector: 'app-root',
  imports: [FormsModule, AuthBoxComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private attendanceService = inject(AttendanceService);
  auth = inject(AuthService);

  records = signal<AttendanceRecord[]>([]);
  loading = signal(false);
  errorMessage = signal('');
  successMessage = signal('');

  filterCourse = signal('');
  filterStatus = signal<'All' | AttendanceStatus>('All');
  editingId = signal<string | null>(null);

  formData: AttendanceRecord = this.getEmptyForm();

  readonly statuses: AttendanceStatus[] = ['Present', 'Absent', 'Late', 'Excused'];

  constructor() {
    effect(() => {
      if (this.auth.isLoggedIn()) {
        this.loadRecords();
      } else {
        this.records.set([]);
      }
    });
  }

  summary = computed(() => {
    const list = this.records();
    return {
      total: list.length,
      present: list.filter((r) => r.status === 'Present').length,
      absent: list.filter((r) => r.status === 'Absent').length,
      late: list.filter((r) => r.status === 'Late').length,
      excused: list.filter((r) => r.status === 'Excused').length,
    };
  });

  ngOnInit(): void {
    if (this.auth.isLoggedIn()) {
      this.loadRecords();
    }
  }

  logout(): void {
    this.cancelEdit();
    this.errorMessage.set('');
    this.successMessage.set('');
    this.auth.logout();
  }

  getEmptyForm(): AttendanceRecord {
    return {
      studentId: '',
      studentName: '',
      courseCode: 'CSAPPD1',
      date: new Date().toISOString().slice(0, 10),
      status: 'Present',
      remarks: '',
    };
  }

  loadRecords(): void {
    if (!this.auth.isLoggedIn()) return;
    this.loading.set(true);
    this.errorMessage.set('');
    this.attendanceService
      .getRecords(this.filterCourse(), this.filterStatus())
      .subscribe({
        next: (data) => {
          this.records.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.errorMessage.set('Could not load attendance records. Check if backend is running on port 3000.');
          this.loading.set(false);
        },
      });
  }

  saveRecord(): void {
    this.errorMessage.set('');
    this.successMessage.set('');

    const payload: AttendanceRecord = {
      studentId: this.formData.studentId.trim(),
      studentName: this.formData.studentName.trim(),
      courseCode: this.formData.courseCode.trim().toUpperCase(),
      date: this.formData.date.trim(),
      status: this.formData.status,
      remarks: (this.formData.remarks || '').trim(),
    };

    const currentEditId = this.editingId();
    if (currentEditId) {
      this.attendanceService.updateRecord(currentEditId, payload).subscribe({
        next: () => {
          this.successMessage.set('Attendance record updated.');
          this.cancelEdit();
          this.loadRecords();
        },
        error: (err) => {
          this.errorMessage.set(err.error?.message || 'Failed to update record.');
        },
      });
    } else {
      this.attendanceService.createRecord(payload).subscribe({
        next: () => {
          this.successMessage.set('Attendance record added.');
          this.formData = this.getEmptyForm();
          this.loadRecords();
        },
        error: (err) => {
          this.errorMessage.set(err.error?.message || 'Failed to create record.');
        },
      });
    }
  }

  startEdit(record: AttendanceRecord): void {
    this.editingId.set(record._id || null);
    this.formData = { ...record };
    this.successMessage.set('');
    this.errorMessage.set('');
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.formData = this.getEmptyForm();
  }

  quickStatusChange(record: AttendanceRecord, status: AttendanceStatus): void {
    if (!record._id) return;
    this.attendanceService.updateRecord(record._id, { status }).subscribe({
      next: () => {
        this.successMessage.set(`Updated ${record.studentName} to ${status}.`);
        this.loadRecords();
      },
      error: (err) => {
        this.errorMessage.set(err.error?.message || 'Failed to update status.');
      },
    });
  }

  deleteRecord(record: AttendanceRecord): void {
    if (!record._id) return;
    this.attendanceService.deleteRecord(record._id).subscribe({
      next: () => {
        this.successMessage.set(`Deleted record for ${record.studentName}.`);
        if (this.editingId() === record._id) {
          this.cancelEdit();
        }
        this.loadRecords();
      },
      error: (err) => {
        this.errorMessage.set(err.error?.message || 'Failed to delete record.');
      },
    });
  }
} 