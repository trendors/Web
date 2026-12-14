import { CommonModule } from '@angular/common';
import { Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ApplicationDetail } from '../application-detail/application-detail';
@Component({
  selector: 'app-applications-lists',
  imports: [CommonModule],
  templateUrl: './applications-lists.html',
  styleUrl: './applications-lists.scss',
})
export class ApplicationsLists {
 @Input() applications: any[] = [
  
 ];
  @Input() selectedId: string | null = null;
  @Output() selectApplication = new EventEmitter<string>();

    private dialog = inject(MatDialog);

  select(id: string): void {
    this.selectApplication.emit(id);
  }

  /** "Premium tier · Twitter", leaving out whatever is missing (no "— tier" or empty dots). */
  metaOf(app: { tier?: unknown; platform?: unknown }): string {
    const tier = typeof app?.tier === 'string' && app.tier.trim() && !/^[—-]+$/.test(app.tier.trim()) ? `${app.tier.trim()} tier` : '';
    const platform = typeof app?.platform === 'string' ? app.platform.trim() : '';
    return [tier, platform].filter(Boolean).join(' · ');
  }

  needsAction(status: any): boolean {
    return status === 'accepted';
  }

  statusLabel(status: any): any {
    switch (status) {
      case 'pending': return 'Pending review';
      case 'accepted': return 'Accepted — post now';
      case 'posted': return 'Verifying';
      case 'paid': return 'Paid';
      case 'declined': return 'Declined';
    }
  }

  statusClass(status: any): any {
    switch (status) {
      case 'pending': return 'badge-progress';
      case 'accepted': return 'badge-action';
      case 'posted': return 'badge-progress';
      case 'paid': return 'badge-live';
      case 'declined': return 'badge-declined';
    }
  }

  isUrgent(app: any): boolean {
    if (!app.deadline || app.status === 'paid' || app.status === 'declined') return false;
    const t = Date.parse(String(app.deadline).replace(/^Deliver by\s*/i, ''));
    return !isNaN(t) && t - Date.now() < 48 * 60 * 60 * 1000;
  }

  initials(name: string): string {
    return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  }

  sorted(): any[] {
    return [...this.applications].sort(
      (a, b) => Number(this.needsAction(b.status)) - Number(this.needsAction(a.status))
    );
  }

  openApplicationDetail(application: any): void {
    const dialogRef = this.dialog.open(ApplicationDetail, {
      data:  application ,
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        // Handle the result from the dialog if needed
      }
    });
  }
}
