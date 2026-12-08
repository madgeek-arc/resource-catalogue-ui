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
import {hasUsage, usageTotalsChart, usageErrorMessage} from '../usage-charts';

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
  serviceUsageOptions: any = null;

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

    this.resourceService.getServiceUsage(this.service.id).subscribe(
      usage => this.serviceUsageOptions = hasUsage(usage) ? usageTotalsChart('Views of ' + this.service.name, usage) : null,
      err => {
        this.errorMessage = usageErrorMessage('service', err);
      }
    );

    this.resourceService.getServiceBundleById(this.service.id).subscribe(
      res => { if (res!=null) this.resourceBundle = res },
      err => {
        this.errorMessage = 'An error occurred while retrieving the history of this service. ' + err.error;
      }
    );
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  handleError(error) {
    this.errorMessage = 'System error retrieving service (Server responded: ' + error + ')';
  }
}
