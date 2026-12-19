import type { DialogueOutput } from '../dialogue/engine';
import type { FloristTone, ThemeId } from '../shared/types';
import { el } from './dom';
import { PixelFloristCanvas, type FloristMood } from './pixelFlorist';

export class DialogueBubble {
  public readonly element: HTMLElement;
  private readonly florist: PixelFloristCanvas;
  private readonly nameEl: HTMLElement;
  private readonly tagEl: HTMLElement;
  private readonly textEl: HTMLElement;

  private fullText = '';
  private timerId: number | null = null;
  private compact = false;
  private readonly reducedMotion: boolean;

  constructor(
    initial: DialogueOutput,
    initialTone: FloristTone = 'sokak',
    onPoke?: () => void,
    initialTheme: ThemeId = 'night',
  ) {
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.florist = new PixelFloristCanvas(
      initialTone,
      () => {
        if (this.compact) {
          this.setCompact(false);
        }
        onPoke?.();
      },
      initialTheme,
    );
    this.nameEl = el('span', { className: 'dialogue-name', text: initial.personaName });
    this.tagEl = el('span', { className: 'dialogue-tag', text: initial.personaBadge });
    this.textEl = el('p', { className: 'dialogue-text' });

    const avatarFrame = el(
      'div',
      {
        className: 'pixel-florist-frame',
        title: 'Çiçekçiyi selamlamak için dokun',
      },
      [this.florist.canvas],
    );

    const body = el('div', { className: 'dialogue-body' }, [
      el('div', { className: 'dialogue-meta' }, [this.nameEl, this.tagEl]),
      this.textEl,
    ]);

    this.element = el(
      'aside',
      {
        className: 'dialogue-card glass-panel',
        ariaLabel: 'Çiçekçi konuşması',
        onClick: () => {
          if (this.compact) {
            this.setCompact(false);
          } else {
            this.finishImmediately();
          }
        },
      },
      [avatarFrame, body],
    );

    this.say(initial, 'happy');
  }

  public setTone(tone: FloristTone): void {
    this.florist.setTone(tone);
  }

  public setTheme(theme: ThemeId): void {
    this.florist.setTheme(theme);
  }

  public setCompact(compact: boolean): void {
    this.compact = compact;
    this.element.classList.toggle('is-compact', compact);
  }

  public say(output: DialogueOutput, postMood: FloristMood = 'idle'): void {
    this.nameEl.textContent = output.personaName;
    this.tagEl.textContent = output.personaBadge;
    this.fullText = output.text;

    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }

    if (this.reducedMotion) {
      this.textEl.textContent = this.fullText;
      this.florist.setMood(postMood, postMood === 'happy' ? 1600 : undefined);
      return;
    }

    this.florist.setMood('talking');
    let cursor = 0;
    this.textEl.textContent = '';
    this.timerId = window.setInterval(() => {
      cursor += 2;
      if (cursor >= this.fullText.length) {
        this.finishImmediately(postMood);
      } else {
        this.textEl.textContent = this.fullText.slice(0, cursor);
      }
    }, 20);
  }

  public celebrate(): void {
    this.florist.triggerHappy();
  }

  public finishImmediately(postMood: FloristMood = 'idle'): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.textEl.textContent = this.fullText;
    if (postMood === 'happy') {
      this.florist.triggerHappy();
    } else {
      this.florist.setMood(postMood);
    }
  }

  public destroy(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.florist.destroy();
  }
}
