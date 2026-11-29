import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Agent } from '../core/agent';
import { apiError } from '../core/api-error';
import { ApplicationDraft, SeekerRoomOption } from '../core/models';
import { Seeker } from '../core/seeker';
import { Voice } from '../core/voice';

/** Estado de una postulación preparada: pendiente (botones activos), enviada, cancelada o cerrada por error. */
type DraftState = 'pending' | 'sent' | 'cancelled' | 'closed';

interface ChatMsg {
  from: 'me' | 'bot';
  text: string;
  /** Habitaciones encontradas en ese turno (solo mensajes del asistente). */
  rooms?: SeekerRoomOption[];
  /** US 22: postulación preparada en ese turno (solo mensajes del asistente). */
  draft?: ApplicationDraft;
  state?: DraftState;
}

/** US 21 y 22: chat flotante con el asistente de IA del estudiante (buscar y postular, con entrada y salida por voz). */
@Component({
  selector: 'app-seeker-assistant',
  imports: [RouterLink],
  template: `
    <button class="btn btn-primary sa-fab" type="button" (click)="toggle()" [attr.aria-expanded]="open()">
      {{ open() ? 'Cerrar asistente' : 'Asistente IA' }}
    </button>
    @if (open()) {
      <section class="panel sa-panel" aria-label="Asistente del estudiante">
        <div class="panel-h sa-head">
          <h2>Asistente del estudiante</h2>
          @if (voice.outputSupported) {
            <button class="btn btn-sm" type="button" [attr.aria-pressed]="speak()" (click)="toggleSpeak()">
              Voz: {{ speak() ? 'activada' : 'desactivada' }}
            </button>
          }
        </div>
        <div class="sa-log" #log>
          @for (m of messages(); track $index) {
            <div class="sa-msg" [class.me]="m.from === 'me'">{{ m.text }}</div>
            @if (m.rooms; as rooms) {
              @for (r of rooms; track r.roomId) {
                <a class="sa-card" [routerLink]="['/habitacion', r.roomId]">
                  <div class="sa-ti">{{ r.name }}</div>
                  <div class="sa-lo">{{ r.district }}, Lima</div>
                  <div class="sa-ft">
                    <span class="tag" [class.hi]="r.matchPercent >= 80">{{ r.matchPercent }}% match</span>
                    @if (r.furnished) {
                      <span class="tag mut">Amoblado</span>
                    }
                    @if (r.privateBathroom) {
                      <span class="tag mut">Baño privado</span>
                    }
                    @for (s of r.services; track s) {
                      <span class="tag mut">{{ s }}</span>
                    }
                  </div>
                  <div class="sa-buy">
                    <span class="pr num">S/ {{ r.monthlyPrice }} <small>/ mes</small></span>
                    <span class="btn btn-primary btn-sm">Ver</span>
                  </div>
                </a>
              }
            }
            @if (m.draft; as d) {
              <div class="sa-card sa-draft" aria-label="Postulación preparada">
                <div class="sa-ti">{{ d.roomName }}</div>
                <div class="sa-lo">{{ d.district }}, Lima</div>
                <div class="sa-ft">
                  <span class="tag mut">{{ d.furnished ? 'Amoblado' : 'Sin amoblar' }}</span>
                  <span class="tag mut">{{ d.privateBathroom ? 'Baño privado' : 'Baño compartido' }}</span>
                </div>
                <div class="sa-buy">
                  <span class="pr num">S/ {{ d.monthlyPrice }} <small>/ mes</small></span>
                </div>
                @if (m.state === 'pending') {
                  <div class="sa-actions">
                    <button class="btn btn-primary btn-sm" type="button" [disabled]="busy()" (click)="confirm($index, d)">
                      Confirmar postulación
                    </button>
                    <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="cancel($index)">Cancelar</button>
                  </div>
                } @else if (m.state === 'sent') {
                  <div class="sa-lo">Postulación enviada</div>
                } @else if (m.state === 'cancelled') {
                  <div class="sa-lo">Postulación cancelada</div>
                } @else {
                  <div class="sa-lo">Postulación cerrada</div>
                }
              </div>
            }
          }
          @if (busy()) {
            <div class="sa-msg muted">Un momento…</div>
          }
        </div>
        @if (voice.error()) {
          <div class="sa-voice-err" role="alert">{{ voice.error() }}</div>
        }
        <div class="sa-form">
          <input
            class="inp"
            type="text"
            maxlength="500"
            placeholder="Ej.: Postula a la habitación Cuarto del fondo en Surco"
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
    .sa-fab { position: fixed; right: 20px; bottom: 20px; z-index: 30; box-shadow: var(--sh2); }
    .sa-panel { position: fixed; right: 20px; bottom: 76px; z-index: 30; width: min(420px, calc(100vw - 40px)); display: flex; flex-direction: column; box-shadow: var(--sh2); }
    .sa-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .sa-log { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; height: 380px; overflow-y: auto; }
    .sa-msg { background: var(--bg); border-radius: 12px; padding: 8px 12px; max-width: 85%; align-self: flex-start; white-space: pre-wrap; }
    .sa-msg.me { background: var(--primary-container); color: var(--secondary); align-self: flex-end; }
    .sa-card { display: block; border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; text-decoration: none; color: inherit; background: var(--bg); }
    a.sa-card:hover { box-shadow: var(--sh2); }
    .sa-ti { font-weight: 600; }
    .sa-lo { font-size: 13px; opacity: 0.7; margin-bottom: 6px; }
    .sa-ft { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
    .sa-buy { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    .sa-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .sa-voice-err { font-size: 13px; padding: 0 16px 8px; color: var(--error, #b3261e); }
    .sa-form { display: flex; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--border); }
    .sa-form .inp { flex: 1; min-width: 0; }
  `,
})
export class SeekerAssistant {
  private agent = inject(Agent);
  private seeker = inject(Seeker);
  private log = viewChild<ElementRef<HTMLElement>>('log');
  voice = inject(Voice);

