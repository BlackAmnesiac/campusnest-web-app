import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApplicationDto, HostAgentReply, RoomDto, SeekerAgentReply } from './models';

/** Conversación con los agentes de IA del backend (el token JWT lo agrega el interceptor). */
@Injectable({ providedIn: 'root' })
export class Agent {
  private http = inject(HttpClient);

  /** POST /api/agent/host/chat (solo anfitriones). */
  hostChat(message: string): Observable<HostAgentReply> {
    return this.http.post<HostAgentReply>(`${environment.apiUrl}/agent/host/chat`, { message });
  }

  /** US 23: POST /api/agent/host/listings/{draftId}/confirm. Botón "Publicar ahora": crea la habitación. */
  confirmListing(draftId: string): Observable<RoomDto> {
    return this.http.post<RoomDto>(`${environment.apiUrl}/agent/host/listings/${draftId}/confirm`, {});
  }

  /** POST /api/agent/seeker/chat (solo estudiantes buscadores). */
  seekerChat(message: string): Observable<SeekerAgentReply> {
    return this.http.post<SeekerAgentReply>(`${environment.apiUrl}/agent/seeker/chat`, { message });
  }

  /** US 22: POST /api/agent/seeker/applications/{draftId}/confirm. Botón "Confirmar postulación": envía la solicitud. */
  confirmApplication(draftId: string): Observable<ApplicationDto> {
    return this.http.post<ApplicationDto>(`${environment.apiUrl}/agent/seeker/applications/${draftId}/confirm`, {});
  }
}
