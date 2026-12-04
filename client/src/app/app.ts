import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  AttendanceRecord,
  AttendanceService,
  AttendanceStatus,
  RosterStudent,
} from './attendance.service';
import { AuthService } from './auth.service';
import { AuthBoxComponent } from './auth-box.component';

export interface ClassOffering {
  id: string;
  courseCode: string; // e.g., "CSAPPD1"
  subjectName: string; // e.g., "Application Development 1"
  section: string; // e.g., "BSIT-3A"
}

export interface RollCallRow {
  studentId: string;
  studentName: string;
  courseCode: string;
  date: string;
  status: AttendanceStatus | 'Unmarked';
  remarks: string;
  isTransfer: boolean;
  recordId?: string;
}

export interface SheetDayColumn {
  label: string;
  date: string;
}

export interface SheetCell {
  date: string;
  dateLabel: string;
  status: AttendanceStatus | 'Unmarked';
  code: 'P' | 'A' | 'L' | 'E' | '-';
  recordId?: string;
  remarks: string;
}

export interface SheetStudentRow {
  studentId: string;
  studentName: string;
  courseCode: string;
  isTransfer: boolean;
  cells: SheetCell[];
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
}

export interface EditingCellDateState {
  recordId: string;
  studentId: string;
  studentName: string;
  courseCode: string;
  oldDate: string;
  newDate: string;
  status: AttendanceStatus;
}

