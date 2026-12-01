import {Component, inject, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import { FormBuilderComponent } from '../../../../../dynamic-catalogue/pages/form-builder/form-builder.component';
import { DynamicCatalogueService } from '../../../../../dynamic-catalogue/services/dynamic-catalogue.service';
import {GuidelinesService} from "../../../../services/guidelines.service";
import {FormBuilderService} from "../../../../../dynamic-catalogue/services/form-builder.service";

declare let UIkit: any;

@Component({
  standalone: true,
  imports: [FormBuilderComponent],
  template:
    '<h1 style="margin-left: 12px;">Configuration Template Form Builder</h1>' +
    '<app-form-builder [customActions]="true" [singleSection]="true" (saveAction)="saveMethod($event)" [backDestination]="backDestination"></app-form-builder>'
})
export class ConfigurationTemplateFormBuilderComponent implements OnInit {
  private dynamicCatalogueService = inject(DynamicCatalogueService);
  private guidelinesService = inject(GuidelinesService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private readonly formBuilderService = inject(FormBuilderService);

  guidelineId!: string;
  // id of the model being edited; null when creating. The 'Model id' input of the builder must not change it.
  existingModelId: string | null = null;
  backDestination!: string;
  isSaving = false;

  ngOnInit() {
    this.guidelineId = this.route.snapshot.paramMap.get('guidelineId')!;
    // backDestination goes through navigateByUrl, which decodes the URL string, so the already-encoded id must be encoded once more to reach %252F
    this.backDestination = '/guidelines/'+encodeURIComponent(this.guidelineId)+'/configuration-templates-management';

    const id = this.route.snapshot.paramMap.get('id');
    if (id) { // on edit
      this.loadExistingTemplate(id);
    } else { // on create new
      this.loadBaseTemplate();
    }
  }

  loadExistingTemplate(id :string): void {
    this.guidelinesService.getExistingTemplate(id).subscribe({
      next: (template) => {
        this.existingModelId = template.id;
        this.formBuilderService.setModel(template);
      },
      error: (err) => {
        console.error('Failed to load template', err.error.detail);
      }
    });
  }

  loadBaseTemplate(): void {
    this.guidelinesService.getBaseTemplate().subscribe({
      next: (template) => {
        this.formBuilderService.setModel(template);
      },
      error: (err) => {
        console.error('Failed to load base template', err.error.detail);
      }
    });
  }

  private plainText(html: string): string {
    return (html ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
  }

  private notify(message: string) {
    UIkit.notification.closeAll();
    UIkit.notification({message, status: 'danger', pos: 'top-center', timeout: 5000});
  }

  // camelCase key from a field label: '<p>Classification Field 1</p>' -> 'classificationField1'
  private toFieldName(label: string, fallback: string): string {
    const words = this.plainText(label)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // drop diacritics
      .replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
    let name = words.map((w, i) => i === 0 ? w.charAt(0).toLowerCase() + w.slice(1) : w.charAt(0).toUpperCase() + w.slice(1)).join('');
    if (!name) name = 'field' + fallback;
    if (/^[0-9]/.test(name)) name = 'f' + name;
    return name;
  }

  // The field name is the key of the value in the saved instance. The builder names new fields after their
  // numeric id, so give those a name derived from the label. Names already assigned (name != id) are kept,
  // otherwise renaming a label would change the key of data that is already stored.
  private static readonly RESERVED_FIELD_NAMES = ['id', 'resourceId', 'configurationTemplateId', 'nodePID', 'catalogueId'];

  private assignFieldNames(model: any) {
    const reserved = ConfigurationTemplateFormBuilderComponent.RESERVED_FIELD_NAMES;
    const fields: any[] = [];
    const renamed: { [fieldId: string]: string } = {};
    const used = new Set<string>(reserved);

    // top-level keys are shared by all (sub)sections; composite children are keyed inside their parent
    const collect = (section: any) => {
      (section.fields ?? []).forEach((f: any) => fields.push(f));
      (section.subSections ?? []).forEach(collect);
    };
    (model.sections ?? []).forEach(collect);
    fields.filter(f => f.name && f.name !== f.id).forEach(f => used.add(f.name));

    const unique = (base: string, taken: Set<string>) => {
      let candidate = base, n = 2;
      while (taken.has(candidate)) candidate = base + n++;
      taken.add(candidate);
      return candidate;
    };

    fields.filter(f => !f.name || f.name === f.id).forEach(f => {
      renamed[f.id] = f.name = unique(this.toFieldName(f.label?.text, f.id), used);
    });

    const nameChildren = (parent: any) => {
      const taken = new Set<string>((parent.subFields ?? []).filter((c: any) => c.name && c.name !== c.id).map((c: any) => c.name));
      (parent.subFields ?? []).forEach((c: any) => {
        if (!c.name || c.name === c.id) renamed[c.id] = c.name = unique(this.toFieldName(c.label?.text, c.id), taken);
        nameChildren(c);
      });
    };
    fields.forEach(nameChildren);

    // dependsOn keeps a copy of the name of the field it points to
    const syncDependsOn = (f: any) => {
      const dep = f.form?.dependsOn;
      if (dep?.id && renamed[dep.id]) dep.name = renamed[dep.id];
      (f.subFields ?? []).forEach(syncDependsOn);
    };
    fields.forEach(syncDependsOn);
  }

  // mirrors the backend validation so that the user is told what to fix instead of only the server logs
  private findFieldNameError(model: any): string | null {
    const reserved = ConfigurationTemplateFormBuilderComponent.RESERVED_FIELD_NAMES;
    const seen = new Set<string>();
    let error: string | null = null;
    const visit = (section: any) => {
      (section.fields ?? []).forEach((f: any) => {
        if (error) return;
        const name = f.name ?? f.id;
        if (reserved.includes(name)) {
          error = `Field name '${name}' is reserved and cannot be used. Reserved names: ${reserved.join(', ')}.`;
        } else if (seen.has(name)) {
          error = `Field name '${name}' is used more than once. Field names must be unique across all sections and subsections.`;
        }
        seen.add(name);
      });
      (section.subSections ?? []).forEach(visit);
    };
    (model.sections ?? []).forEach(visit);
    return error;
  }

  saveMethod(data: any) {
    if (this.isSaving) return; //prevent double saves

    if (!this.plainText(data?.name)) {
      this.notify('Title is required. Open "General settings" to set it.');
      return;
    }
    if (!this.plainText(data?.description)) {
      this.notify('Description is required. Open "General settings" to set it.');
      return;
    }
    // the backend reads the instance under the name of the model's single section, so users cannot rename it
    if (data.sections?.length === 1) data.sections[0].name = 'configurationTemplateInstance';
    this.assignFieldNames(data);

    const nameError = this.findFieldNameError(data);
    if (nameError) {
      this.notify(nameError);
      return;
    }

    this.isSaving = true;

    // the model id is always generated by the backend on create and fixed on edit,
    // whatever was typed in the builder's 'Model id' input
    const isEdit = !!this.existingModelId;
    data.id = this.existingModelId;

    this.guidelinesService.saveModel(data, isEdit, this.guidelineId)
      .subscribe({
        next: () => {
          this.router.navigate([`/guidelines/${this.guidelineId}/configuration-templates-management`]);
        },
        error: (err) => {
          console.log('Failed:', err.error?.detail);
          this.notify(err.error?.detail || err.error?.message || 'Saving the configuration template failed.');
          this.isSaving = false;
        }
      });
  }

}
