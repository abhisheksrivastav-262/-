'use client';

import { useRef, useState } from 'react';
import { mergeDesignationOption, type DesignationOption } from './designation-domain';

export { mergeDesignationOption, type DesignationOption };

export function DesignationApprovalControl({
  designations,
  value,
  disabled = false,
  label = 'स्वीकृत पदनाम',
  onChange,
  onCreated,
}: {
  designations: DesignationOption[];
  value: string;
  disabled?: boolean;
  label?: string;
  onChange: (designationId: string) => void;
  onCreated: (created: DesignationOption) => void;
}) {
  const selectRef = useRef<HTMLSelectElement>(null);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  const selectedDesignation = designations.find((entry) => entry.id === value) || null;

  async function handleCreate() {
    const trimmed = newName.trim();
    if (trimmed.length < 2) {
      setFeedbackIsError(true);
      setFeedback('कम से कम 2 अक्षरों का पदनाम लिखें।');
      return;
    }

    setCreating(true);
    setFeedback('');
    setFeedbackIsError(false);
    try {
      const response = await fetch('/api/admin/designations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
      const result = await response.json();
      if (!response.ok) {
        setFeedbackIsError(true);
        setFeedback(result.error || 'पदनाम बनाया नहीं जा सका।');
        return;
      }

      const created: DesignationOption = result.designation || {
        id: result.id,
        name: trimmed,
        active: true,
        sort_order: 0,
      };
      onCreated(created);
      onChange(created.id);
      setNewName('');
      setCreatorOpen(false);
      setFeedbackIsError(false);
      setFeedback(`पदनाम “${created.name}” बनाकर चयनित कर दिया गया।`);
    } catch {
      setFeedbackIsError(true);
      setFeedback('पदनाम सेवा से संपर्क नहीं हो सका। कृपया फिर प्रयास करें।');
    } finally {
      setCreating(false);
    }
  }

  return <>
    <label>
      {label}
      <select
        ref={selectRef}
        value={value}
        disabled={disabled || creating}
        onChange={(event) => {
          setFeedback('');
          setFeedbackIsError(false);
          onChange(event.target.value);
        }}
      >
        <option value="">साधारण सदस्य (कोई पदनाम नहीं)</option>
        {designations.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select>
    </label>

    <div className="designation-inline-panel">
      <div className="designation-inline-bar">
        <div className="designation-mode-switch" role="group" aria-label="सदस्य या पदाधिकारी चुनें">
          <button
            type="button"
            className={`designation-mode-chip${!value ? ' active' : ''}`}
            disabled={disabled || creating}
            onClick={() => {
              onChange('');
              setCreatorOpen(false);
              setFeedbackIsError(false);
              setFeedback('व्यक्ति को साधारण सदस्य (बिना पदनाम) के रूप में रखा जाएगा।');
            }}
          >
            साधारण सदस्य रखें
          </button>
          <button
            type="button"
            className={`designation-mode-chip${value ? ' active' : ''}`}
            disabled={disabled || creating}
            onClick={() => {
              if (value) return;
              if (designations.length === 0) {
                setCreatorOpen(true);
                setFeedbackIsError(false);
                setFeedback('अभी कोई पदनाम सूची में नहीं है; नीचे नया पदनाम बनाएँ।');
              } else {
                selectRef.current?.focus();
                setFeedbackIsError(false);
                setFeedback('पदाधिकारी रखने के लिए ऊपर से पदनाम चुनें या नया पदनाम बनाएँ।');
              }
            }}
          >
            {selectedDesignation ? `पदाधिकारी: ${selectedDesignation.name}` : 'पदाधिकारी बनाएँ'}
          </button>
        </div>

        <button
          type="button"
          className="designation-create-toggle"
          disabled={disabled || creating}
          onClick={() => {
            setCreatorOpen((open) => !open);
            setFeedback('');
            setFeedbackIsError(false);
          }}
        >
          {creatorOpen ? '× बंद करें' : '+ नया पदनाम बनाएँ'}
        </button>
      </div>

      {creatorOpen && <div className="designation-inline-creator">
        <input
          type="text"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void handleCreate();
            }
          }}
          placeholder="नया पदनाम लिखें (जैसे: जिला अध्यक्ष, महामंत्री)"
          minLength={2}
          maxLength={100}
          disabled={disabled || creating}
          aria-label="नया पदनाम"
        />
        <button
          type="button"
          className="button gold"
          disabled={disabled || creating}
          onClick={() => void handleCreate()}
        >
          {creating ? 'सहेजा जा रहा है…' : 'पदनाम बनाएँ'}
        </button>
      </div>}

      {feedback && <small className={`designation-feedback${feedbackIsError ? ' error' : ''}`} role="status">{feedback}</small>}
    </div>
  </>;
}
