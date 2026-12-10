"use client";

import { Calendar, Clock, Hash, List, TextCursorInput, Timer, Trash2 } from "lucide-react";
import {
  changeExtractionType, durationUnits, editorToFields, extractionFieldsSchema, extractionTypes,
  fieldsToEditor, validateExtractionEditor, type ExtractionEditorField,
} from "@/lib/extraction";
import { EditorField, StructuredEditor } from "@/components/system-one/structured-editor";

const types = {
  text: { label: "Text", icon: TextCursorInput, help: "Exact text spans from the state. Image text is a transcription guess, not a state value." },
  number: { label: "Number", icon: Hash, help: "A numeric value, optionally rounded or converted to a compatible unit. Currencies are never converted." },
  duration: { label: "Duration", icon: Timer, help: "A duration in the selected unit. Months are 30 days; years are 365 days." },
  date: { label: "Date", icon: Calendar, help: "An ISO date. The reference date anchors relative dates and dates without a year." },
  time: { label: "Time", icon: Clock, help: "An ISO time without a time zone." },
  datetime: { label: "Datetime", icon: Calendar, help: "An ISO date and time; time zones are dropped." },
  list: { label: "List", icon: List, help: "A list of text, numbers, or dates. Missing lists return [], never null." },
};

export function ExtractionFieldEditor({ value, defaults, disabled, onChange, onValidityChange }: {
  value: ExtractionEditorField[]; defaults: ExtractionEditorField[]; disabled: boolean;
  onChange: (fields: ExtractionEditorField[]) => void; onValidityChange: (valid: boolean) => void;
}) {
  return (
    <StructuredEditor title="Extraction Fields" noun="fields" value={value} defaults={defaults}
      onChange={onChange} onValidityChange={onValidityChange} disabled={disabled} maxFields={64}
      customized={JSON.stringify(value) !== JSON.stringify(defaults)} validate={validateExtractionEditor}
      serialize={fields => ({ fields: editorToFields(fields) })}
      parse={text => {
        const envelope = JSON.parse(text);
        const fields = extractionFieldsSchema.parse(envelope.fields);
        if (Object.keys(envelope).length !== 1) throw new Error("Only the fields property belongs in this editor.");
        return fieldsToEditor(fields);
      }}
      addField={fields => {
        let suffix = fields.length + 1;
        while (fields.some(field => field.name === `new_field_${suffix}`)) suffix++;
        return { name: `new_field_${suffix}`, type: "text" as const };
      }}
      note="Fields describe values to extract, not decision criteria. Instructions are optional; the field name is used when omitted."
      renderField={(field, index, { opened, update, remove }) => {
        const Icon = types[field.type].icon;
        const numeric = field.type === "number" || field.type === "duration" || (field.type === "list" && field.items === "number");
        return (
          <EditorField key={index} name={field.name || "Untitled field"} index={index}
            type={types[field.type].label} icon={<Icon size={15} aria-hidden="true" />}
            opened={opened} className={`extraction-field-${field.type}`}>
            <div className="spec-field-heading">
              <label><span>Field name</span><input aria-label={`Field ${index + 1} name`} maxLength={64}
                value={field.name} disabled={disabled} onChange={event => update({ name: event.target.value })} /></label>
              <button aria-label={`Remove ${field.name}`} disabled={disabled || value.length <= 1} onClick={remove}><Trash2 size={14} /></button>
              <label className="spec-type-select"><span>Type</span><div className="spec-type-control">
                <Icon size={15} aria-hidden="true" /><select aria-label={`Field ${index + 1} type`} value={field.type} disabled={disabled}
                  onChange={event => {
                    const type = extractionTypes.find(type => type === event.target.value);
                    if (type) update({ ...changeExtractionType(field, type),
                      decimals: undefined, integer: undefined, unit: type === "duration" ? "seconds" : undefined,
                      items: type === "list" ? "text" : undefined });
                  }}>{extractionTypes.map(type => <option key={type} value={type}>{types[type].label}</option>)}</select>
              </div></label>
            </div>
            <label className="spec-question"><span>Instructions (optional)</span>
              <textarea aria-label={`Field ${index + 1} instructions`} maxLength={8000} value={field.instructions ?? ""}
                disabled={disabled} placeholder="Use the field name" onChange={event => update({ instructions: event.target.value || undefined })} /></label>
            <p className="spec-type-help">{types[field.type].help}</p>
            <div className="extraction-field-options">
              <label><span>Null threshold</span><input type="number" aria-label={`Field ${index + 1} null threshold`}
                min={0} max={1} step={0.01} value={field.null_threshold ?? 0.5} disabled={disabled}
                onChange={event => update({ null_threshold: event.target.value === "" ? undefined : event.target.valueAsNumber })} /></label>
              {field.type === "list" && <label><span>Item type</span><select aria-label={`Field ${index + 1} items`}
                value={field.items ?? "text"} disabled={disabled} onChange={event => {
                  const items = ["text", "number", "date"].find(items => items === event.target.value);
                  if (items === "text" || items === "number" || items === "date") update({ items, decimals: undefined });
                }}><option value="text">Text</option><option value="number">Number</option><option value="date">Date</option></select></label>}
              {numeric && <label><span>Decimals (optional)</span><input type="number" aria-label={`Field ${index + 1} decimals`}
                min={0} max={6} step={1} value={field.decimals ?? ""} disabled={disabled} placeholder="Automatic"
                onChange={event => update({ decimals: event.target.value === "" ? undefined : event.target.valueAsNumber })} /></label>}
              {(field.type === "number" || field.type === "duration") && <>
                <label><span>Unit (optional)</span>{field.type === "duration"
                  ? <select aria-label={`Field ${index + 1} unit`} value={field.unit ?? "seconds"} disabled={disabled}
                    onChange={event => update({ unit: event.target.value })}>{durationUnits.map(unit => <option key={unit}>{unit}</option>)}</select>
                  : <input aria-label={`Field ${index + 1} unit`} value={field.unit ?? ""} maxLength={80} disabled={disabled}
                    placeholder="g, USD, %" onChange={event => update({ unit: event.target.value || undefined })} />}</label>
                <label><span>Integer output</span><select aria-label={`Field ${index + 1} integer`} value={field.integer === undefined ? "" : String(field.integer)}
                  disabled={disabled} onChange={event => update({ integer: event.target.value === "" ? undefined : event.target.value === "true" })}>
                  <option value="">Automatic</option><option value="true">Yes</option><option value="false">No</option>
                </select></label>
              </>}
            </div>
          </EditorField>
        );
      }} />
  );
}
