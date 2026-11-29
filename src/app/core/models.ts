/** Formatos de datos que devuelve el backend. */
export interface Named {
  id: number;
  name: string;
}

export interface RoomDto {
  id: number;
  propertyId: number;
  name: string;
  description: string;
  monthlyPrice: number;
  furnished: boolean;
  privateBathroom: boolean;
  status: string;
  services: string[];
}

export interface PropertyDto {
  id: number;
  title: string;
  district: string;
  rooms: RoomDto[];
}

export interface ApplicationDto {
  id: number;
  roomId: number;
  roomName: string;
  applicantId: number;
  applicantName: string;
  university: string | null;
  cleanlinessLevel: number | null;
  noiseLevel: number | null;
  sleepSchedule: string | null;
  studyRoutine: string | null;
  status: string;
  createdAt: string;
}

export interface VisitDto {
  id: number;
  roomId: number;
  roomName: string;
  visitorId: number;
  visitorName: string;
  visitDateTime: string;
  status: string;
}

/** US 23: borrador de publicación preparado por el agente. Aún NO está guardado: espera el botón "Publicar ahora". */
export interface ListingDraft {
  id: string;
  propertyId: number;
  propertyTitle: string;
  district: string;
  roomName: string;
  description: string | null;
  monthlyPrice: number;
  furnished: boolean;
  privateBathroom: boolean;
  services: string[];
  serviceIds: number[];
}

/** Respuesta del agente de IA del anfitrión (POST /api/agent/host/chat). */
export interface HostAgentReply {
  message: string;
  /** true si el agente cambió el estado de alguna habitación (hay que refrescar el panel). */
  roomsChanged: boolean;
  /** Borrador de publicación preparado en este turno (US 23), o null. */
  draft?: ListingDraft | null;
}

/** Habitación encontrada por el agente de búsqueda (tarjeta del chat). Viene de la base de datos. */
export interface SeekerRoomOption {
  roomId: number;
  propertyId: number;
  name: string;
  district: string;
  monthlyPrice: number;
  furnished: boolean;
  privateBathroom: boolean;
  services: string[];
  matchPercent: number;
}

/** US 22: postulación preparada por el agente. Aún NO se envió: espera el botón "Confirmar postulación". */
export interface ApplicationDraft {
  id: string;
  roomId: number;
  roomName: string;
  district: string;
  monthlyPrice: number;
  furnished: boolean;
  privateBathroom: boolean;
}

/** Respuesta del agente de IA del estudiante (POST /api/agent/seeker/chat). */
export interface SeekerAgentReply {
  message: string;
  /** Habitaciones que encontró la búsqueda en este turno (puede venir vacío). */
  rooms: SeekerRoomOption[];
  /** Postulación preparada en este turno (US 22), o null. */
  draft?: ApplicationDraft | null;
}
