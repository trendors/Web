import { HttpClient } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { Observable, of } from "rxjs";
import { environment } from "../../../../environments/environment";

export interface BankCheck {
  accountName: string;
  matches: boolean;
  ownerName: string;
  message?: string;
}

@Injectable({
  providedIn: 'root' // <-- Tells Angular to make this available globally
})



export class WalletService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/wallet`;

  getUserWallet(trendors_id: string): Observable<{ balance: number }> {
    return this.http.get<{ balance: number }>(`${this.apiUrl}/user/${trendors_id}`);
  }

  fetchBanks(searchString: string) {
    let data = {
      bank_name: searchString
    }
    return this.http.post(`${this.apiUrl}/banks`, data);
  }

  addBankAccount(data: any): Observable<any> {
    return this.http.post<any>(
      `${this.apiUrl}/api/add-bank-account`,
      data,
      {
        headers: {
          'accept': '*/*',
          'Content-Type': 'application/json'
        }
      }
    );
  }

  /** Ask the bank (through the payment provider) whose name this account is in, and whether it is the user's own. */
  checkBankAccount(accountNumber: string, bankCode: string): Observable<BankCheck> {
    return this.http.post<BankCheck>(`${this.apiUrl}/api/check-bank-account`, { accountNumber, bankCode });
  }

  /** Send money from the wallet to the user's saved bank account. */
  withdraw(trendorsId: string, amount: number): Observable<{ error: boolean; message: string; transferCode?: string }> {
    return this.http.post<{ error: boolean; message: string; transferCode?: string }>(`${this.apiUrl}/debit`, { trendorsId, amount });
  }

/** The caller's saved payout account (the argument only says whether one was saved). */
getAccountDetails(saved?: string): Observable<any> {
  if (!saved) {
    return of(null);
  }

  return this.http.get<any>(`${this.apiUrl}/api/payout-account`, {
    headers: {
      'accept': '*/*'
    }
  });
}

}