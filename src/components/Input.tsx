import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';
import React from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

export const Input = /* @__PURE__ */ React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, leadingIcon, trailingIcon, className = '', id, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const inputId = id || `input-${Math.random().toString(36).slice(2, 9)}`;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    const describedBy = [hintId, errorId, ariaDescribedBy].filter(Boolean).join(' ') || undefined;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-[length:var(--text-xs)] font-medium text-[rgb(var(--color-fg-secondary))] mb-1.5">
            {label}
          </label>
        )}
        <div className="relative">
          {leadingIcon && (
            <div className="absolute inset-y-0 left-0 flex items-center pl-3 text-[rgb(var(--color-fg-muted))] pointer-events-none" aria-hidden="true">
              {leadingIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-describedby={describedBy}
            aria-invalid={!!error}
            className={`
              w-full rounded-md border bg-[rgb(var(--color-bg-primary))] text-[rgb(var(--color-fg-primary))]
              placeholder:text-[rgb(var(--color-fg-muted))]
              outline-none transition-all duration-180
              ${leadingIcon ? 'pl-9' : 'pl-3'}
              ${trailingIcon ? 'pr-9' : 'pr-3'}
              py-2 text-[length:var(--text-sm)]
              ${error
                ? 'border-[rgb(var(--color-danger))] focus:border-[rgb(var(--color-danger))] focus:ring-[rgb(var(--color-danger))]/20'
                : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--color-border-strong))] focus:border-[rgb(var(--color-primary))] focus:ring-[rgb(var(--color-primary))]/20'}
              disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-[rgb(var(--color-bg-tertiary))]
              ${className}
            `}
            {...props}
          />
          {trailingIcon && (
            <div className="absolute inset-y-0 right-0 flex items-center pr-3 text-[rgb(var(--color-fg-muted))] pointer-events-none" aria-hidden="true">
              {trailingIcon}
            </div>
          )}
        </div>
        {error && (
          <p id={errorId} className="mt-1.5 text-[length:var(--text-xs)] text-[rgb(var(--color-danger))]" role="alert">
            {error}
          </p>
        )}
        {hint && !error && (
          <p id={hintId} className="mt-1.5 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-muted))]">
            {hint}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Textarea = /* @__PURE__ */ React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, hint, error, className = '', id, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const inputId = id || `textarea-${Math.random().toString(36).slice(2, 9)}`;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    const describedBy = [hintId, errorId, ariaDescribedBy].filter(Boolean).join(' ') || undefined;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-[length:var(--text-xs)] font-medium text-[rgb(var(--color-fg-secondary))] mb-1.5">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={inputId}
          aria-describedby={describedBy}
          aria-invalid={!!error}
          className={`
            w-full rounded-md border bg-[rgb(var(--color-bg-primary))] text-[rgb(var(--color-fg-primary))]
            placeholder:text-[rgb(var(--color-fg-muted))]
            outline-none transition-all duration-180 resize-y min-h-[80px]
            p-3 text-[length:var(--text-sm)]
            ${error
              ? 'border-[rgb(var(--color-danger))] focus:border-[rgb(var(--color-danger))] focus:ring-[rgb(var(--color-danger))]/20'
              : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--color-border-strong))] focus:border-[rgb(var(--color-primary))] focus:ring-[rgb(var(--color-primary))]/20'}
            disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-[rgb(var(--color-bg-tertiary))]
            ${className}
          `}
          {...props}
        />
        {error && (
          <p id={errorId} className="mt-1.5 text-[length:var(--text-xs)] text-[rgb(var(--color-danger))]" role="alert">
            {error}
          </p>
        )}
        {hint && !error && (
          <p id={hintId} className="mt-1.5 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-muted))]">
            {hint}
          </p>
        )}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';