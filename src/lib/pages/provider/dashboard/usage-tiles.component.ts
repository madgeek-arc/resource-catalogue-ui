import {Component, Input} from '@angular/core';
import {DecimalPipe} from '@angular/common';
import {NOT_TRACKED_HELP, UsageSubject, UsageTexts, usageTexts} from './usage-charts';

/** The views and visits of the selected range. A short caption each, the full description on hover. */
@Component({
  selector: 'app-usage-tiles',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    <div class="uk-grid uk-child-width-1-2@s uk-grid-small" data-uk-grid>
      <div>
        <div class="uk-card uk-card-default uk-card-body uk-card-small" [title]="texts.viewsHelp">
          <div class="uk-text-meta">Views <span class="uk-text-muted" style="cursor: help">ⓘ</span></div>
          <div class="uk-heading-small uk-margin-remove" [title]="views === null || views === undefined ? notTrackedHelp : ''">
            {{ views === null || views === undefined ? '–' : (views | number) }}
          </div>
          <div class="uk-text-small uk-text-muted">{{texts.viewsCaption}}</div>
        </div>
      </div>
      <div>
        <div class="uk-card uk-card-default uk-card-body uk-card-small" [title]="texts.visitsHelp">
          <div class="uk-text-meta">Visits <span class="uk-text-muted" style="cursor: help">ⓘ</span></div>
          <div class="uk-heading-small uk-margin-remove" [title]="visits === null || visits === undefined ? notTrackedHelp : ''">
            {{ visits === null || visits === undefined ? '–' : (visits | number) }}
          </div>
          <div class="uk-text-small uk-text-muted">{{texts.visitsCaption}}</div>
        </div>
      </div>
    </div>
  `
})
export class UsageTilesComponent {
  @Input() views: number | null | undefined;
  @Input() visits: number | null | undefined;
  /** What the numbers are about; an organisation's are sums over its services and datasources. */
  @Input() set subject(subject: UsageSubject) {
    this.texts = usageTexts(subject);
  }

  texts: UsageTexts = usageTexts('service');
  notTrackedHelp = NOT_TRACKED_HELP;
}
