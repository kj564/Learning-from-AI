'use client';

/**
 * OnboardingModal — 1:1 rebuild of pelajarin's "Welcome to the new look"
 * first-visit TOUR dialog (tg-dialog from capture).
 *
 * RE source: dashboard.html capture — `<div class="tg-dialog max-w-in(340px,...)]!
 * rounded-[18px]! border-2! border-border! bg-surface! ...">` with:
 *   - title "Welcome to the new look" (font-heading bold, left)
 *   - close X (12px) top-right
 *   - body "This will take a moment. Two things worth knowing before you start."
 *     (text-[0.9rem] leading-[1.6] text-text-secondary, left)
 *   - footer: 3 dots (bg-border, active bg-primary) + "Next" pill (bg-primary,
 *     min-h-10 rounded-full px-[18px] text-[0.85rem] font-semibold text-white)
 *   - backdrop rgba(12,14,22,0.62) covering the page
 *   - positioned fixed, horizontally centered, top ~244px, max-width 340px
 *
 * Shows only once per user (localStorage flag `bimo_onboarded`).
 */

import { useState, useEffect } from 'react';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}

// Slide 1 is captured 1:1. Slides 2-3 were never visible in the capture
// (only the first tour step ever rendered), so they reuse the same dialog
// style with short product copy.
const SLIDES = [
  {
    title: 'Welcome to the new look',
    body: 'This will take a moment. Two things worth knowing before you start.',
  },
  {
    title: 'Everything starts from a note',
    body: 'Upload a document and get chapters, flashcards, quizzes, a mindmap and a podcast — all in one place.',
  },
  {
    title: 'Learn a little, every day',
    body: 'Keep your streak alive and level up as you finish chapters. You can revisit this anytime from your level badge.',
  },
];

export function OnboardingModal({ open, onOpenChange }: Props) {
  const [slide, setSlide] = useState(0);

  // Reset to first slide when reopened
  useEffect(() => { if (open) setSlide(0); }, [open]);

  const isLast = slide === SLIDES.length - 1;
  const s = SLIDES[slide];

  function finish() {
    localStorage.setItem('bimo_onboarded', '1');
    onOpenChange(false);
  }

  function next() {
    if (isLast) finish();
    else setSlide(prev => prev + 1);
  }

  if (!open) return null;

  return (
    <>
      {/* Backdrop — 1:1: rgba(12,14,22,0.62) over the whole page */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[9999]"
        style={{ background: 'rgba(12, 14, 22, 0.62)' }}
        onClick={finish}
      />
      {/* Tour dialog — 1:1 classes + utility overrides from capture */}
      <section
        role="dialog"
        aria-modal="true"
        aria-label={s.title}
        className={[
          'tg-dialog tg-dialog-fixed',
          'max-w-[340px]! rounded-[18px]! border-2! border-border! bg-surface!',
          'shadow-[0_18px_44px_rgb(16_24_40/18%)]! font-body!',
          '[&_.tg-dialog-title]:font-heading! [&_.tg-dialog-title]:font-bold! [&_.tg-dialog-title]:text-text-primary!',
          '[&_.tg-dialog-body]:text-[0.9rem]! [&_.tg-dialog-body]:leading-[1.6]! [&_.tg-dialog-body]:text-text-secondary!',
          '[&_.tg-dialog-btn]:min-h-10! [&_.tg-dialog-btn]:rounded-[999px]! [&_.tg-dialog-btn]:border-none! [&_.tg-dialog-btn]:bg-primary!',
          '[&_.tg-dialog-btn]:px-[18px]! [&_.tg-dialog-btn]:py-0! [&_.tg-dialog-btn]:font-body! [&_.tg-dialog-btn]:text-[0.85rem]! [&_.tg-dialog-btn]:font-semibold! [&_.tg-dialog-btn]:text-white!',
          '[&_.tg-dialog-btn:hover]:bg-primary-hover! [&_.tg-dialog-btn:focus]:bg-primary-hover! [&_.tg-dialog-btn:active]:bg-primary-hover!',
          '[&_.tg-dialog-btn:focus-visible]:outline-2! [&_.tg-dialog-btn:focus-visible]:outline-offset-2! [&_.tg-dialog-btn:focus-visible]:outline-primary!',
          '[&_.tg-dialog-close-btn]:text-text-muted!',
          '[&_.tg-dot]:bg-border! [&_.tg-dot.tg-dot-active]:bg-primary!',
        ].join(' ')}
        style={{ zIndex: 10000, width: 'auto', maxWidth: 340, display: 'block', top: 244, left: '50%', position: 'fixed', transform: 'translateX(-50%)' }}
      >
        <div className="tg-dialog-header">
          <div className="tg-dialog-title">{s.title}</div>
          <button
            type="button"
            aria-label="Close"
            className="tg-dialog-close-btn"
            onClick={finish}
          >
            <svg width="12px" height="12px" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path
                d="M443.6,387.1L312.4,255.4l131.5-130c5.4-5.4,5.4-14.2,0-19.6l-37.4-37.6c-2.6-2.6-6.1-4-9.8-4c-3.7,0-7.2,1.5-9.8,4 L256,197.8L124.9,68.3c-2.6-2.6-6.1-4-9.8-4c-3.7,0-7.2,1.5-9.8,4L68,105.9c-5.4,5.4-5.4,14.2,0,19.6l131.5,130L68.4,387.1 c-2.6,2.6-4.1,6.1-4.1,9.8c0,3.7,1.4,7.2,4.1,9.8l37.4,37.6c2.7,2.7,6.2,4.1,9.8,4.1c3.5,0,7.1-1.3,9.8-4.1L256,313.1l130.7,131.1 c2.7,2.7,6.2,4.1,9.8,4.1c3.5,0,7.1-1.3,9.8-4.1l37.4-37.6c2.6-2.6,4.1-6.1,4.1-9.8C447.7,393.2,446.2,389.7,443.6,387.1z"
                fill="currentColor"
              />
            </svg>
          </button>
        </div>
        <div className="tg-dialog-body text-[0.9rem] leading-[1.6] text-text-secondary">{s.body}</div>
        <div className="tg-dialog-footer">
          <div className="tg-dialog-footer-sup">
            <div className="tg-dialog-dots" aria-hidden="true">
              {SLIDES.map((_, i) => (
                <span key={i} className={`tg-dot ${i === slide ? 'tg-dot-active' : ''}`} />
              ))}
            </div>
          </div>
          <button type="button" className="tg-dialog-btn" onClick={next}>
            {isLast ? 'Done' : 'Next'}
          </button>
        </div>
      </section>
    </>
  );
}

/** Check if the user has already seen the onboarding. */
export function shouldShowOnboarding(): boolean {
  if (typeof window === 'undefined') return false;
  return !localStorage.getItem('bimo_onboarded');
}
