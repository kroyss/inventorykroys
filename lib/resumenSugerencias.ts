// Sugerencias del resumen por correo (mig. 220): nombres, sin nada de servidor (también los usa Plataforma → Correos).
export const SUGERENCIAS = {
  mi_ia: 'Completar Mi IA',
  ia_preguntas: 'Activar la IA en Preguntas',
  ia_mensajes: 'Activar la IA en Mensajes',
  rapidez: 'Responder más rápido',
} as const
export type Sugerencia = keyof typeof SUGERENCIAS
