import { httpErrorText } from '../../utils/http-error';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import {
  ChangePasswordDto,
  ChangePasswordResponse,
  ForgotPasswordResponse,
  ForgotPasswordDto,
  LoginResponse,
  PasswordResetResponse,
  RegisterDto,
  RegisterResponse,
  ResetPasswordDto,
  User,
  ApiResponse,
} from '../../models/users/user.model';
import { environment } from '../../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  private apiUrl = `${environment.apiUrl}/user`;

  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('AuthService Error:', error);
    let errorMessage: string;

    if (error.error instanceof ErrorEvent) {
      errorMessage = `Network error: ${error.error.message}`;
    } else if (error.error && error.error.message) {
      errorMessage = Array.isArray(error.error.message)
        ? error.error.message[0]
        : error.error.message;
    } else {
      errorMessage = httpErrorText(error);
    }

    // Keep the server's reason code, so a screen can offer the right next step (for example, resend the link).
    return throwError(() => Object.assign(new Error(errorMessage), { code: error.error?.code as string | undefined }));
  }

  login(emailOrPhone: string, password: string): Observable<LoginResponse> {
    let body = { emailOrPhone, password };
    const params = new HttpParams().set('emailOrPhone', emailOrPhone).set('password', password);
    return this.http
      .post<LoginResponse>(`${this.apiUrl}/login`, body)
      .pipe(catchError(this.handleError));
  }

  register(userData: RegisterDto): Observable<RegisterResponse> {
    return this.http
      .post<RegisterResponse>(`${this.apiUrl}/register`, userData)
      .pipe(catchError(this.handleError));
  }

  forgotPassword(data: ForgotPasswordDto): Observable<ForgotPasswordResponse> {
    return this.http
      .post<ForgotPasswordResponse>(`${this.apiUrl}/forgot-password`, data)
      .pipe(catchError(this.handleError));
  }

  changePassword(userId: number, data: ChangePasswordDto): Observable<ChangePasswordResponse> {
    return this.http
      .patch<ChangePasswordResponse>(`${this.apiUrl}/change-password/${userId}`, data)
      .pipe(catchError(this.handleError));
  }

  resetPassword(data: ResetPasswordDto): Observable<PasswordResetResponse> {
    return this.http
      .post<PasswordResetResponse>(`${this.apiUrl}/reset-password`, data)
      .pipe(catchError(this.handleError));
  }

  getUserById(userId: number): Observable<User | undefined> {
  return this.http
    .get<ApiResponse<User>>(`${this.apiUrl}/${userId}`)
    .pipe(
      catchError(this.handleError),
      map((res) => res.data)
    );
}
}