export interface EditingColumnDateState {
  courseCode: string;
  oldDate: string;
  newDate: string;
  recordIds: string[];
}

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
  students = signal<RosterStudent[]>([]);
  loading = signal(false);
  errorMessage = signal('');
  successMessage = signal('');

  // Subjects & Sections workspace state (shown first before entering attendance)
  offerings = signal<ClassOffering[]>([]);
  activeClass = signal<ClassOffering | null>(null);
  newCourseCode = signal('');
  newSubjectName = signal('');
  newSection = signal('');

  sessionCourse = signal('CSAPPD1');
  sessionDate = signal(this.getTodayLocalISO());
  editingSessionDate = signal<string | null>(null);

  searchQuery = signal('');
  filterCourse = signal('');
  filterStatus = signal<'All' | AttendanceStatus>('All');
  editingId = signal<string | null>(null);
  isTransferStudent = signal(false);
  editingCell = signal<EditingCellDateState | null>(null);
  editingColumn = signal<EditingColumnDateState | null>(null);

  formData: AttendanceRecord = this.getEmptyForm();

  readonly statuses: AttendanceStatus[] = ['Present', 'Absent', 'Late', 'Excused'];

  constructor() {
    effect(() => {
      if (this.auth.isLoggedIn()) {
        this.loadOfferings();
        this.loadData();
      } else {
        this.records.set([]);
        this.students.set([]);
        this.offerings.set([]);
        this.activeClass.set(null);
      }
    });
  }

  private getOfferingsStorageKey(): string {
    const prof = this.auth.currentProfessor() as { _id?: string; id?: string; email?: string } | null;
    const ownerId = prof?._id || prof?.id || prof?.email || 'default';
    return `attendance_offerings_${ownerId}`;
  }

  private loadOfferings(): void {
    try {
      const raw = localStorage.getItem(this.getOfferingsStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw) as ClassOffering[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.offerings.set(parsed);
          return;
        }
      }
    } catch {
      // Ignore storage read errors and fall back to a starter subject
    }

    const starter: ClassOffering[] = [
      {
        id: 'default-csappd1',
        courseCode: 'CSAPPD1',
        subjectName: 'Application Development 1',
        section: 'Section A',
      },
    ];
    this.offerings.set(starter);
    this.saveOfferingsToStorage(starter);
  }

  private saveOfferingsToStorage(list: ClassOffering[]): void {
    try {
      localStorage.setItem(this.getOfferingsStorageKey(), JSON.stringify(list));
    } catch {
      // Ignore storage write errors
    }
  }

  addOffering(): void {
    const courseCode = this.newCourseCode().trim().toUpperCase();
    const subjectName = this.newSubjectName().trim();
    const section = this.newSection().trim();

    this.errorMessage.set('');
    this.successMessage.set('');

    if (!courseCode || !section) {
      this.errorMessage.set('Please enter both a Subject / Course Code and a Section.');
      return;
    }

    const created: ClassOffering = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      courseCode,
      subjectName: subjectName || courseCode,
      section,
    };

    const updated = [...this.offerings(), created];
    this.offerings.set(updated);
    this.saveOfferingsToStorage(updated);

    this.newCourseCode.set('');
    this.newSubjectName.set('');
    this.newSection.set('');
    this.successMessage.set(`Added ${created.courseCode} — ${created.section}.`);
  }

  removeOffering(offeringId: string): void {
    const updated = this.offerings().filter((o) => o.id !== offeringId);
    this.offerings.set(updated);
    this.saveOfferingsToStorage(updated);

    if (this.activeClass()?.id === offeringId) {
      this.activeClass.set(null);
    }
  }

  openAttendanceForClass(offering: ClassOffering): void {
    this.activeClass.set(offering);
    this.filterCourse.set('');
    this.sessionCourse.set(offering.courseCode);
    this.formData = this.getEmptyForm();
    this.errorMessage.set('');
    this.successMessage.set('');
    this.loadData();
  }

  backToSubjectsAndSections(): void {
    this.cancelEdit();
    this.cancelEditCellDate();
    this.cancelEditColumnDate();
    this.cancelSessionDateEdit();
    this.activeClass.set(null);
  }

  onSwitchActiveClass(offeringId: string): void {
    const found = this.offerings().find((o) => o.id === offeringId);
    if (found) {
      this.openAttendanceForClass(found);
    }
  }

  private getTodayLocalISO(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Converts "YYYY-MM-DD" to "MM/DD/YY" without UTC timezone shift
  formatShortDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${month.padStart(2, '0')}/${day.padStart(2, '0')}/${year.slice(-2)}`;
    }
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getDate()).padStart(2, '0');
    const yy = String(parsed.getFullYear()).slice(-2);
    return `${mm}/${dd}/${yy}`;
  }

  private toStatusCode(status: AttendanceStatus | 'Unmarked'): 'P' | 'A' | 'L' | 'E' | '-' {
    switch (status) {
      case 'Present':
        return 'P';
      case 'Absent':
        return 'A';
      case 'Late':
        return 'L';
      case 'Excused':
        return 'E';
      default:
        return '-';
    }
  }

  private nextStatus(current: AttendanceStatus | 'Unmarked'): AttendanceStatus {
    switch (current) {
      case 'Unmarked':
        return 'Present';
      case 'Present':
        return 'Absent';
      case 'Absent':
        return 'Late';
      case 'Late':
        return 'Excused';
      case 'Excused':
        return 'Present';
    }
  }

  // Full semester roster for the active course, showing status for the selected sessionDate
  rollCallRows = computed<RollCallRow[]>(() => {
    const course = (this.filterCourse().trim() || this.sessionCourse().trim()).toUpperCase();
    const date = this.sessionDate().trim() || this.getTodayLocalISO();
    const statusFilter = this.filterStatus();
    const query = this.searchQuery().trim().toLowerCase();

    const courseRecords = this.records().filter(
      (r) => !course || r.courseCode.toUpperCase() === course
    );

    const roster = this.students().filter(
      (s) => !course || s.courseCode.toUpperCase() === course
    );

    const semesterStudents = new Map<
      string,
      { studentId: string; studentName: string; courseCode: string; isTransfer: boolean }
    >();

    for (const s of roster) {
      semesterStudents.set(s.studentId, {
        studentId: s.studentId,
        studentName: s.studentName,
        courseCode: s.courseCode.toUpperCase(),
        isTransfer: Boolean(s.isTransfer),
      });
    }

    for (const r of courseRecords) {
      if (!semesterStudents.has(r.studentId)) {
        semesterStudents.set(r.studentId, {
          studentId: r.studentId,
          studentName: r.studentName,
          courseCode: r.courseCode.toUpperCase(),
          isTransfer: false,
        });
      }
    }

    const rows: RollCallRow[] = Array.from(semesterStudents.values()).map((student) => {
      const existingOnDate = courseRecords.find(
        (r) => r.studentId === student.studentId && r.date === date
      );
      return {
        studentId: student.studentId,
        studentName: student.studentName,
        courseCode: student.courseCode,
        date,
        status: existingOnDate ? existingOnDate.status : 'Unmarked',
        remarks: existingOnDate?.remarks || '',
        isTransfer: student.isTransfer,
        recordId: existingOnDate?._id,
      };
    });

    return rows.filter((row) => {
      const matchesStatus = statusFilter === 'All' || row.status === statusFilter;
      const matchesSearch =
        !query ||
        row.studentName.toLowerCase().includes(query) ||
        row.studentId.toLowerCase().includes(query) ||
        row.courseCode.toLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  });

  sheetDays = computed<SheetDayColumn[]>(() => {
    const course = (this.filterCourse().trim() || this.sessionCourse().trim()).toUpperCase();
    const courseRecords = this.records().filter(
      (r) => !course || r.courseCode.toUpperCase() === course
    );

    const dateSet = new Set<string>(courseRecords.map((r) => r.date));
    const selectedDate = this.sessionDate().trim();
    if (selectedDate) {
      dateSet.add(selectedDate);
    }

    const sortedDates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));

    return sortedDates.map((date) => ({
      label: this.formatShortDate(date),
      date,
    }));
  });

  sheetRows = computed<SheetStudentRow[]>(() => {
    const course = (this.filterCourse().trim() || this.sessionCourse().trim()).toUpperCase();
    const query = this.searchQuery().trim().toLowerCase();
    const days = this.sheetDays();

    const courseRecords = this.records().filter(
      (r) => !course || r.courseCode.toUpperCase() === course
    );

    const roster = this.students().filter(
      (s) => !course || s.courseCode.toUpperCase() === course
    );

    const studentMap = new Map<
      string,
      { studentId: string; studentName: string; courseCode: string; isTransfer: boolean }
    >();

    for (const s of roster) {
      studentMap.set(s.studentId, {
        studentId: s.studentId,
        studentName: s.studentName,
        courseCode: s.courseCode,
        isTransfer: Boolean(s.isTransfer),
      });
    }

    for (const r of courseRecords) {
      if (!studentMap.has(r.studentId)) {
        studentMap.set(r.studentId, {
          studentId: r.studentId,
          studentName: r.studentName,
          courseCode: r.courseCode,
          isTransfer: false,
        });
      }
    }

    const allStudents = Array.from(studentMap.values()).filter(
      (s) =>
        !query ||
        s.studentName.toLowerCase().includes(query) ||
        s.studentId.toLowerCase().includes(query)
    );

    return allStudents.map((student) => {
      const cells: SheetCell[] = days.map((day) => {
        const match = courseRecords.find(
          (r) => r.studentId === student.studentId && r.date === day.date
        );
        const status: AttendanceStatus | 'Unmarked' = match ? match.status : 'Unmarked';
        return {
          date: day.date,
          dateLabel: day.label,
          status,
          code: this.toStatusCode(status),
          recordId: match?._id,
          remarks: match?.remarks || '',
        };
      });

      return {
        studentId: student.studentId,
        studentName: student.studentName,
        courseCode: student.courseCode,
        isTransfer: student.isTransfer,
        cells,
        presentCount: cells.filter((c) => c.status === 'Present').length,
        absentCount: cells.filter((c) => c.status === 'Absent').length,
        lateCount: cells.filter((c) => c.status === 'Late').length,
        excusedCount: cells.filter((c) => c.status === 'Excused').length,
      };
    });
  });

  summary = computed(() => {
    const list = this.rollCallRows();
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
      this.loadOfferings();
      this.loadData();
    }
  }

  logout(): void {
    this.cancelEdit();
    this.cancelEditCellDate();
    this.cancelEditColumnDate();
    this.cancelSessionDateEdit();
    this.activeClass.set(null);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.auth.logout();
  }

  getEmptyForm(): AttendanceRecord {
    return {
      studentId: '',
      studentName: '',
      courseCode: (
        this.activeClass()?.courseCode ||
        this.filterCourse().trim() ||
        this.sessionCourse().trim() ||
        'CSAPPD1'
      ).toUpperCase(),
      date: this.sessionDate() || this.getTodayLocalISO(),
      status: 'Present',
      remarks: '',
    };
  }

  loadRecords(): void {
    this.loadData();
  }

  loadData(): void {
    if (!this.auth.isLoggedIn()) return;
    this.loading.set(true);
    this.errorMessage.set('');

    const courseFilter = (
      this.activeClass()?.courseCode ||
      this.filterCourse().trim() ||
      this.sessionCourse().trim()
    ).toUpperCase();

    this.attendanceService.getStudents(courseFilter).subscribe({
      next: (studentList) => {
        this.students.set(studentList);
        this.attendanceService.getRecords(courseFilter, 'All').subscribe({
          next: (attendanceList) => {
            this.records.set(attendanceList);
            this.loading.set(false);
          },
          error: () => {
            this.errorMessage.set(
              'Could not load attendance records. Check if backend is running on port 3000.'
            );
            this.loading.set(false);
          },
        });
      },
      error: () => {
        this.errorMessage.set(
          'Could not load student roster. Check if /api/students is mounted on port 3000.'
        );
        this.loading.set(false);
      },
    });
  }

  startSessionDateEdit(): void {
    const currentDate = this.sessionDate().trim();
    const course = (this.filterCourse().trim() || this.sessionCourse().trim()).toUpperCase();
    const hasSavedRecords = this.records().some(
      (r) => (!course || r.courseCode.toUpperCase() === course) && r.date === currentDate
    );

    if (!hasSavedRecords) {
      this.errorMessage.set(
        `No saved records on ${this.formatShortDate(currentDate)} yet. Mark attendance first, or just pick another date in the date box.`
      );
      return;
    }

    this.cancelEdit();
    this.cancelEditCellDate();
    this.cancelEditColumnDate();
    this.errorMessage.set('');
    this.successMessage.set('');
    this.editingSessionDate.set(currentDate);
  }

  cancelSessionDateEdit(): void {
    this.editingSessionDate.set(null);
  }

  saveSessionDateChange(): void {
    const oldDate = this.editingSessionDate();
    const newDate = this.sessionDate().trim();
    const course = (this.filterCourse().trim() || this.sessionCourse().trim()).toUpperCase();

    if (!oldDate || !newDate) {
      this.cancelSessionDateEdit();
      return;
    }

    if (oldDate === newDate) {
      this.cancelSessionDateEdit();
      return;
    }

    const matchingIds = this.records()
      .filter(
        (r) =>
          (!course || r.courseCode.toUpperCase() === course) &&
          r.date === oldDate &&
          Boolean(r._id)
      )
      .map((r) => r._id!);

    if (matchingIds.length === 0) {
      this.editingSessionDate.set(null);
      this.loadData();
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.loading.set(true);

    const requests = matchingIds.map((id) =>
      this.attendanceService.updateRecord(id, { date: newDate })
    );

    forkJoin(requests).subscribe({
      next: () => {
        this.successMessage.set(
          `Moved ${matchingIds.length} record(s) for ${course} from ${this.formatShortDate(oldDate)} to ${this.formatShortDate(newDate)}.`
        );
        this.editingSessionDate.set(null);
        this.loadData();
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err.error?.message || 'Failed to update session date.');
      },
    });
  }

  markRollCall(row: RollCallRow, status: AttendanceStatus): void {
    this.errorMessage.set('');
    this.successMessage.set('');

    const targetDate = this.sessionDate().trim() || row.date;
    const targetCourse = row.courseCode.trim().toUpperCase();

    if (row.recordId) {
      this.attendanceService.updateRecord(row.recordId, { status, date: targetDate }).subscribe({
        next: () => {
          this.successMessage.set(`Updated ${row.studentName} to ${status}.`);
          this.loadData();
        },
        error: (err) => {
          this.errorMessage.set(err.error?.message || 'Failed to update status.');
        },
      });
    } else {
      this.attendanceService
        .createRecord({
          studentId: row.studentId,
          studentName: row.studentName,
          courseCode: targetCourse,
          date: targetDate,
          status,
          remarks: row.remarks || '',
        })
        .subscribe({
          next: () => {
            this.successMessage.set(`Marked ${row.studentName} as ${status}.`);
            this.loadData();
          },
          error: (err) => {
            this.errorMessage.set(err.error?.message || 'Failed to save attendance status.');
          },
        });
    }
  }

  toggleSheetCell(student: SheetStudentRow, cell: SheetCell): void {
    const targetStatus = this.nextStatus(cell.status);
    this.errorMessage.set('');
    this.successMessage.set('');

    if (cell.recordId) {
      this.attendanceService.updateRecord(cell.recordId, { status: targetStatus }).subscribe({
        next: () => {
          this.successMessage.set(
            `${student.studentName} (${cell.dateLabel}) set to ${this.toStatusCode(targetStatus)}.`
          );
          this.loadData();
        },
        error: (err) => {
          this.errorMessage.set(err.error?.message || 'Failed to update sheet cell.');
        },
      });
    } else {
      this.attendanceService
        .createRecord({
          studentId: student.studentId,
          studentName: student.studentName,
          courseCode: student.courseCode,
          date: cell.date,
          status: targetStatus,
          remarks: cell.remarks || '',
        })
        .subscribe({
          next: () => {
            this.successMessage.set(
              `${student.studentName} (${cell.dateLabel}) set to ${this.toStatusCode(targetStatus)}.`
            );
            this.loadData();
          },
          error: (err) => {
            this.errorMessage.set(err.error?.message || 'Failed to save sheet cell.');
          },
        });
    }
  }

  startEditColumnDate(day: SheetDayColumn): void {
    const course = (this.filterCourse().trim() || this.sessionCourse().trim()).toUpperCase();
    const matchingIds = this.records()
      .filter(
        (r) =>
          (!course || r.courseCode.toUpperCase() === course) &&
          r.date === day.date &&
          Boolean(r._id)
      )
      .map((r) => r._id!);

    if (matchingIds.length === 0) {
      this.errorMessage.set(
        `No saved attendance records under ${day.label} yet. Mark at least one student first or change the session date above.`
      );
      return;
    }

    this.cancelEditCellDate();
    this.cancelSessionDateEdit();
    this.errorMessage.set('');
    this.successMessage.set('');
    this.editingColumn.set({
      courseCode: course,
      oldDate: day.date,
      newDate: day.date,
      recordIds: matchingIds,
    });
  }

  updateEditingColumnDate(value: string): void {
    const current = this.editingColumn();
    if (!current) return;
    this.editingColumn.set({ ...current, newDate: value });
  }

  cancelEditColumnDate(): void {
    this.editingColumn.set(null);
  }

  saveEditedColumnDate(): void {
    const current = this.editingColumn();
    if (!current) return;

    const trimmedDate = current.newDate.trim();
    if (!trimmedDate) {
      this.errorMessage.set('Please choose a valid date.');
      return;
    }

    if (trimmedDate === current.oldDate) {
      this.cancelEditColumnDate();
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.loading.set(true);

    const requests = current.recordIds.map((id) =>
      this.attendanceService.updateRecord(id, { date: trimmedDate })
    );

    forkJoin(requests).subscribe({
      next: () => {
        if (this.sessionDate() === current.oldDate) {
          this.sessionDate.set(trimmedDate);
        }
        this.successMessage.set(
          `Changed date column from ${this.formatShortDate(current.oldDate)} to ${this.formatShortDate(trimmedDate)} (${current.recordIds.length} record(s) updated).`
        );
        this.editingColumn.set(null);
        this.loadData();
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err.error?.message || 'Failed to update date column.');
      },
    });
  }

  startEditCellDate(student: SheetStudentRow, cell: SheetCell): void {
    if (!cell.recordId || cell.status === 'Unmarked') {
      this.errorMessage.set(
        `No saved record on ${cell.dateLabel} for ${student.studentName} yet. Click the cell first to mark P/A/L/E.`
      );
      return;
    }

    this.cancelEditColumnDate();
    this.cancelSessionDateEdit();
    this.errorMessage.set('');
    this.successMessage.set('');
    this.editingCell.set({
      recordId: cell.recordId,
      studentId: student.studentId,
      studentName: student.studentName,
      courseCode: student.courseCode,
      oldDate: cell.date,
      newDate: cell.date,
      status: cell.status,
    });
  }

  updateEditingNewDate(value: string): void {
    const current = this.editingCell();
    if (!current) return;
    this.editingCell.set({ ...current, newDate: value });
  }

  cancelEditCellDate(): void {
    this.editingCell.set(null);
  }

  saveEditedCellDate(): void {
    const current = this.editingCell();
    if (!current) return;

    const trimmedDate = current.newDate.trim();
    if (!trimmedDate) {
      this.errorMessage.set('Please select a valid date.');
      return;
    }

    if (trimmedDate === current.oldDate) {
      this.cancelEditCellDate();
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');

    this.attendanceService
      .updateRecord(current.recordId, {
        date: trimmedDate,
        status: current.status,
      })
      .subscribe({
        next: () => {
          this.successMessage.set(
            `Moved ${current.studentName}'s ${this.toStatusCode(current.status)} record from ${this.formatShortDate(current.oldDate)} to ${this.formatShortDate(trimmedDate)}.`
          );
          this.editingCell.set(null);
          this.loadData();
        },
        error: (err) => {
          this.errorMessage.set(err.error?.message || 'Failed to update record date.');
        },
      });
  }

  saveRecord(): void {
    this.errorMessage.set('');
    this.successMessage.set('');

    const payload: AttendanceRecord = {
      studentId: this.formData.studentId.trim(),
      studentName: this.formData.studentName.trim(),
      courseCode: (
        this.activeClass()?.courseCode ||
        this.formData.courseCode ||
        this.sessionCourse()
      )
        .trim()
        .toUpperCase(),
      date: (this.formData.date || this.sessionDate()).trim(),
      status: this.formData.status,
      remarks: (this.formData.remarks || '').trim(),
    };

    const currentEditId = this.editingId();
    if (currentEditId) {
      this.attendanceService.updateRecord(currentEditId, payload).subscribe({
        next: () => {
          this.successMessage.set('Attendance record updated.');
          this.cancelEdit();
          this.loadData();
        },
        error: (err) => {
          this.errorMessage.set(err.error?.message || 'Failed to update record.');
        },
      });
    } else {
      this.attendanceService
        .enrollStudent({
          studentId: payload.studentId,
          studentName: payload.studentName,
          courseCode: payload.courseCode,
          isTransfer: this.isTransferStudent(),
        })
        .subscribe({
          next: () => {
            this.attendanceService.createRecord(payload).subscribe({
              next: () => {
                this.successMessage.set(
                  `Added ${payload.studentName} to ${payload.courseCode} roster and logged as ${payload.status}.`
                );
                this.isTransferStudent.set(false);
                this.formData = this.getEmptyForm();
                this.loadData();
              },
              error: (err) => {
                this.errorMessage.set(
                  err.error?.message || 'Student enrolled, but failed to create attendance record.'
                );
              },
            });
          },
          error: (err) => {
            this.errorMessage.set(err.error?.message || 'Failed to enroll/transfer student.');
          },
        });
    }
  }

  startEdit(row: RollCallRow): void {
    this.editingId.set(row.recordId || null);
    this.formData = {
      _id: row.recordId,
      studentId: row.studentId,
      studentName: row.studentName,
      courseCode: row.courseCode,
      date: row.date,
      status: row.status === 'Unmarked' ? 'Present' : row.status,
      remarks: row.remarks,
    };
    this.successMessage.set('');
    this.errorMessage.set('');
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.isTransferStudent.set(false);
    this.formData = this.getEmptyForm();
  }

  quickStatusChange(row: RollCallRow, status: AttendanceStatus): void {
    this.markRollCall(row, status);
  }

  deleteRecord(row: RollCallRow): void {
    if (!row.recordId) return;
    this.attendanceService.deleteRecord(row.recordId).subscribe({
      next: () => {
        this.successMessage.set(`Deleted record for ${row.studentName}.`);
        if (this.editingId() === row.recordId) {
          this.cancelEdit();
        }
        this.loadData();
      },
      error: (err) => {
        this.errorMessage.set(err.error?.message || 'Failed to delete record.');
      },
    });
  }
}