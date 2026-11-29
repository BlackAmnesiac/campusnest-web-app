import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { Agent } from '../core/agent';
import { apiError } from '../core/api-error';
import { ListingDraft } from '../core/models';
import { Voice } from '../core/voice';

/** Estado de un borrador: pendiente (botones activos), publicado o cerrado (editar o ya no disponible). */
type DraftState = 'pending' | 'done' | 'closed';

interface ChatMsg {
  from: 'me' | 'bot';
  text: string;
  /** US 23: borrador de publicación preparado en ese turno (solo mensajes del asistente). */
  draft?: ListingDraft;
  state?: DraftState;
}

/** US 23 y 24: chat flotante con el asistente de IA del anfitrión (con entrada y salida por voz). */
@Component({
  selector: 'app-host-assistant',
  template: `
    <button class="btn btn-primary ha-fab" type="button" (click)="toggle()" [attr.aria-expanded]="open()">
      {{ open() ? 'Cerrar asistente' : 'Asistente IA' }}
    </button>
    @if (open()) {
      <section class="panel ha-panel" aria-label="Asistente de anfitrión">
        <div class="panel-h ha-head">
          <h2>Asistente de anfitrión</h2>
          @if (voice.outputSupported) {
            <button class="btn btn-sm" type="button" [attr.aria-pressed]="speak()" (click)="toggleSpeak()">
              Voz: {{ speak() ? 'activada' : 'desactivada' }}
            </button>
          }
        </div>
        <div class="ha-log" #log>
          @for (m of messages(); track $index) {
            <div class="ha-msg" [class.me]="m.from === 'me'">{{ m.text }}</div>
            @if (m.draft; as d) {
              <div class="ha-card" aria-label="Borrador de publicación">
                <div class="ha-ti">{{ d.roomName }}</div>
                <div class="ha-lo">{{ d.propertyTitle }} · {{ d.district }}, Lima</div>
                <div class="ha-ft">
                  <span class="tag mut">{{ d.furnished ? 'Amoblado' : 'Sin amoblar' }}</span>
                  <span class="tag mut">{{ d.privateBathroom ? 'Baño propio' : 'Baño compartido' }}</span>
                  @for (s of d.services; track s) {
                    <span class="tag mut">{{ s }}</span>
                  }
                </div>
                @if (d.description) {
                  <div class="ha-lo">{{ d.description }}</div>
                }
                <div class="ha-buy">
                  <span class="pr num">S/ {{ d.monthlyPrice }} <small>/ mes</small></span>
                </div>
                @if (m.state === 'pending') {
                  <div class="ha-actions">
                    <button class="btn btn-primary btn-sm" type="button" [disabled]="busy()" (click)="publish($index, d)">
                      Publicar ahora
                    </button>
                    <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="edit($index)">Editar datos</button>
                  </div>
                } @else if (m.state === 'done') {
                  <div class="ha-lo">Publicada</div>
                } @else {
                  <div class="ha-lo">Borrador cerrado</div>
                }
              </div>
            }
          }
          @if (busy()) {
            <div class="ha-msg muted">Escribiendo…</div>
          }
        </div>
        @if (voice.error()) {
          <div class="ha-voice-err" role="alert">{{ voice.error() }}</div>
        }
        <div class="ha-form">
          <input
            class="inp"
            type="text"
            maxlength="500"
            placeholder="Ej.: Publica un cuarto en mi casa de San Miguel, S/ 650, baño compartido"
            aria-label="Mensaje para el asistente"
            [value]="text()"
            [disabled]="busy()"
            (input)="text.set($any($event.target).value)"
            (keydown.enter)="send()"
          />
          @if (voice.inputSupported) {
            <button
              class="btn"
              type="button"
              [attr.aria-pressed]="voice.listening()"
              [disabled]="busy()"
              (click)="dictate()"
            >
              {{ voice.listening() ? 'Escuchando…' : 'Hablar' }}
            </button>
          }
          <button class="btn btn-primary" type="button" [disabled]="busy() || !text().trim()" (click)="send()">Enviar</button>
        </div>
      </section>
    }
  `,
  styles: `
    .ha-fab { position: fixed; right: 20px; bottom: 20px; z-index: 30; box-shadow: var(--sh2); }
    .ha-panel { position: fixed; right: 20px; bottom: 76px; z-index: 30; width: min(400px, calc(100vw - 40px)); display: flex; flex-direction: column; box-shadow: var(--sh2); }
    .ha-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .ha-log { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; height: 340px; overflow-y: auto; }
    .ha-msg { background: var(--bg); border-radius: 12px; padding: 8px 12px; max-width: 85%; align-self: flex-start; white-space: pre-wrap; }
    .ha-msg.me { background: var(--primary-container); color: var(--secondary); align-self: flex-end; }
    .ha-card { border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; background: var(--bg); }
    .ha-ti { font-weight: 600; }
    .ha-lo { font-size: 13px; opacity: 0.7; margin-bottom: 6px; }
    .ha-ft { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
    .ha-buy { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    .ha-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .ha-voice-err { font-size: 13px; padding: 0 16px 8px; color: var(--error, #b3261e); }
    .ha-form { display: flex; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--border); }
    .ha-form .inp { flex: 1; min-width: 0; }
  `,
})
export class HostAssistant {
  private agent = inject(Agent);
  private log = viewChild<ElementRef<HTMLElement>>('log');
  voice = inject(Voice);

