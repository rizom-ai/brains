/** @jsxImportSource react */
import type { ReactElement } from "react";
import { GROUPING_DEFINITIONS_TYPE } from "../../src/grouping-definitions-contract";
import type { FieldDescriptor } from "./api";
import type { StudioAppViewProps } from "./app-view-props";
import { editorDocumentKey } from "./editor-workflow";
import { Field, FieldAssistControls } from "./entity-fields";
import { isFieldVisible } from "./field-visibility";
import type { StudioAppModel } from "./studio-app-model";
import { editorLayoutStyles as layout } from "./studio-editor-layout.styles";
import { editorClassName as editorClass } from "./studio-editor.styles";
import { StudioGroupingDefinitionsField } from "./studio-grouping-definitions-field";
import { StudioStatus } from "./studio-status";
import { StudioSystemFields } from "./studio-system-fields";
import { headingTitleField } from "./heading-title";
import { AtPath, TranslatableFields } from "./translation-mode";
import { SectionReferenceValue } from "./section-reference";
import { FormEditor } from "./form-editor";
import { FORM_TYPE } from "./form-model";

/** The editor's property fields: system-designed or one row per field. */
export function StudioEditorFields(
  props: StudioAppViewProps & { model: StudioAppModel },
): ReactElement {
  const { editor, dispatchEditor, fieldAssist } = props;
  const { mode, draft, body } = editor;
  const {
    entitySchema,
    presentation,
    selectedEntityType,
    groupingFields,
    groupingVocabularies,
    systemDesign,
    canEdit,
    canAssist,
    fieldIssues,
  } = props.model;
  const documentKey = editorDocumentKey(selectedEntityType, mode);
  const headingTitle = headingTitleField(entitySchema, presentation);
  const assistAvailable =
    canAssist && entitySchema.hasBody && body.trim().length > 0;
  // A model never sees a closed list, so it could only propose values the
  // save would refuse.
  const assistFor = (descriptor: FieldDescriptor): ReactElement | null =>
    assistAvailable && !groupingVocabularies[descriptor.name]?.values ? (
      <FieldAssistControls
        descriptor={descriptor}
        state={fieldAssist.of(descriptor.name)}
        onRun={(variant) => fieldAssist.run(variant, descriptor.name)}
        onApply={() => fieldAssist.apply(descriptor.name)}
        onDiscard={() => fieldAssist.discard(descriptor.name)}
      />
    ) : null;
  const onFieldChange = (descriptor: FieldDescriptor, raw: unknown): void =>
    dispatchEditor({ type: "fieldChanged", descriptor, raw });
  const definitions = selectedEntityType === GROUPING_DEFINITIONS_TYPE;
  // A translated site text shows its default language's text beside it.
  const reference = mode.kind === "edit" ? mode.entity.reference : undefined;

  return (
    <TranslatableFields
      key={documentKey}
      fields={entitySchema.fields}
      draft={draft}
      versions={editor.versions}
      onVersionChange={(language, texts) =>
        dispatchEditor({ type: "versionChanged", language, texts })
      }
      errors={editor.save.kind === "error" ? editor.save.versions : undefined}
    >
      {(translating) => (
        <fieldset
          className={editorClass("", layout.fields)}
          disabled={!canEdit}
        >
          {systemDesign ? (
            <>
              {definitions &&
                (entitySchema.groupingDefinitions ? (
                  <StudioGroupingDefinitionsField
                    editor={editor}
                    schema={entitySchema.groupingDefinitions}
                    readOnly={!canEdit}
                    dispatch={dispatchEditor}
                  />
                ) : (
                  <StudioStatus tone="error">
                    Grouping definitions are unavailable. Reload before editing.
                  </StudioStatus>
                ))}
              <StudioSystemFields
                vocabularies={groupingVocabularies}
                literalFields={groupingFields}
                suggestions={props.groupingSuggestions}
                fields={
                  definitions
                    ? entitySchema.fields.filter(
                        (field) => field.name !== "groupings",
                      )
                    : entitySchema.fields
                }
                draft={draft}
                title={
                  presentation === "document" ? "" : systemDesign.fieldsTitle
                }
                readOnly={!canEdit}
                issues={fieldIssues}
                onChange={onFieldChange}
                renderAssist={translating ? undefined : assistFor}
              />
            </>
          ) : selectedEntityType === FORM_TYPE ? (
            // A form is edited as the test it is, part by part.
            <FormEditor
              fields={entitySchema.fields}
              draft={draft}
              readOnly={!canEdit}
              issues={fieldIssues}
              onChange={onFieldChange}
            />
          ) : (
            entitySchema.fields
              .filter((descriptor) => isFieldVisible(descriptor, draft))
              // A document's heading edits its title; its translation is
              // written with the other texts.
              .filter(
                (descriptor) => translating || descriptor !== headingTitle,
              )
              .map((descriptor) => (
                <div
                  key={`${documentKey}:${descriptor.name}`}
                  data-studio-field-assist=""
                >
                  <AtPath segment={descriptor.name}>
                    <Field
                      readOnly={
                        !canEdit ||
                        // Publishing moves the status; the field only shows it.
                        (descriptor.name === "status" &&
                          props.model.lifecycleWorkspace !== undefined)
                      }
                      vocabulary={groupingVocabularies[descriptor.name]}
                      literalList={groupingFields.includes(descriptor.name)}
                      suggestions={props.groupingSuggestions?.[descriptor.name]}
                      descriptor={descriptor}
                      issues={fieldIssues}
                      value={draft[descriptor.name]}
                      onChange={(raw) => onFieldChange(descriptor, raw)}
                    />
                  </AtPath>
                  {reference && (
                    <SectionReferenceValue
                      descriptor={descriptor}
                      reference={reference}
                    />
                  )}
                  {!translating && assistFor(descriptor)}
                </div>
              ))
          )}
          {entitySchema.format === "raw" && (
            <StudioStatus>
              Change who can read this note here. Switch to Markdown to see the
              full file.
            </StudioStatus>
          )}
        </fieldset>
      )}
    </TranslatableFields>
  );
}
