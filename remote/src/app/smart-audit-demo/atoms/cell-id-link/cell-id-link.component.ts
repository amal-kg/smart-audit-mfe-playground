import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface IdLinkValue {
  code: string;
  linkHref: string;
}

@Component({
  selector: 'app-cell-id-link',
  standalone: true,
  templateUrl: './cell-id-link.component.html',
  styleUrl: './cell-id-link.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CellIdLinkComponent {
  readonly value = input<IdLinkValue | null>(null);
}
