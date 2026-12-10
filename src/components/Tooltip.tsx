import { useState, useRef, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
  className?: string;
}

export function Tooltip({
  content,
  children,
  position = 'top',
  delay = 200,
  className = '',
}: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const [portalVisible, setPortalVisible] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();

  const show = () => {
    timeoutRef.current = setTimeout(() => {
      setVisible(true);
      setPortalVisible(true);
    }, delay);
  };

  const hide = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setVisible(false);
    // Keep portal for animation
    setTimeout(() => setPortalVisible(false), 180);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const positions = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  if (!portalVisible) return <>{children}</>;

  return (
    <>
      <div
        ref={triggerRef}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className="inline-block"
        tabIndex={0}
      >
        {children}
      </div>
      {visible && createPortal(
        <div
          ref={tooltipRef}
          className={`
            fixed z-[var(--z-tooltip)] pointer-events-none
            ${positions[position]}
            animate-in fade-in-150 zoom-in-95 duration-150
          `}
          role="tooltip"
          aria-hidden="true"
        >
          <div
            className={`
              relative px-2.5 py-1.5 text-[length:var(--text-xs)] font-medium text-[rgb(var(--color-fg-primary))]
              bg-[rgb(var(--color-bg-tertiary))] rounded-md shadow-lg border border-[rgb(var(--color-border))]
              whitespace-nowrap max-w-[280px]
              ${className}
            `}
          >
            {content}
            <div
              className="absolute w-0 h-0 border-4 border-transparent"
              style={{
                borderColor: 'transparent',
                ...{
                  top: position === 'top' ? '100%' : position === 'bottom' ? undefined : '50%',
                  bottom: position === 'bottom' ? '100%' : position === 'top' ? undefined : '50%',
                  left: position === 'left' ? '100%' : position === 'right' ? undefined : '50%',
                  right: position === 'right' ? '100%' : position === 'left' ? undefined : '50%',
                  transform: position === 'left' || position === 'right' ? 'translateY(-50%)' : 'translateX(-50%)',
                  borderTopColor: position === 'top' ? 'rgb(var(--color-bg-tertiary))' : 'transparent',
                  borderBottomColor: position === 'bottom' ? 'rgb(var(--color-bg-tertiary))' : 'transparent',
                  borderLeftColor: position === 'left' ? 'rgb(var(--color-bg-tertiary))' : 'transparent',
                  borderRightColor: position === 'right' ? 'rgb(var(--color-bg-tertiary))' : 'transparent',
                },
              }}
              aria-hidden="true"
            />
          </div>
        </div>,
        document.body
      )}
    </>
  );
}