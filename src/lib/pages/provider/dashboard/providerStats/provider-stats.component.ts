import {Component, OnInit} from '@angular/core';
import {isNullOrUndefined} from '../../../../shared/tools';
import {AuthenticationService} from '../../../../services/authentication.service';
import {ResourceService} from '../../../../services/resource.service';
import {NavigationService} from '../../../../services/navigation.service';
import {ActivatedRoute} from '@angular/router';
import {ServiceProviderService} from '../../../../services/service-provider.service';
import {Provider, ProviderBundle} from '../../../../domain/eic-model';
import {map} from 'rxjs/operators';
import {
  defaultUsageSelection, hasSeries, resolveUsage, UsageSelection, usageErrorMessage, viewsOverTimeChart, viewsPerServiceChart
} from '../usage-charts';
import {environment} from '../../../../../environments/environment';
import {ConfigService} from '../../../../services/config.service';
import * as Highcharts from 'highcharts';

@Component({
    selector: 'app-provider-stats',
    templateUrl: './provider-stats.component.html',
    standalone: false
})

export class ProviderStatsComponent implements OnInit {

  catalogueName: string | null = null;
  serviceORresource = environment.serviceORresource;

  catalogueId: string;
  providerId: string;
  provider: Provider;
  providerBundle: ProviderBundle;
  public errorMessage: string;

  usageSelection: UsageSelection = defaultUsageSelection();
  views: number | null | undefined;
  visits: number | null | undefined;
  providerViewsPerServiceOptions: any = null;
  providerViewsOverTimeOptions: any = null;
  categoriesPerServiceForProvider: any = null;
  domainsPerServiceForProvider: any = null;
  orderTypesPerServiceForProvider: any = null;

  Highcharts: typeof Highcharts = Highcharts;

  constructor(
    public authenticationService: AuthenticationService,
    public resourceService: ResourceService,
    public navigator: NavigationService,
    private route: ActivatedRoute,
    private providerService: ServiceProviderService,
    private config: ConfigService
  ) {
  }

  ngOnInit(): void {
    this.catalogueName = this.config.getProperty('catalogueName');
    this.providerId = this.route.parent.snapshot.paramMap.get('provider');
    this.catalogueId = this.route.parent.snapshot.paramMap.get('catalogueId');
    if (!isNullOrUndefined(this.providerId) && (this.providerId !== '')) {
      this.providerService.getServiceProviderBundleById(this.providerId).subscribe(bundle => {
        this.providerBundle = bundle;
        this.getDataForProvider();
      });
    } else {
      this.providerService.getMyProviders().subscribe(
        res => {
          this.providerId = res[0].id;
          this.providerService.getServiceProviderBundleById(this.providerId).subscribe(bundle => {
            this.providerBundle = bundle;
            this.getDataForProvider();
          });
        },
        err => {
          this.errorMessage = 'An error occurred while retrieving data for this service. ' + err.error;
        }
      );
    }
  }

  getDataForProvider() {

    this.getUsage();

    /* bar charts */
    this.resourceService.getCategoriesPerServiceForProvider(this.providerId).subscribe(
      data => {
        const barChartCategories: string[] = [];
        const barChartData: number[] = [];
        for (let i = 0; i < Object.keys(data).length; i++) {
          const str = (Object.values(data[i])[0]).toString();
          const key = str.substring(str.lastIndexOf('-') + 1).replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
          barChartCategories.push(key);
          barChartData.push(Object.keys(Object.values(data[i])[1]).length);
        }
        this.setCategoriesPerServiceForProvider(barChartCategories, barChartData);
      },
      err => {
        this.errorMessage = 'An error occurred while retrieving categories for this provider. ' + err.error;
      }
    );

    this.resourceService.getDomainsPerServiceForProvider(this.providerId).subscribe(
      data => {
        const barChartCategories: string[] = [];
        const barChartData: number[] = [];
        for (let i = 0; i < Object.keys(data).length; i++) {
          const str = (Object.values(data[i])[0]).toString();
          const key = str.substring(str.lastIndexOf('-') + 1).replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
          barChartCategories.push(key);
          barChartData.push(Object.keys(Object.values(data[i])[1]).length);
        }
        this.setDomainsPerServiceForProvider(barChartCategories, barChartData);
      },
      err => {
        this.errorMessage = 'An error occurred while retrieving domains for this provider. ' + err.error;
      }
    );

    this.resourceService.getOrderTypesPerServiceForProvider(this.providerId).subscribe(
      data => {
        const barChartCategories: string[] = [];
        const barChartData: number[] = [];
        for (let i = 0; i < Object.keys(data).length; i++) {
          const str = (Object.values(data[i])[0]).toString();
          const key = str.substring(str.lastIndexOf('-') + 1).replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
          barChartCategories.push(key);
          barChartData.push(Object.keys(Object.values(data[i])[1]).length);
        }
        this.setOrderTypesPerServiceForProvider(barChartCategories, barChartData);
      },
      err => {
        this.errorMessage = 'An error occurred while retrieving order types for this provider. ' + err.error;
      }
    );

  }

