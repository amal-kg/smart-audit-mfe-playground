import { NgSwitch, NgSwitchCase, NgSwitchDefault } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TryoutRiskChipComponent } from '../../risk-table-tryout/atoms/tryout-risk-chip.component';
import type { CellRenderKind, ColumnDef } from '../model/column-def';
import {
  formatCellValue,
  ownerInitials,
  parseRatingTone,
  parseRiskTone,
  ratingLabel,
  riskTypeLabel,
} from '../model/formatters';

function inferKind(col: ColumnDef): CellRenderKind {
  return col.renderKind ?? 'text';
}

@Component({
  selector: 'app-grid-cell-presenter',
  standalone: true,
  imports: [NgSwitch, NgSwitchCase, NgSwitchDefault, TryoutRiskChipComponent],
  template: `
    @switch (kind()) {
      @case ('idLink') {
        <span class="rg-id-link">{{ formatted().text }}</span>
      }
      @case ('name') {
        <span class="rg-name" [title]="formatted().text">{{ formatted().text }}</span>
      }
      @case ('riskType') {
        <app-tryout-risk-chip [label]="riskLabel()" [tone]="riskChipTone()" />
      }
      @case ('rating') {
        <app-tryout-risk-chip [label]="ratingLbl()" [tone]="ratingChipTone()" />
      }
      @case ('deptPill') {
        <span class="rg-pill-dept">{{ formatted().text }}</span>
      }
      @case ('owner') {
        <div class="rg-owner">
          <span class="rg-owner-avatar" aria-hidden="true">{{ initials() }}</span>
          <span class="rg-owner-name">{{ formatted().text }}</span>
        </div>
      }
      @case ('date') {
        <span class="rg-date">{{ formatted().text }}</span>
      }
      @default {
        <span class="rg-plain" [class]="formatted().cssClass ?? ''">{{ formatted().text }}</span>
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
        width: 100%;
      }
      .rg-id-link {
        color: #2563eb;
        font-weight: 600;
        font-size: 13px;
      }
      .rg-name {
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        font-size: 13px;
        line-height: 1.35;
        color: #111827;
        white-space: normal;
      }
      .rg-pill-dept {
        display: inline-flex;
        align-items: center;
        padding: 2px 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 600;
        color: #4b5563;
        background: #f3f4f6;
        border: 1px solid #e5e7eb;
        white-space: nowrap;
      }
      .rg-owner {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .rg-owner-avatar {
        flex-shrink: 0;
        width: 28px;
        height: 28px;
        border-radius: 999px;
        background: linear-gradient(145deg, #e0e7ff, #c7d2fe);
        color: #3730a3;
        font-size: 10px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .rg-owner-name {
        font-size: 13px;
        color: #111827;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .rg-date {
        font-size: 12px;
        color: #374151;
      }
      .rg-plain {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 13px;
      }
      .rg-cell--empty {
        color: #9ca3af;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridCellPresenterComponent {
  readonly value = input<unknown>(undefined);
  readonly column = input.required<ColumnDef>();

  readonly formatted = computed(() => formatCellValue(this.value(), this.column()));

  readonly kind = computed(() => inferKind(this.column()));

  readonly riskLabel = computed(() => riskTypeLabel(this.value()));

  readonly riskChipTone = computed(() => parseRiskTone(this.value()));

  readonly ratingLbl = computed(() => ratingLabel(this.value()));

  readonly ratingChipTone = computed(() => parseRatingTone(this.value()));

  readonly initials = computed(() => ownerInitials(this.value()));
}
