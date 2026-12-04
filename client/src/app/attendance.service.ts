import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Excused';

export interface AttendanceRecord {
  _id?: string;
  studentId: string;
  studentName: string;
  courseCode: string;
  date: string;
  status: AttendanceStatus;
  remarks?: string;
}

export interface RosterStudent {
  _id?: string;
  studentId: string;
  studentName: string;
  courseCode: string;
  isTransfer?: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class AttendanceService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl.replace(/\/+$/, '');
  private apiUrl = `${this.baseUrl}/api/attendance`;
  private studentsUrl = `${this.baseUrl}/api/students`;

  getRecords(courseCode?: string, status?: string, date?: string): Observable<AttendanceRecord[]> {
    let params = new HttpParams();
    if (courseCode && courseCode.trim()) {
      params = params.set('courseCode', courseCode.trim());
    }
    if (status && status !== 'All') {
      params = params.set('status', status);
    }
    if (date && date.trim()) {
      params = params.set('date', date.trim());
    }
    return this.http.get<AttendanceRecord[]>(this.apiUrl, { params });
  }

  getStudents(courseCode?: string): Observable<RosterStudent[]> {
    let params = new HttpParams();
    if (courseCode && courseCode.trim()) {
      params = params.set('courseCode', courseCode.trim());
    }
    return this.http.get<RosterStudent[]>(this.studentsUrl, { params });
  }

  enrollStudent(student: RosterStudent): Observable<RosterStudent> {
    return this.http.post<RosterStudent>(this.studentsUrl, student);
  }

  createRecord(record: AttendanceRecord): Observable<AttendanceRecord> {
    return this.http.post<AttendanceRecord>(this.apiUrl, record);
  }

  updateRecord(id: string, record: Partial<AttendanceRecord>): Observable<AttendanceRecord> {
    return this.http.put<AttendanceRecord>(`${this.apiUrl}/${id}`, record);
  }

  deleteRecord(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${id}`);
  }
}