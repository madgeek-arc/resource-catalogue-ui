import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {Subscription} from 'rxjs';
import {Service, ServiceBundle} from '../../../../domain/eic-model';
import {AuthenticationService} from '../../../../services/authentication.service';
import {NavigationService} from '../../../../services/navigation.service';
import {ResourceService} from '../../../../services/resource.service';
import {ServiceProviderService} from '../../../../services/service-provider.service';
import {environment} from '../../../../../environments/environment';
import {ConfigService} from '../../../../services/config.service';
import * as Highcharts from 'highcharts';
import {
  defaultUsageSelection, hasSeries, resolveUsage, UsageSelection, usageErrorMessage, viewsOverTimeChart
} from '../usage-charts';

@Component({
    selector: 'app-service-stats',
    templateUrl: './service-stats.component.html',
    standalone: false
})
export class ServiceStatsComponent implements OnInit, OnDestroy {

  catalogueName: string | null = null;
  serviceORresource = environment.serviceORresource;

  public service: Service;
  public errorMessage: string;
  private sub: Subscription;

  Highcharts: typeof Highcharts = Highcharts;
  usageSelection: UsageSelection = defaultUsageSelection();
  views: number | null | undefined;
  visits: number | null | undefined;
  serviceViewsOverTimeOptions: any = null;

  resourceBundle: ServiceBundle;
  catalogueId: string = null;

  constructor(private route: ActivatedRoute,
              private navigator: NavigationService,
              private resourceService: ResourceService,
              private authenticationService: AuthenticationService,
              private providerService: ServiceProviderService,
              private config: ConfigService) {
  }

  ngOnInit() {
    this.catalogueName = this.config.getProperty('catalogueName');
    this.catalogueId = this.route.parent.snapshot.paramMap.get('catalogueId');
    // this.sub = this.route.params.subscribe(params => {
    this.sub = this.route.parent.params.subscribe(params => {
      this.resourceService.getService(params['resourceId']).subscribe(service => {
          this.service = <Service>service;
          this.getDataForService();

        },
        err => {
          if (err.status === 404) {
            this.navigator.go('/404');
          }
          this.errorMessage = 'An error occurred while retrieving data for this service. ' + err.error;
        }
      );
    });
  }

  getDataForService() {

    this.getViewsOverTime();

    this.resourceService.getServiceBundleById(this.service.id).subscribe(
      res => { if (res!=null) this.resourceBundle = res },
      err => {
        this.errorMessage = 'An error occurred while retrieving the history of this service. ' + err.error;
      }
    );
  }

  getViewsOverTime() {
    const resolved = resolveUsage(this.usageSelection);
    if (!resolved) {
      return; // an incomplete custom range
    }
    const selection = this.usageSelection;
    this.resourceService.getServiceUsage(this.service.id, resolved.range).subscribe(
      usage => {
        // ignore a slow response of a selection that is no longer current
        if (selection !== this.usageSelection) {
          return;
        }
        this.errorMessage = null;
        this.views = usage?.usage_counts_views;
        this.visits = usage?.usage_counts_unique_views;
        this.serviceViewsOverTimeOptions = hasSeries(usage?.series)
          ? viewsOverTimeChart('Views and visits of ' + this.service.name, usage.series, resolved.interval, resolved.range.end_date) : null;
      },
      err => {
        this.errorMessage = usageErrorMessage('service', err);
      }
    );
  }

  onUsageSelectionChange(selection: UsageSelection) {
    this.usageSelection = selection;
    this.getViewsOverTime();
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  handleError(error) {
    this.errorMessage = 'System error retrieving service (Server responded: ' + error + ')';
  }
}
