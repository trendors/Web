import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AmountPrivacyService } from '../../core/services/privacy/amount-privacy.service';

/** The eye button: hides or shows the person's own money everywhere in the app. */
@Component({
  selector: 'app-hide-amounts-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" [attr.aria-label]="label()" [title]="label()" (click)="privacy.toggle()">
      <i [class]="privacy.hidden() ? 'ti ti-eye-off' : 'ti ti-eye'" aria-hidden="true"></i>
    </button>
  `,
  styles: `
    :host { display: inline-flex; flex-shrink: 0; }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--muted);
      font-size: 1.15rem;
      cursor: pointer;
    }
    button:hover { color: var(--text); background: var(--surface-2); }
    button:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  `,
})
export class HideAmountsButton {
  readonly privacy = inject(AmountPrivacyService);
  label() { return this.privacy.hidden() ? 'Show amounts' : 'Hide amounts'; }
}
