/**
 * Chiave VAPID PUBBLICA delle notifiche push (base64url). È pubblica per
 * natura: ogni browser la riceve quando si iscrive, quindi sta nel codice e
 * non in una variabile d'ambiente. La privata, che firma i messaggi, è SOLO
 * nei segreti di GitHub (`VAPID_PRIVATE_KEY`): la usa la pipeline per
 * inviare. Le due vanno generate insieme: cambiando questa, tutte le
 * iscrizioni esistenti smettono di funzionare e vanno rifatte.
 *
 * Generata il 02/12/2026 insieme alla privata (comando in docs/STATO.md).
 * Vuota = avvisi non disponibili (l'app lo dice e non prova a iscrivere).
 */
export const VAPID_PUBLIC_KEY = "BMDIW9dx9pO13LT8RN1kfZRzhAVmjUeozy4VqbZ2OlAATP4MTVmk0Sfn1C6PNkYEe_8qkhDkB1CQl_WWXZGJMA8";
