import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

@Component({
  selector: 'app-section-search',
  standalone: true,
  templateUrl: './section-search.component.html',
  styleUrl: './section-search.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionSearchComponent {
  readonly query = input('');
  readonly placeholder = input('Search');

  readonly queryChange = output<string>();

  onInput(ev: Event): void {
    this.queryChange.emit((ev.target as HTMLInputElement).value);
  }
}
