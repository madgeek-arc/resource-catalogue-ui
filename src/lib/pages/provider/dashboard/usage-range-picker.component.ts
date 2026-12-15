import {Component, EventEmitter, Input, Output} from '@angular/core';
import {
  USAGE_GRANULARITIES, USAGE_PRESETS, UsageGranularity, UsagePreset, UsageSelection
} from './usage-charts';

/** Range and granularity controls of the usage statistics. Emits a new selection on every change. */
@Component({
  selector: 'app-usage-range-picker',
  standalone: true,
  template: `
    <div class="uk-flex uk-flex-wrap uk-flex-middle uk-flex-right" style="gap: 12px">
      <select class="uk-select uk-width-auto" title="Time range" (change)="onPreset($event)">
        @for (preset of presets; track preset.value) {
          <option [value]="preset.value" [selected]="preset.value === selection.preset">{{preset.label}}</option>
        }
      </select>
      @if (selection.preset === 'custom') {
        <input type="date" class="uk-input uk-width-auto" title="First day" [value]="selection.start" [max]="selection.end || today"
               (change)="onDate('start', $event)">
        <span>to</span>
        <input type="date" class="uk-input uk-width-auto" title="Last day" [value]="selection.end" [min]="selection.start" [max]="today"
               (change)="onDate('end', $event)">
      }
      <select class="uk-select uk-width-auto" title="Period of the chart over time" (change)="onGranularity($event)">
        @for (granularity of granularities; track granularity.value) {
          <option [value]="granularity.value" [selected]="granularity.value === selection.granularity">{{granularity.label}}</option>
        }
      </select>
    </div>
  `
})
export class UsageRangePickerComponent {
  @Input({required: true}) selection: UsageSelection;
  @Output() selectionChange = new EventEmitter<UsageSelection>();

  presets = USAGE_PRESETS;
  granularities = USAGE_GRANULARITIES;
  today = new Date().toISOString().substring(0, 10);

  onPreset(event: Event) {
    this.selectionChange.emit({...this.selection, preset: (event.target as HTMLSelectElement).value as UsagePreset});
  }

  onGranularity(event: Event) {
    this.selectionChange.emit({...this.selection, granularity: (event.target as HTMLSelectElement).value as UsageGranularity});
  }

  onDate(which: 'start' | 'end', event: Event) {
    this.selectionChange.emit({...this.selection, [which]: (event.target as HTMLInputElement).value});
  }
}
