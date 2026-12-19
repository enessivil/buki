import type { DialogueOutput } from '../dialogue/engine';
import { createSvgIcon, el, ICONS } from './dom';

export class DialogueBubble {
  public readonly element: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly tagEl: HTMLElement;
  private readonly textEl: HTMLElement;

  private fullText = '';
  private timerId: number | null = null;
  private readonly reducedMotion: boolean;

  constructor(initial: DialogueOutput) {
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.nameEl = el('span', { className: 'dialogue-name', text: initial.personaName });
    this.tagEl = el('span', { className: 'dialogue-tag', text: initial.personaBadge });
    this.textEl = el('p', { className: 'dialogue-text' });

    const avatar = el('div', { className: 'dialogue-avatar' }, [createSvgIcon(ICONS.flower, 20)]);
    const body = el('div', {}, [
      el('div', { className: 'dialogue-meta' }, [this.nameEl, this.tagEl]),
      this.textEl,
    ]);

    this.element = el(
      'aside',
      {
        className: 'dialogue-card glass-panel',
        ariaLabel: 'Çiçekçi konuşması',
        onClick: () => this.finishImmediately(),
      },
      [avatar, body],
    );

    this.say(initial);
  }

  public say(output: DialogueOutput): void {
    this.nameEl.textContent = output.personaName;
    this.tagEl.textContent = output.personaBadge;
    this.fullText = output.text;

    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }

    if (this.reducedMotion) {
      this.textEl.textContent = this.fullText;
      return;
    }

    let cursor = 0;
    this.textEl.textContent = '';
    this.timerId = window.setInterval(() => {
      cursor += 2;
      if (cursor >= this.fullText.length) {
        this.finishImmediately();
      } else {
        this.textEl.textContent = this.fullText.slice(0, cursor);
      }
    }, 18);
  }

  public finishImmediately(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.textEl.textContent = this.fullText;
  }

  public destroy(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