  /** One request gives the totals, the per-service figures and the series of the selected range. */
  getUsage() {
    const resolved = resolveUsage(this.usageSelection);
    if (!resolved) {
      return; // an incomplete custom range
    }
    const selection = this.usageSelection;
    this.resourceService.getProviderUsage(this.providerId, resolved.range).subscribe(
      usage => {
        // ignore a slow response of a selection that is no longer current
        if (selection !== this.usageSelection) {
          return;
        }
        this.errorMessage = null;
        const hasServices = !!usage?.services?.length;
        this.views = usage?.totals?.usage_counts_views;
        this.visits = usage?.totals?.usage_counts_unique_views;
        this.providerViewsPerServiceOptions = hasServices ? viewsPerServiceChart(usage.services) : null;
        this.providerViewsOverTimeOptions = hasSeries(usage?.totals?.series)
          ? viewsOverTimeChart('Views and visits of all services and datasources', usage.totals.series, resolved.interval, resolved.range.end_date) : null;
      },
      err => {
        this.errorMessage = usageErrorMessage('organisation', err);
      }
    );
  }

  onUsageSelectionChange(selection: UsageSelection) {
    this.usageSelection = selection;
    this.getUsage();
  }

  setCategoriesPerServiceForProvider(categories: string[], data: number[]) {
    this.categoriesPerServiceForProvider = {
      chart: {
        type: 'bar',
        height: (3 / 4 * 100) + '%' // 3:4 ratio
      },
      title: {
        text: environment.serviceORresource + ' distribution in categories'
      },
      xAxis: {
        categories: categories,
        title: {
          text: ''
        }
      },
      series: [{
        name: 'Categories',
        color: '#7720b6',
        data: data
      }],
      yAxis: {
        min: 0,
        title: {
          text: 'Number of services'
        },
        labels: {
          overflow: 'justify',
          display: 'none'
        }
      },
      tooltip: {
        valueSuffix: ' services'
      },
      plotOptions: {
        bar: {
          dataLabels: {
            enabled: true
          }
        }
      },
      credits: {
        enabled: false
      }
    };
  }

  setDomainsPerServiceForProvider(categories: string[], data: number[]) {
    this.domainsPerServiceForProvider = {
      chart: {
        type: 'bar',
        height: (3 / 4 * 100) + '%' // 3:4 ratio
      },
      title: {
        text: environment.serviceORresource + ' distribution in scientific domains'
      },
      xAxis: {
        categories: categories,
        title: {
          text: ''
        }
      },
      series: [{
        name: 'Scientific Domains',
        color: '#1326a8',
        data: data
      }],
      yAxis: {
        min: 0,
        title: {
          text: 'Number of services'
        },
        labels: {
          overflow: 'justify',
          display: 'none'
        }
      },
      tooltip: {
        valueSuffix: ' services'
      },
      plotOptions: {
        bar: {
          dataLabels: {
            enabled: true
          }
        }
      },
      credits: {
        enabled: false
      }
    };
  }




  setOrderTypesPerServiceForProvider(categories: string[], data: number[]) {
    this.orderTypesPerServiceForProvider = {
      chart: {
        type: 'bar',
        height: (3 / 4 * 100) + '%' // 3:4 ratio
      },
      title: {
        text: environment.serviceORresource + ' distribution in order types'
      },
      xAxis: {
        categories: categories,
        title: {
          text: ''
        }
      },
      series: [{
        name: 'Order types',
        color: '#298e13',
        data: data
      }],
      yAxis: {
        min: 0,
        title: {
          text: 'Number of services'
        },
        labels: {
          overflow: 'justify',
          display: 'none'
        }
      },
      tooltip: {
        valueSuffix: ' services'
      },
      plotOptions: {
        bar: {
          dataLabels: {
            enabled: true
          }
        }
      },
      credits: {
        enabled: false
      }
    };
  }

}
