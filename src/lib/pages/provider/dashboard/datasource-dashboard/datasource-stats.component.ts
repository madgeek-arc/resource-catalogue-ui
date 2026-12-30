import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {Subscription} from 'rxjs';
import * as Highcharts from 'highcharts';
import {DatasourceBundle} from '../../../../domain/eic-model';
import {DatasourceService} from '../../../../services/datasource.service';
import {NavigationService} from '../../../../services/navigation.service';
import {ResourceService} from '../../../../services/resource.service';
import {
  defaultUsageSelection, hasSeries, resolveUsage, UsageSelection, usageErrorMessage, viewsOverTimeChart
} from '../usage-charts';

@Component({
  selector: 'app-datasource-stats',
  templateUrl: './datasource-stats.component.html',
  standalone: false
})
export class DatasourceStatsComponent implements OnInit, OnDestroy {

  datasourceBundle: DatasourceBundle;
  errorMessage: string;
  private sub: Subscription;

  Highcharts: typeof Highcharts = Highcharts;
  usageSelection: UsageSelection = defaultUsageSelection();
  views: number | null | undefined;
  visits: number | null | undefined;
  viewsOverTimeOptions: any = null;

  constructor(private route: ActivatedRoute,
              private navigator: NavigationService,
              private resourceService: ResourceService,
              private datasourceService: DatasourceService) {
  }

  ngOnInit() {
    this.sub = this.route.parent.params.subscribe(params => {
      this.datasourceService.getDatasourceBundleById(params['datasourceId']).subscribe(
        bundle => {
          this.datasourceBundle = bundle;
          this.getUsage();
        },
        err => {
          if (err.status === 404) {
            this.navigator.go('/404');
          }
          this.errorMessage = 'An error occurred while retrieving data for this datasource. ' + err.error;
        }
      );
    });
  }

  getUsage() {
    const resolved = resolveUsage(this.usageSelection);
    if (!resolved || !this.datasourceBundle) {
      return; // an incomplete custom range
    }
    const selection = this.usageSelection;
    this.resourceService.getDatasourceUsage(this.datasourceBundle.id, resolved.range).subscribe(
      usage => {
        // ignore a slow response of a selection that is no longer current
        if (selection !== this.usageSelection) {
          return;
        }
        this.errorMessage = null;
        this.views = usage?.usage_counts_views;
        this.visits = usage?.usage_counts_unique_views;
        this.viewsOverTimeOptions = hasSeries(usage?.series)
          ? viewsOverTimeChart('Views and visits of ' + this.datasourceBundle.datasource.name, usage.series, resolved.interval, resolved.range.end_date) : null;
      },
      err => {
        this.errorMessage = usageErrorMessage('datasource', err);
      }
    );
  }

  onUsageSelectionChange(selection: UsageSelection) {
    this.usageSelection = selection;
    this.getUsage();
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}