  /** Avisa al panel que algo cambió para que vuelva a cargar los datos. */
  changed = output<void>();

  open = signal(false);
  busy = signal(false);
  text = signal('');
  /** Si está activado, el asistente lee sus respuestas en voz alta. */
  speak = signal(false);
  messages = signal<ChatMsg[]>([
    {
      from: 'bot',
      text: 'Hola, soy tu asistente. Puedo consultar tus habitaciones, marcar una como ocupada, sugerirte una tarifa de alquiler y preparar la publicación de una habitación nueva en una de tus propiedades. También puedes hablarme con el botón Hablar.',
    },
  ]);

  toggle() {
    if (this.open()) {
      this.voice.stop();
      this.voice.cancelSpeech();
    }
    this.open.set(!this.open());
  }

  toggleSpeak() {
    this.speak.update((v) => !v);
    if (!this.speak()) this.voice.cancelSpeech();
  }

  /** "Hablar": dicta el mensaje por voz y lo envía al terminar de hablar. */
  dictate() {
    this.voice.listen(
      (partial) => this.text.set(partial),
      (final) => {
        this.text.set(final);
        this.send();
      },
    );
  }

  send() {
    const message = this.text().trim();
    if (!message || this.busy()) return;
    this.push({ from: 'me', text: message });
    this.text.set('');
    this.busy.set(true);
    this.agent.hostChat(message).subscribe({
      next: (reply) => {
        this.busy.set(false);
        this.push({
          from: 'bot',
          text: reply.message,
          draft: reply.draft ?? undefined,
          state: reply.draft ? 'pending' : undefined,
        });
        if (this.speak()) this.voice.speak(reply.message);
        if (reply.roomsChanged) this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.push({ from: 'bot', text: apiError(err) });
      },
    });
  }

  /** "Publicar ahora": la persona confirma y recién ahí el backend crea la habitación. */
  publish(index: number, draft: ListingDraft) {
    if (this.busy()) return;
    this.busy.set(true);
    this.agent.confirmListing(draft.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.setState(index, 'done');
        this.push({ from: 'bot', text: `Habitación registrada en ${draft.district} a S/ ${draft.monthlyPrice}.` });
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.setState(index, 'closed');
        this.push({ from: 'bot', text: apiError(err) });
      },
    });
  }

  /** "Editar datos": no se publica nada; el siguiente mensaje del anfitrión corrige el borrador. */
  edit(index: number) {
    this.setState(index, 'closed');
    this.push({
      from: 'bot',
      text: '¿Qué quieres corregir? Por ejemplo: el precio, el nombre de la habitación, el baño o los servicios. No se publicó nada todavía.',
    });
  }

  private setState(index: number, state: DraftState) {
    this.messages.update((l) => l.map((m, i) => (i === index ? { ...m, state } : m)));
  }

  private push(msg: ChatMsg) {
    this.messages.update((l) => [...l, msg]);
    setTimeout(() => {
      const el = this.log()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
