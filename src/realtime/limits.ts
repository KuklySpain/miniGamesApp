// Constantes sin dependencias: se pueden importar sin cargar el SDK de Firebase.
export const CODE_LENGTH = 6;
/** Sin 0/O, 1/I/L para que se lea y se dicte sin errores. 31^6 ≈ 887 millones de códigos. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
export const MAX_PLAYER_NAME = 20;
export const MAX_ROOM_NAME = 30;
