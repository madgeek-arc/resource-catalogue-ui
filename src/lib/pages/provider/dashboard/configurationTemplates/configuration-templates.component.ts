import {Component, DestroyRef, Injector, OnInit, ViewChild, isDevMode, ViewChildren, QueryList} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute} from '@angular/router';
import {ConfigService} from "../../../../services/config.service";
import {environment} from '../../../../../environments/environment';
import {InteroperabilityRecord, ResourceInteroperabilityRecord} from "../../../../domain/eic-model";
import {AuthenticationService} from "../../../../services/authentication.service";
import {ServiceProviderService} from "../../../../services/service-provider.service";
import {GuidelinesService} from "../../../../services/guidelines.service";
import {SurveyComponent} from "../../../../../dynamic-catalogue/pages/dynamic-form/survey.component";
import {Model} from "../../../../../dynamic-catalogue/domain/dynamic-form-model";
import {FormGroup} from "@angular/forms";
import { forkJoin, of } from 'rxjs';
import {catchError, switchMap, map, finalize} from 'rxjs/operators';
import {ServiceExtensionsService} from "../../../../services/service-extensions.service";
import UIkit from 'uikit';
import {pidHandler} from "../../../../shared/pid-handler/pid-handler.service";

@Component({
    selector: 'app-monitoring-info',
    templateUrl: './configuration-templates.component.html',
    standalone: false
})

export class ConfigurationTemplatesComponent implements OnInit {
  @ViewChildren('survey') children!: QueryList<SurveyComponent>;
  model: Model = null;
  payloadAnswer: object = null;
  templates: any = null; // stores templates found for a specific guideline
  formModels: Record<string, any> = {}; // stores each template's form model
  answersByTemplateId: { [templateId: string]: any } = {}; // Store answers by template ID
  // The system fields (id, resourceId, configurationTemplateId, nodePID) are not part of the form model.
  // They are kept here and merged back into the flat instance on save.
  systemFieldsByTemplateId: { [templateId: string]: any } = {};

  protected readonly isDevMode = isDevMode;

  serviceORresource = environment.serviceORresource;
  // projectMail = environment.projectMail;
  showLoader = false;
  ready = false;
  hasChanges = false;
  // serviceId: string = null;
  // datasourceId: string = null;
  resourceId: string = null;
  guidelineId: string = null;
  currentResourceGuideline: InteroperabilityRecord;
  displayMessage = '';
  errorMessage = '';
  loadingMessage = '';
  saveMessageMap: { [templateId: string]: string } = {};

  constructor(protected injector: Injector,
              protected authenticationService: AuthenticationService,
              protected serviceProviderService: ServiceProviderService,
              protected guidelinesService: GuidelinesService,
              protected serviceExtensionsService: ServiceExtensionsService,
              protected route: ActivatedRoute,
              protected config: ConfigService,
              public pidHandler: pidHandler,
              private destroyRef: DestroyRef
  ) {}

