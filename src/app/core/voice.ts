import { Injectable, signal } from '@angular/core';

/** Parte mínima del reconocimiento de voz del navegador (Web Speech API) que usamos. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Permite el micrófono en el navegador para usar la voz.',
  'service-not-allowed': 'Permite el micrófono en el navegador para usar la voz.',
  'no-speech': 'No te escuché. Pulsa Hablar e inténtalo de nuevo.',
  'audio-capture': 'No encontré un micrófono disponible.',
  network: 'No pude reconocer la voz por un problema de conexión.',
};

/**
 * Voz de los asistentes de IA, 100% en el navegador (sin costo y sin pasar por el backend):
 * - Entrada: dictado por voz (SpeechRecognition). Funciona en Chrome y Edge, con HTTPS y permiso de micrófono.
 * - Salida: lectura en voz alta de las respuestas (speechSynthesis).
 */
@Injectable({ providedIn: 'root' })
export class Voice {
  private ctor = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  private rec: Recognition | null = null;

  /** El navegador permite dictar por voz. */
  readonly inputSupported = !!this.ctor;
  /** El navegador permite leer respuestas en voz alta. */
  readonly outputSupported = 'speechSynthesis' in window;

  listening = signal(false);
  error = signal('');

  /**
   * Empieza a escuchar. onInterim recibe el texto mientras la persona habla; onFinal, el texto completo
   * cuando termina de hablar. Si ya estaba escuchando, se detiene.
   */
  listen(onInterim: (text: string) => void, onFinal: (text: string) => void) {
    if (!this.inputSupported) return;
    if (this.listening()) {
      this.stop();
      return;
    }
    this.cancelSpeech();
    this.error.set('');
    const rec: Recognition = new this.ctor();
    rec.lang = 'es-PE';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let finalText = '';
    rec.onresult = (e: any) => {
      const text = Array.from(e.results as ArrayLike<any>)
        .map((r) => r[0].transcript)
        .join('')
        .trim();
      onInterim(text);
      if (e.results[e.results.length - 1].isFinal) finalText = text;
    };
    rec.onerror = (e: any) => this.error.set(ERRORS[e.error] ?? 'No pude usar el micrófono.');
    rec.onend = () => {
      this.listening.set(false);
      this.rec = null;
      if (finalText) onFinal(finalText);
    };
    this.rec = rec;
    this.listening.set(true);
    try {
      rec.start();
    } catch {
      this.listening.set(false);
      this.rec = null;
    }
  }

  stop() {
    this.rec?.stop();
  }

  /** Lee un texto en voz alta (español). */
  speak(text: string) {
    if (!this.outputSupported || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'es-PE';
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('es'));
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  }

  cancelSpeech() {
    if (this.outputSupported) window.speechSynthesis.cancel();
  }
}
