import { httpErrorText } from '../../utils/http-error';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { catchError, Observable, throwError } from 'rxjs';
import { ApiResponse, MetaConnection, MetaPlatform, UpdateUserDto, User } from '../../models/users/user.model';

@Injectable({ providedIn: 'root' })
export class UserService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/user`;

  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('Userservice Error:', error);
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
    return throwError(() => new Error(errorMessage));
  }

  updateUser(userId: number, updateData: UpdateUserDto): Observable<ApiResponse<User>> {
    return this.http
      .patch<ApiResponse<User>>(`${this.apiUrl}/${userId}`, updateData)
      .pipe(catchError(this.handleError));
  }

  addProfile(role: 'brand' | 'influencer', brandName?: string): Observable<{ error: boolean; message: string; data?: { brandProfile?: unknown; influncerProfile?: unknown } }> {
    return this.http
      .post<{ error: boolean; message: string; data?: { brandProfile?: unknown; influncerProfile?: unknown } }>(`${this.apiUrl}/me/profiles`, { role, brand_name: brandName || undefined })
      .pipe(catchError(this.handleError));
  }

  disconnectTwitter(): Observable<{ error: boolean; message: string }> {
    return this.http
      .delete<{ error: boolean; message: string }>(`${this.apiUrl}/twitter`)
      .pipe(catchError(this.handleError));
  }

  /** Instagram and Facebook connections of the signed-in user. */
  metaConnections(): Observable<ApiResponse<MetaConnection[]>> {
    return this.http
      .get<ApiResponse<MetaConnection[]>>(`${this.apiUrl}/meta/connections`)
      .pipe(catchError(this.handleError));
  }

  /** The Facebook login URL to open in a popup, tied to the signed-in user. */
  metaConnectUrl(platform: MetaPlatform): Observable<{ url: string }> {
    return this.http
      .get<{ url: string }>(`${this.apiUrl}/meta/connect-url`, { params: { platform } })
      .pipe(catchError(this.handleError));
  }

  /** Connect the account the user picked when their login offered several. */
  chooseMetaAccount(choice: string, accountId: string): Observable<{ error: boolean; message: string }> {
    return this.http
      .post<{ error: boolean; message: string }>(`${this.apiUrl}/meta/choose`, { choice, account_id: accountId })
      .pipe(catchError(this.handleError));
  }

  disconnectMeta(platform: MetaPlatform): Observable<{ error: boolean; message: string }> {
    return this.http
      .delete<{ error: boolean; message: string }>(`${this.apiUrl}/meta/${platform}`)
      .pipe(catchError(this.handleError));
  }

  deleteUser(userId: number): Observable<ApiResponse<null>> {
    return this.http
      .delete<ApiResponse<null>>(`${this.apiUrl}/${userId}`)
      .pipe(catchError(this.handleError));
  }
}