  ngOnInit() {
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.guidelineId = params['guidelineId'];
      this.ngOnInitWorkaround();
    });
  }

  ngOnInitWorkaround() {
    this.resetVariables();
    const serviceId = this.route.parent.snapshot.paramMap.get('resourceId');
    const datasourceId = this.route.parent.snapshot.paramMap.get('datasourceId');
    this.resourceId = serviceId || datasourceId;
    this.showLoader = true;

    this.guidelinesService.getInteroperabilityRecordById(this.guidelineId, true).subscribe(
      res => this.currentResourceGuideline = res,
      err => console.log(err)
    )

    this.guidelinesService.getTemplatesForGuideline(this.guidelineId).pipe(
      switchMap(response => {
        if (!response.results?.length) {
          this.displayMessage = 'No templates found for this guideline.';
          return of([]); // early exit: no templates
        }

        this.templates = response.results;
        this.displayMessage = '';

        const templateIds = this.templates.map(t => t.id);
        // const modelIds = templateIds.map(id => this.transformToModelId(id));

        const allTemplateCalls = templateIds.map((templateId) => {

          // 1. Fetch the form model
          return this.serviceProviderService.getFormModelByConfigurationTemplateId(templateId).pipe(
              catchError(err => {
                console.error(`Model fetch error for ${templateId}`, err);
                this.formModels[templateId] = null;
                return of(null);
              }),

              switchMap(model => {
                this.formModels[templateId] = this.withUniqueSectionIds(model, templateId);

                if (!model) {
                  return of(null); // Skip instance fetch if model failed
                }
                // 2. Fetch the instance
                return this.guidelinesService.getInstanceOfTemplate(this.resourceId, templateId).pipe(
                    catchError(err => {
                      console.error(`Instance fetch error for ${templateId}`, err);
                      return of(null);
                    }),

                    map(instance => {
                      const fixed = instance?.id ? {
                        id: instance.id,
                        resourceId: instance.resourceId,
                        configurationTemplateId: instance.configurationTemplateId,
                        nodePID: instance.nodePID
                      } : {
                        resourceId: decodeURIComponent(this.resourceId),
                        configurationTemplateId: templateId,
                        nodePID: this.config.getProperty('nodePidFixed') ? this.config.getProperty('nodePid') : null
                      };
                      this.systemFieldsByTemplateId[templateId] = fixed;
                      this.answersByTemplateId[templateId] = this.buildAnswer(model, instance?.id ? (instance.payload ?? {}) : fixed);
                      if (instance?.id) {
                        this.payloadAnswer = this.answersByTemplateId[templateId];
                      }

                      return true;
                    })
                  );
              })
            );
        });

        // Wait for all model + instance pairs to complete
        return forkJoin(allTemplateCalls);
      }),
      finalize(() => {
        this.showLoader = false; // fallback guarantee
      })
    ).subscribe({
      next: () => {
        this.ready = true; // ready to render forms
        this.showLoader = false;
        console.log('All templates and instances processed.');
      },
      error: (err) => {
        console.error('Unhandled error during initialization', err);
        this.ready = true; // still mark as ready to avoid hanging
        this.showLoader = false;
      }
    });
  }

  // transformToModelId(templateId: string): string {
  //   return 'm-b-' + templateId.replace('/', '-'); //todo: could simplify ids and remove this
  // }

  resetVariables() {
    this.ready = false;
    this.hasChanges = false;
    this.currentResourceGuideline = null;
    this.displayMessage = '';
    this.errorMessage = '';
    this.templates = null;
    this.formModels = {};
    this.answersByTemplateId = {};
    this.systemFieldsByTemplateId = {};
  }

  // Every template model has the same section id ('configurationTemplateInstance'). The form builds DOM ids and the
  // tab switcher selector from it ('side-tab-<id>', '<id>-tab<n>'), so with several templates on one page the
  // PREVIOUS/NEXT buttons and tab clicks of one form act on the first form's elements. The models are only
  // displayed here, never saved, so give each template's sections an id that is unique on the page.
  withUniqueSectionIds(model: any, templateId: string): any {
    if (!model?.sections) return model;
    const suffix = templateId.replace(/[^A-Za-z0-9_-]/g, '_');
    model.sections.forEach((section: any) => section.id = `${section.id}-${suffix}`);
    return model;
  }

  // The user's fields are stored under the instance's 'payload'. Sections/subsections only group fields in the UI, and
  // the form has one form group per top-level section, so the payload is offered to every section group
  // (patchValue ignores keys a group has no control for).
  buildAnswer(model: Model, instance: any): any {
    const answer = {};
    for (const section of model?.sections ?? []) {
      answer[section.name] = {...instance};
    }
    return {answer};
  }

  saveForm(submittedEvent: any, templateId: string): void {
    const myFormGroup: FormGroup = submittedEvent;
    const fixed = this.systemFieldsByTemplateId[templateId];
    // merge the user fields of all section groups, system fields always win
    const userFields = Object.assign({}, ...Object.values(submittedEvent.value ?? {}));
    const cti = {...userFields, ...fixed};
    const isUpdate = !!cti.id;

    this.guidelinesService.saveConfigurationTemplateInstance(cti).subscribe({
      next: (savedInstance: any) => {
        this.systemFieldsByTemplateId[templateId] = {
          id: savedInstance.id,
          resourceId: savedInstance.resourceId,
          configurationTemplateId: savedInstance.configurationTemplateId,
          nodePID: savedInstance.nodePID
        };
        // patch every section group with the saved user fields
        for (const sectionName of Object.keys(myFormGroup.controls)) {
          myFormGroup.controls[sectionName].patchValue(savedInstance.payload ?? {}); // not get(): a section name may contain dots
        }
        this.saveMessageMap[templateId] = isUpdate ? 'Updated successfully!' : 'Saved successfully!';
        setTimeout(() => this.saveMessageMap[templateId] = '', 5000);
      },
      error: (err) => {
        this.saveMessageMap[templateId] = (isUpdate ? 'Update failed. ' : 'Save failed. ') + (err.error?.detail ?? '');
        setTimeout(() => this.saveMessageMap[templateId] = '', 5000);
        console.error(`Failed to save template instance for ${templateId}`, err);
      }
    });
  }

  confirmDelete(templateId: string): void {
    const instanceId = this.systemFieldsByTemplateId[templateId]?.id;
    if (!instanceId) return;
    UIkit.modal.confirm(
      `You are about to delete the configuration template instance <strong>${instanceId}</strong>.<br><br>Are you sure?`
    ).then(() => this.deleteInstance(templateId, instanceId), () => {});
  }

  deleteInstance(templateId: string, instanceId: string): void {
    this.guidelinesService.deleteConfigurationTemplateInstance(instanceId).subscribe({
      next: () => {
        // reload so the template is shown again as an empty form
        this.ngOnInitWorkaround();
        this.saveMessageMap[templateId] = 'Deleted successfully!';
        setTimeout(() => this.saveMessageMap[templateId] = '', 5000);
      },
      error: (err) => {
        this.saveMessageMap[templateId] = 'Delete failed. ' + (err.error?.detail ?? '');
        setTimeout(() => this.saveMessageMap[templateId] = '', 5000);
        console.error(`Failed to delete template instance ${instanceId}`, err);
      }
    });
  }

}
