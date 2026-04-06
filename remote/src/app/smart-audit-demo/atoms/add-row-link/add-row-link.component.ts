import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

@Component({
  selector: 'app-add-row-link',
  standalone: true,
  templateUrl: './add-row-link.component.html',
  styleUrl: './add-row-link.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddRowLinkComponent {
  readonly label = input('+ Add');
  readonly disabled = input(false);

  readonly add = output<void>();

  onClick(): void {
    if (!this.disabled()) this.add.emit();
  }
}