  open = signal(false);
  busy = signal(false);
  text = signal('');
  /** Si está activado, el asistente lee sus respuestas en voz alta. */
  speak = signal(false);
  messages = signal<ChatMsg[]>([
    {
      from: 'bot',
      text: 'Hola, soy tu asistente. Puedo buscar habitaciones según lo que necesites (distrito, presupuesto, amoblada, baño propio y servicios), postular a una habitación por ti y contarte cómo van tus solicitudes. También puedes hablarme con el botón Hablar.',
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
    this.agent.seekerChat(message).subscribe({
      next: (reply) => {
        this.busy.set(false);
        this.push({
          from: 'bot',
          text: reply.message,
          rooms: reply.rooms?.length ? reply.rooms : undefined,
          draft: reply.draft ?? undefined,
          state: reply.draft ? 'pending' : undefined,
        });
        if (this.speak()) this.voice.speak(reply.message);
      },
      error: (err) => {
        this.busy.set(false);
        this.push({ from: 'bot', text: apiError(err) });
      },
    });
  }

  /** "Confirmar postulación": la persona confirma y recién ahí el backend envía la solicitud al anfitrión. */
  confirm(index: number, draft: ApplicationDraft) {
    if (this.busy()) return;
    this.busy.set(true);
    this.agent.confirmApplication(draft.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.setState(index, 'sent');
        this.push({
          from: 'bot',
          text: `Listo, tu postulación a ${draft.roomName} (${draft.district}) llegó al anfitrión y quedó pendiente de respuesta.`,
        });
        this.seeker.load();   // refresca el panel del estudiante
      },
      error: (err) => {
        this.busy.set(false);
        this.setState(index, 'closed');
        this.push({ from: 'bot', text: apiError(err) });
      },
    });
  }

  /** "Cancelar": no se envía nada. */
  cancel(index: number) {
    this.setState(index, 'cancelled');
    this.push({ from: 'bot', text: 'Listo, no envié la postulación. Si cambias de opinión, solo pídemelo de nuevo.' });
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
