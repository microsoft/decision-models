"use client";

import { Box, CircleCheck, Gauge, ListTree, Plus, Trash2 } from "lucide-react";
import {
  changeSpecType, fieldsFromQuestions, sameSpec, specQuestions, systemOneQuestionsSchema, systemOneSpecSchema,
  type SpecFieldInput, type SpecType,
} from "@/lib/system-one-spec";
import { EditorField, StructuredEditor } from "./structured-editor";

export type SpecFieldLock = { type: SpecType; options?: boolean; descriptions?: boolean };

const questionTypes = {
  choice: { label: "Choice", icon: ListTree },
  noul: { label: "Noul", icon: CircleCheck },
  score: { label: "Score", icon: Gauge },
  box: { label: "Box", icon: Box },
};
const SCALAR_TYPES: SpecType[] = ["choice", "noul", "score"];

export function SpecEditor({
  value, defaults, onChange, disabled = false, locks = {}, validate, note,
  onValidityChange, maxQuestions = 8, allowedTypes = SCALAR_TYPES,
}: {
  value: SpecFieldInput[]; defaults: SpecFieldInput[];
  onChange: (value: SpecFieldInput[]) => void; disabled?: boolean;
  locks?: Record<string, SpecFieldLock>; validate?: (value: SpecFieldInput[]) => string | null;
  note?: string; onValidityChange?: (valid: boolean) => void;
  maxQuestions?: number; allowedTypes?: SpecType[];
}) {
  function validationError(fields: SpecFieldInput[]) {
    const parsed = systemOneSpecSchema.safeParse(fields);
    if (!parsed.success) return parsed.error.issues[0]?.message;
    if (fields.length > maxQuestions) return `Provide at most ${maxQuestions} questions.`;
    if (fields.some(field => !allowedTypes.includes(field.type ?? "choice"))) {
      return `This deployment supports only ${allowedTypes.map(type => questionTypes[type].label).join(", ")} questions.`;
    }
    return validate?.(fields);
  }

  function parse(text: string) {
    const envelope = JSON.parse(text);
    const questions = systemOneQuestionsSchema.parse(envelope.questions);
    if (Object.keys(envelope).length !== 1) throw new Error("Only the questions property belongs in this editor.");
    const fields = fieldsFromQuestions(questions);
    for (const [id, lock] of Object.entries(locks)) {
      const field = fields.find(field => field.id === id);
      const previous = value.find(field => field.id === id);
      if (!field || field.type !== lock.type) throw new Error(`${id} must remain a ${lock.type} question.`);
      if (lock.options && previous && JSON.stringify(field.options.map(option => option.label)) !== JSON.stringify(previous.options.map(option => option.label))) {
        throw new Error(`${id} options are bound by the application.`);
      }
      if (lock.descriptions && previous && JSON.stringify(field.options) !== JSON.stringify(previous.options)) {
        throw new Error(`${id} descriptions are generated from the current snapshot.`);
      }
    }
    return fields;
  }

  return (
    <StructuredEditor title="Typed Questions" noun="questions" value={value} defaults={defaults}
      onChange={onChange} onValidityChange={onValidityChange} disabled={disabled} maxFields={maxQuestions}
      customized={!sameSpec(value, defaults)} validate={validationError} parse={parse}
      serialize={fields => ({ questions: specQuestions(fields) })} note={note}
      addField={fields => {
        let suffix = fields.length + 1;
        while (fields.some(field => field.id === `new-question-${suffix}`)) suffix++;
        const type = allowedTypes[0] ?? "choice";
        return { ...changeSpecType({
          id: `new-question-${suffix}`, instructions: "What visible attribute should the model assess?",
          options: [
            { label: "meets-criterion", description: "Describe visible evidence for this option." },
            { label: "needs-attention", description: "Describe visible evidence for this option." },
          ],
        }, type), ...(type === "box" ? { instructions: "Find the main object in `photo`." } : {}) };
      }}
      renderField={(field, index, { opened, update, remove }) => {
        const type = field.type ?? "choice";
        const lock = locks[field.id];
        const QuestionIcon = questionTypes[type].icon;
        return (
          <EditorField key={index} name={field.id || "Untitled question"} index={index}
            type={questionTypes[type].label} icon={<QuestionIcon size={15} aria-hidden="true" />}
            opened={opened} className={`spec-field-${type}`}>
            <div className="spec-field-heading">
              <label><span>Question ID</span><input aria-label={`Question ${index + 1} ID`} value={field.id}
                maxLength={40} disabled={disabled || !!lock} onChange={event => update({ id: event.target.value })} /></label>
              <button aria-label={`Remove ${field.id || `question ${index + 1}`}`} disabled={disabled || value.length <= 1 || !!lock}
                onClick={remove}><Trash2 size={14} /></button>
              <label className="spec-type-select"><span>Type</span><div className="spec-type-control">
                <QuestionIcon size={15} aria-hidden="true" /><select aria-label={`Question ${index + 1} type`}
                  value={type} disabled={disabled || !!lock} onChange={event => {
                    const next = event.target.value;
                    if ((next === "noul" || next === "choice" || next === "score" || next === "box") && allowedTypes.includes(next)) update(changeSpecType(field, next));
                  }}>{allowedTypes.map(type => <option key={type} value={type}>{questionTypes[type].label}</option>)}</select>
              </div></label>
            </div>
            <label className="spec-question"><span>Instructions</span><textarea aria-label={`Question ${index + 1} instructions`}
              value={field.instructions} maxLength={8000} disabled={disabled} onChange={event => update({ instructions: event.target.value })} /></label>
            <p className="spec-type-help">{type === "box" ? "A bounding box: top, bottom, left, and right edges as image fractions. No criteria or options." : type === "noul" ? "Probability that the condition is true, not a severity score." : type === "score" ? `Ordered levels · value from 0 to ${field.options.length - 1}, not a probability.` : "One mutually exclusive option."}</p>
            <div className="spec-options">
              {field.options.map((option, optionIndex) => (
                <div className="spec-option" key={optionIndex}>
                  <span className="spec-option-index">{type === "score" ? optionIndex : optionIndex + 1}</span>
                  <label><span>{type === "score" ? "Level" : type === "noul" ? "Condition" : "Option"}</span>
                    <input aria-label={`Question ${index + 1} option ${optionIndex + 1} label`} value={option.label}
                      maxLength={40} disabled={disabled || type !== "choice" || lock?.options} onChange={event =>
                        update({ options: field.options.map((option, i) => i === optionIndex ? { ...option, label: event.target.value } : option) })} /></label>
                  <button aria-label={`Remove ${option.label || `option ${optionIndex + 1}`}`}
                    disabled={disabled || type === "noul" || lock?.options || field.options.length <= 2} onClick={() =>
                      update({ options: field.options.filter((_, i) => i !== optionIndex).map((option, position) =>
                        type === "score" ? { ...option, label: String(position) } : option) })}><Trash2 size={14} /></button>
                  <label><span>{type === "score" ? "Level meaning" : "Evidence"}</span>
                    <textarea aria-label={`Question ${index + 1} option ${optionIndex + 1} description`} value={option.description}
                      maxLength={8000} disabled={disabled || lock?.descriptions} onChange={event =>
                        update({ options: field.options.map((option, i) => i === optionIndex ? { ...option, description: event.target.value } : option) })} /></label>
                </div>
              ))}
            </div>
            {type !== "noul" && type !== "box" && <button className="spec-add-option"
              disabled={disabled || lock?.options || field.options.length >= (type === "score" ? 10 : 12)} onClick={() => {
                let suffix = field.options.length + 1;
                while (field.options.some(option => option.label === `new-option-${suffix}`)) suffix++;
                update({ options: [...field.options, { label: type === "score" ? String(field.options.length) : `new-option-${suffix}`, description: "Describe visible evidence for this option." }] });
              }}><Plus size={13} />Add option</button>}
          </EditorField>
        );
      }} />
  );
}
