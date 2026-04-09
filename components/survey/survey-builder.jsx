"use client";
import { useState } from "react";
import { GripVertical, Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { aiApi } from "@/lib/api";

const SURVEY_TYPES = [
  { value: "Custom (Manual)", label: "Custom (Manual Formulation)" },
  { value: "Customer Feedback", label: "Customer Feedback" },
  { value: "Employee Satisfaction", label: "Employee Satisfaction" },
  { value: "Product Review", label: "Product Review" },
  { value: "Market Research", label: "Market Research" },
  { value: "Event Evaluation", label: "Event Evaluation" },
];

const QUESTION_TYPES = [
  { value: "multiple_choice", label: "Multiple Choice" },
  { value: "rating", label: "Rating Scale" },
  { value: "text_input", label: "Text Input" },
  { value: "dropdown", label: "Dropdown" },
];

function newQuestion(index, isInit = false) {
  return {
    key: isInit ? `q-init-${index}` : `q-${Date.now()}-${index}`,
    text: "",
    question_type: "multiple_choice",
    options: { choices: ["Option 1", "Option 2"] },
    is_required: true,
    order_index: index,
    tenant_id: 0,
  };
}

export function SurveyBuilder({ initialTitle = "", initialDescription = "", initialQuestions = [], onSave, saving }) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [questions, setQuestions] = useState(
    initialQuestions.length > 0 ? initialQuestions : [newQuestion(0, true)]
  );
  const [errors, setErrors] = useState({});
  const [file, setFile] = useState(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [extractedNumbers, setExtractedNumbers] = useState([]);
  const [audienceFilePath, setAudienceFilePath] = useState(null);
  const [fileError, setFileError] = useState("");
  const [surveyType, setSurveyType] = useState("Custom (Manual)");
  const [generatingQuestions, setGeneratingQuestions] = useState(false);

  const handleGenerateQuestions = async () => {
    if (!surveyType || surveyType === "Custom (Manual)") return;
    setGeneratingQuestions(true);
    setFileError(""); // clear any file errors to display ai errors if need be
    try {
      const generated = await aiApi.generateQuestions({ survey_type: surveyType });
      if (generated && generated.length > 0) {
        const mapped = generated.map((q, i) => ({
          ...newQuestion(i, false),
          text: q.text,
          question_type: q.question_type,
          options: q.options || (q.question_type === "multiple_choice" || q.question_type === "dropdown" ? { choices: ["Yes", "No", "Maybe"] } : {}),
          is_required: q.is_required,
          order_index: i,
        }));
        setQuestions(mapped);
      }
    } catch (err) {
      setFileError(err.message || "Failed to generate AI questions.");
    } finally {
      setGeneratingQuestions(false);
    }
  };

  const handleFileUpload = async (selectedFile) => {
    if (!selectedFile) return;
    setFile(selectedFile);
    setLoadingFile(true);
    setFileError("");
    
    const formData = new FormData();
    formData.append("file", selectedFile);
    
    let token = "";
    if (typeof window !== "undefined") {
      token = localStorage.getItem("survey_token") || "";
    }
    
    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
      const res = await fetch(`${backendUrl}/surveys/extract-phones`, {
        method: "POST",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to process file");
      
      setExtractedNumbers(data.numbers);
      setAudienceFilePath(data.file_path);
    } catch (err) {
      setFileError(err.message);
      setFile(null);
    } finally {
      setLoadingFile(false);
    }
  };

  function addQuestion() {
    setQuestions((qs) => [...qs, newQuestion(qs.length)]);
  }

  function removeQuestion(key) {
    setQuestions((qs) => qs.filter((q) => q.key !== key).map((q, i) => ({ ...q, order_index: i })));
  }

  function updateQuestion(key, patch) {
    setQuestions((qs) => qs.map((q) => (q.key === key ? { ...q, ...patch } : q)));
  }

  function moveQuestion(key, dir) {
    setQuestions((qs) => {
      const idx = qs.findIndex((q) => q.key === key);
      if (idx + dir < 0 || idx + dir >= qs.length) return qs;
      const next = [...qs];
      [next[idx], next[idx + dir]] = [next[idx + dir], next[idx]];
      return next.map((q, i) => ({ ...q, order_index: i }));
    });
  }

  function addChoice(key) {
    setQuestions((qs) =>
      qs.map((q) => {
        if (q.key !== key) return q;
        const choices = q.options?.choices || [];
        return { ...q, options: { ...q.options, choices: [...choices, `Option ${choices.length + 1}`] } };
      })
    );
  }

  function updateChoice(key, i, val) {
    setQuestions((qs) =>
      qs.map((q) => {
        if (q.key !== key) return q;
        const choices = [...(q.options?.choices || [])];
        choices[i] = val;
        return { ...q, options: { ...q.options, choices } };
      })
    );
  }

  function removeChoice(key, i) {
    setQuestions((qs) =>
      qs.map((q) => {
        if (q.key !== key) return q;
        const choices = (q.options?.choices || []).filter((_, idx) => idx !== i);
        return { ...q, options: { ...q.options, choices } };
      })
    );
  }

  function handleTypeChange(key, type) {
    setQuestions((qs) =>
      qs.map((q) => {
        if (q.key !== key) return q;
        let options = null;
        if (type === "multiple_choice" || type === "dropdown") {
          options = { choices: ["Option 1", "Option 2"] };
        } else if (type === "rating") {
          options = { min: 1, max: 5, labels: { "1": "Poor", "5": "Excellent" } };
        }
        return { ...q, question_type: type, options };
      })
    );
  }

  function validate() {
    const errs = {};
    if (!title.trim()) errs.title = "Survey title is required";
    questions.forEach((q) => {
      if (!q.text.trim()) errs[q.key] = "Question text is required";
      if ((q.question_type === "multiple_choice" || q.question_type === "dropdown") && (q.options?.choices?.length || 0) < 2) {
        errs[`${q.key}_choices`] = "At least 2 choices required";
      }
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function handleSubmit(_publish) {
    if (!validate()) return;
    const qs = questions.map(({ key, ...rest }) => rest);
    onSave(title, description, qs, audienceFilePath);
  }

  return (
    <div className="space-y-6">
      {/* Survey meta */}
      <Card>
        <CardHeader>
          <CardTitle>Survey Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            label="Survey Title *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Customer Satisfaction Q4 2025"
            error={errors.title}
          />
          <Textarea
            label="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Briefly describe what this survey is about"
          />
          <div className="pt-4 space-y-2 border-t border-slate-100 mt-4">
            <label className="text-sm font-medium leading-none">
              Survey Category / AI Generator (Optional)
            </label>
            <p className="text-xs text-slate-500">Pick a category to optionally Auto-Generate context-aware questions using AI.</p>
            <div className="flex items-start sm:items-center flex-col sm:flex-row gap-4">
              <div className="w-64 shrink-0">
                <Select
                  options={SURVEY_TYPES}
                  value={surveyType}
                  onChange={(e) => setSurveyType(e.target.value)}
                />
              </div>
              {surveyType !== "Custom (Manual)" && (
                <Button 
                   variant="outline" 
                   onClick={handleGenerateQuestions} 
                   disabled={generatingQuestions}
                   type="button"
                >
                  {generatingQuestions ? "Generating..." : "Auto-Generate 5 Questions"}
                </Button>
              )}
            </div>
          </div>
          <div className="pt-4 space-y-2 border-t border-slate-100 mt-4">
            <label className="text-sm font-medium leading-none">
              Audience List (Optional)
            </label>
            <p className="text-xs text-slate-500">Upload an Excel or CSV file with a "phone_number" column. Data is extracted locally in memory for immediate use.</p>
            <div className="flex items-center gap-4">
              <Input 
                type="file" 
                accept=".csv,.xlsx" 
                onChange={(e) => handleFileUpload(e.target.files[0])}
                disabled={loadingFile}
              />
              {loadingFile && <span className="text-sm text-slate-500 shrink-0">Extracting...</span>}
            </div>
            {fileError && <p className="text-sm text-red-600">{fileError}</p>}
            {extractedNumbers.length > 0 && (
              <div className="rounded-md bg-green-50 p-3 mt-2 border border-green-100">
                <p className="text-sm text-green-700 font-medium">
                  {extractedNumbers.length} phone numbers extracted and ready!
                </p>
                <div className="mt-1 text-xs text-green-600 flex flex-wrap gap-1">
                  Prefix: {extractedNumbers.slice(0, 5).join(", ")}
                  {extractedNumbers.length > 5 && "..."}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Questions */}
      <div className="space-y-4">
        {questions.map((q, idx) => (
          <Card key={q.key}>
            <CardContent className="p-5">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex flex-col gap-1">
                  <button onClick={() => moveQuestion(q.key, -1)} disabled={idx === 0} className="text-slate-400 hover:text-slate-600 disabled:opacity-30">
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button onClick={() => moveQuestion(q.key, 1)} disabled={idx === questions.length - 1} className="text-slate-400 hover:text-slate-600 disabled:opacity-30">
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-600">
                  {idx + 1}
                </span>
                <div className="flex-1">
                  <Input
                    value={q.text}
                    onChange={(e) => updateQuestion(q.key, { text: e.target.value })}
                    placeholder="Enter your question"
                    error={errors[q.key]}
                  />
                </div>
                <div className="w-44 shrink-0">
                  <Select
                    options={QUESTION_TYPES}
                    value={q.question_type}
                    onChange={(e) => handleTypeChange(q.key, e.target.value)}
                  />
                </div>
                <button
                  onClick={() => removeQuestion(q.key)}
                  disabled={questions.length === 1}
                  className="shrink-0 text-red-400 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {(q.question_type === "multiple_choice" || q.question_type === "dropdown") && (
                <div className="ml-10 space-y-2">
                  {(q.options?.choices || []).map((choice, ci) => (
                    <div key={ci} className="flex items-center gap-2">
                      <div className={cn("h-4 w-4 shrink-0 border-2 border-slate-300", q.question_type === "multiple_choice" ? "rounded-full" : "rounded")} />
                      <Input
                        value={choice}
                        onChange={(e) => updateChoice(q.key, ci, e.target.value)}
                        className="flex-1"
                        placeholder={`Choice ${ci + 1}`}
                      />
                      <button onClick={() => removeChoice(q.key, ci)} disabled={(q.options?.choices?.length || 0) <= 2} className="text-slate-400 hover:text-red-500 disabled:opacity-30">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {errors[`${q.key}_choices`] && <p className="text-xs text-red-600">{errors[`${q.key}_choices`]}</p>}
                  <button onClick={() => addChoice(q.key)} className="flex items-center gap-1 text-sm text-indigo-600 hover:underline">
                    <Plus className="h-3.5 w-3.5" /> Add choice
                  </button>
                </div>
              )}

              {q.question_type === "rating" && (
                <div className="ml-10 flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Input
                      label="Min"
                      type="number"
                      className="w-20"
                      value={q.options?.min ?? 1}
                      onChange={(e) => updateQuestion(q.key, { options: { ...q.options, min: parseInt(e.target.value) } })}
                    />
                    <Input
                      label="Max"
                      type="number"
                      className="w-20"
                      value={q.options?.max ?? 5}
                      onChange={(e) => updateQuestion(q.key, { options: { ...q.options, max: parseInt(e.target.value) } })}
                    />
                  </div>
                  <div className="flex gap-0.5 mt-5">
                    {Array.from({ length: (q.options?.max ?? 5) - (q.options?.min ?? 1) + 1 }).map((_, i) => (
                      <div key={i} className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-600">
                        {(q.options?.min ?? 1) + i}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {q.question_type === "text_input" && (
                <div className="ml-10">
                  <div className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-400">
                    Respondents will type their answer here…
                  </div>
                </div>
              )}

              <div className="ml-10 mt-3 flex items-center gap-2">
                <input
                  type="checkbox"
                  id={`required-${q.key}`}
                  checked={q.is_required}
                  onChange={(e) => updateQuestion(q.key, { is_required: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <label htmlFor={`required-${q.key}`} className="text-sm text-slate-600">Required</label>
              </div>
            </CardContent>
          </Card>
        ))}

        <button onClick={addQuestion} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 py-4 text-sm font-medium text-slate-500 hover:border-indigo-400 hover:text-indigo-600 transition-colors">
          <Plus className="h-4 w-4" />
          Add Question
        </button>
      </div>

      {/* Save actions */}
      <div className="flex justify-end gap-3 pb-8">
        <Button variant="outline" onClick={() => handleSubmit(false)} loading={saving} disabled={saving}>
          Save as Draft
        </Button>
        <Button onClick={() => handleSubmit(true)} loading={saving} disabled={saving}>
          Save Survey
        </Button>
      </div>
    </div>
  );
}
